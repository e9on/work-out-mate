"""Mendeley 다시점 스쿼트 영상(MV7) → 반복 1회 단위 Rep. 스쿼트만 다룬다.

입력
- `raw_dir/squat/{good,bad}/{front,side,diagonal}/subject_XXX_squat_{good,bad}_{view}.mp4` (영상 목록·라벨·시점의 근거)
- `pose_dir/<영상이름>.json`: scripts/extract_mendeley_pose.py가 만든 RTMPose Halpe26 2D.
  {file, fps, stride, frames:[{t(ms, 실제 프레임 시각), k:[[x,y]×26]|null, s:[26]|null}]}

반복 구간: 2D 무릎 각도(엉덩이-무릎-발목, 양쪽 평균, 못 본 프레임은 앞뒤 값으로 메움)를
`own._median5`로 평활한 뒤 `own.find_reps_by_knee`(145/152/130° 규칙)로 나눈다.
2D 투영 각도라 3D 각도보다 덜 깊게 보인다. 그래서 시점에 따라 못 찾는 영상이 있을 수 있고, 그런 영상은
조용히 버리지 않고 제외 목록에 이유와 함께 돌려준다.

라벨: good → {"anyError": 0}, bad → {"anyError": 1}. 반복 단위 라벨이 아니라 영상 단위 라벨이다
(bad 영상 안의 반복이 전부 나쁘다고 가정). HEAD_LABELS 칸으로 펼치는 건 Task 2.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from wom_ml import skeleton as sk
from wom_ml.sources import Rep
from wom_ml.sources.own import _angle, _median5, find_reps_by_knee

_I = {n: i for i, n in enumerate(sk.H36M)}
_LEGS = (("r_hip", "r_knee", "r_ankle"), ("l_hip", "l_knee", "l_ankle"))


def knee_angle_2d(seq: np.ndarray) -> np.ndarray | None:
    """(F,17,3) → 프레임별 2D 무릎 각도(도). 두 다리를 못 본 프레임은 가까운 유효 프레임 값으로 메운다. 전부 못 보면 None."""
    per_side = []
    for h, k, a in _LEGS:
        ok = (seq[:, [_I[h], _I[k], _I[a]], 2] > 0).all(axis=1)
        ang = _angle(seq[:, _I[h], :2], seq[:, _I[k], :2], seq[:, _I[a], :2])
        per_side.append(np.where(ok, ang, np.nan))
    stack = np.stack(per_side)
    valid = ~np.isnan(stack).all(axis=0)
    if not valid.any():
        return None
    cnt = (~np.isnan(stack)).sum(axis=0)
    ang = np.where(cnt > 0, np.nansum(stack, axis=0) / np.maximum(cnt, 1), np.nan)
    idx = np.arange(len(ang))
    return np.interp(idx, idx[valid], ang[valid])


def _parse_name(name: str) -> tuple[str, str, str]:
    """subject_005_squat_good_front.mp4 → ("m005", "good", "front")."""
    parts = Path(name).stem.split("_")
    if len(parts) != 5 or parts[0] != "subject" or parts[2] != "squat":
        raise ValueError(f"예상 밖 Mendeley 파일 이름: {name}")
    return f"m{parts[1]}", parts[3], parts[4]


def load_mendeley_with_excluded(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """스쿼트 영상 전부 → (Rep 목록, 제외 목록[{file, reason}]). 영상 목록은 raw_dir에서 이름순으로 센다."""
    pose_dir, raw_dir = Path(pose_dir), Path(raw_dir)
    videos = sorted((p for p in (raw_dir / "squat").glob("*/*/*.mp4")), key=lambda p: p.name)
    reps: list[Rep] = []
    excluded: list[dict] = []
    for v in videos:
        subject, quality, view = _parse_name(v.name)
        pf = pose_dir / (v.stem + ".json")
        if not pf.exists():
            excluded.append({"file": v.name, "reason": "포즈 JSON 없음(추출 안 됨 또는 실패)"})
            continue
        frames = json.loads(pf.read_text(encoding="utf8"))["frames"]
        xy = np.zeros((len(frames), 26, 2))
        sc = np.zeros((len(frames), 26))
        for i, f in enumerate(frames):
            if f["k"] is not None and f["s"] is not None:
                xy[i] = f["k"]
                sc[i] = f["s"]
        seq = sk.from_halpe26(xy, sc)
        ang = knee_angle_2d(seq)
        if ang is None:
            excluded.append({"file": v.name, "reason": "무릎 관절이 한 프레임도 검출되지 않음"})
            continue
        segs = find_reps_by_knee(ang)
        if not segs:
            excluded.append({"file": v.name, "reason": f"반복 0회(무릎 각도 최소 {_median5(ang).min():.0f}°)"})
            continue
        for n, (s, e) in enumerate(segs, start=1):
            reps.append(Rep(source="mendeley", exercise="squat", subject=subject, seq=seq[s:e + 1],
                            labels={"anyError": 1 if quality == "bad" else 0},
                            meta={"file": v.name, "view": view, "quality": quality, "rep": n}))
    return reps, excluded


def load_mendeley(pose_dir: Path, raw_dir: Path) -> list[Rep]:
    """load_mendeley_with_excluded의 Rep만."""
    return load_mendeley_with_excluded(pose_dir, raw_dir)[0]
