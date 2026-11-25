"""Mendeley 다시점 스쿼트 영상(MV7) → 반복 1회 단위 Rep. 스쿼트만 다룬다.

입력
- `raw_dir/squat/{good,bad}/{front,side,diagonal}/subject_XXX_squat_{good,bad}_{view}.mp4` (영상 목록·라벨·시점의 근거)
- `pose_dir/<영상이름>.json`: scripts/extract_mendeley_pose.py가 만든 RTMPose Halpe26 2D.
  {file, fps, stride, frames:[{t(ms, 실제 프레임 시각), k:[[x,y]×26]|null, s:[26]|null}]}

반복 구간: 골반(엉덩이 중점) 높이 기반 히스테리시스. 골반 y를 다리 길이(엉덩이-무릎-발목 길이, 중앙값)로 나누고
`own._median5`로 평활한 뒤, 영상별 5·95퍼센타일 범위에서 0.35 아래(서 있음)·0.65 위(앉음)를 넘나드는 한 번을 반복 1회로 센다.
무릎 각도 규칙은 정면에서 굽힘이 투영으로 줄고 얕은 반복(나쁜 자세 영상에 많음)이 구조적으로 빠져서
good/bad 비율이 시점마다 달라지는 편향이 생기므로 쓰지 않는다(깊이 조건 없음).
- 골반 높이 변화가 다리 길이의 0.15 미만인 영상은 이유와 함께 제외(MIN_RANGE).
- 4초(MAX_REP_SEC, 영상 fps와 stride에서 프레임 수로 환산)보다 긴 반복은 제외하고 영상별 개수를 기록한다.
- 영상별 반복 수가 10 미만 또는 20 초과면 요약에 needs_check 표시.

meta: file, view, quality, rep, start·end·bottom(포즈 JSON 프레임 번호, bottom = 평활 골반이 가장 낮은 프레임).

라벨: good → binary_labels("squat", 0), bad → binary_labels("squat", 1)(종류 칸 -1, anyError만 값). 반복 단위 라벨이 아니라 영상 단위 라벨이다
(bad 영상 안의 반복이 전부 나쁘다고 가정).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from wom_ml import skeleton as sk
from wom_ml.sources import Rep, binary_labels
from wom_ml.sources.own import _median5

_I = {n: i for i, n in enumerate(sk.H36M)}
_LEGS = (("r_hip", "r_knee", "r_ankle"), ("l_hip", "l_knee", "l_ankle"))


MIN_RANGE = 0.15       # 골반 높이 변화(다리 길이 단위) 최소
STAND_FRAC, SQUAT_FRAC = 0.35, 0.65
MAX_REP_SEC = 4.0
CHECK_RANGE = (10, 20)  # 영상별 반복 수가 이 범위 밖이면 확인 필요


def pelvis_height(seq: np.ndarray) -> np.ndarray | None:
    """(F,17,3) → 프레임별 골반 y/다리 길이(아래가 +). 못 본 프레임은 가까운 유효 프레임 값으로 메운다. 못 구하면 None."""
    pel_ok = seq[:, _I["pelvis"], 2] > 0
    legs = []
    for h, k, a in _LEGS:
        ok = (seq[:, [_I[h], _I[k], _I[a]], 2] > 0).all(axis=1)
        d = (np.linalg.norm(seq[:, _I[h], :2] - seq[:, _I[k], :2], axis=-1)
             + np.linalg.norm(seq[:, _I[k], :2] - seq[:, _I[a], :2], axis=-1))
        legs.append(d[ok])
    legs = np.concatenate(legs)
    if not pel_ok.any() or len(legs) == 0 or np.median(legs) < 1e-6:
        return None
    idx = np.arange(len(seq))
    y = np.interp(idx, idx[pel_ok], seq[pel_ok, _I["pelvis"], 1])
    return y / float(np.median(legs))


def find_reps_by_pelvis(h: np.ndarray) -> tuple[list[tuple[int, int]], float]:
    """골반 높이 → ([(시작, 끝)] 끝 포함, 범위). 범위는 5·95퍼센타일 차이(다리 길이 단위)."""
    h = _median5(np.asarray(h, dtype=np.float64))
    lo, hi = np.percentile(h, [5, 95])
    rng = float(hi - lo)
    if rng < MIN_RANGE:
        return [], rng
    up, down = lo + STAND_FRAC * rng, lo + SQUAT_FRAC * rng
    reps, i, prev_end, armed, n = [], 0, 0, False, len(h)
    while i < n:
        if h[i] <= up:
            armed = True
        if armed and h[i] >= down:
            s = i
            while s - 1 >= prev_end and h[s - 1] > up:
                s -= 1
            s = max(s - 1, prev_end)  # 마지막으로 서 있던 프레임
            j = i
            while j < n and h[j] > up:
                j += 1
            if j >= n:
                break  # 끝까지 올라오지 않음
            reps.append((s, j))
            prev_end = j
            i = j
        else:
            i += 1
    return reps, rng


def _parse_name(name: str) -> tuple[str, str, str]:
    """subject_005_squat_good_front.mp4 → ("m005", "good", "front")."""
    parts = Path(name).stem.split("_")
    if len(parts) != 5 or parts[0] != "subject" or parts[2] != "squat":
        raise ValueError(f"예상 밖 Mendeley 파일 이름: {name}")
    return f"m{parts[1]}", parts[3], parts[4]


def load_mendeley_report(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict], dict]:
    """(Rep 목록, 제외 영상 목록[{file, reason}], 정보). 정보 = {videos:{파일:{n_reps, n_too_long, needs_check}},
    table:{"시점/품질": 반복 수}, n_too_long, max_rep_sec}. 영상 목록은 raw_dir에서 이름순."""
    pose_dir, raw_dir = Path(pose_dir), Path(raw_dir)
    videos = sorted((p for p in (raw_dir / "squat").glob("*/*/*.mp4")), key=lambda p: p.name)
    reps: list[Rep] = []
    excluded: list[dict] = []
    info: dict = {"videos": {}, "table": {}, "n_too_long": 0, "max_rep_sec": MAX_REP_SEC}
    for v in videos:
        subject, quality, view = _parse_name(v.name)
        pf = pose_dir / (v.stem + ".json")
        if not pf.exists():
            excluded.append({"file": v.name, "reason": "포즈 JSON 없음(추출 안 됨 또는 실패)"})
            continue
        doc = json.loads(pf.read_text(encoding="utf8"))
        frames = doc["frames"]
        xy = np.zeros((len(frames), 26, 2))
        sc = np.zeros((len(frames), 26))
        for i, f in enumerate(frames):
            if f["k"] is not None and f["s"] is not None:
                xy[i] = f["k"]
                sc[i] = f["s"]
        seq = sk.from_halpe26(xy, sc)
        h = pelvis_height(seq)
        if h is None:
            excluded.append({"file": v.name, "reason": "골반·다리가 검출되지 않아 높이를 못 구함"})
            continue
        segs, rng = find_reps_by_pelvis(h)
        if rng < MIN_RANGE:
            excluded.append({"file": v.name, "reason": f"골반 높이 변화 {rng:.2f} 다리 길이 < {MIN_RANGE}(움직임 없음)"})
            continue
        eff_fps = float(doc.get("fps", 15.0)) / int(doc.get("stride", 1))
        max_len = int(MAX_REP_SEC * eff_fps)
        kept = [(s, e) for s, e in segs if e - s + 1 <= max_len]
        n_long = len(segs) - len(kept)
        if not kept:
            excluded.append({"file": v.name, "reason": f"반복 0회(찾은 {len(segs)}개 모두 {MAX_REP_SEC}초 초과)"
                             if segs else "반복 0회"})
            continue
        hs = _median5(np.asarray(h, dtype=np.float64))
        for n, (s, e) in enumerate(kept, start=1):
            # start·end·bottom: 포즈 JSON frames의 번호(끝 포함). 규칙 기준선(rules_v2)이 같은 경계를 쓰려고 남긴다.
            reps.append(Rep(source="mendeley", exercise="squat", subject=subject, seq=seq[s:e + 1],
                            labels=binary_labels("squat", 1 if quality == "bad" else 0),
                            meta={"file": v.name, "view": view, "quality": quality, "rep": n,
                                  "start": int(s), "end": int(e), "bottom": int(s + np.argmax(hs[s:e + 1]))}))
        info["videos"][v.name] = {"n_reps": len(kept), "n_too_long": n_long,
                                  "needs_check": not CHECK_RANGE[0] <= len(kept) <= CHECK_RANGE[1]}
        info["n_too_long"] += n_long
        key = f"{view}/{quality}"
        info["table"][key] = info["table"].get(key, 0) + len(kept)
    return reps, excluded, info


def load_mendeley_with_excluded(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """load_mendeley_report의 (Rep, 제외 목록)."""
    return load_mendeley_report(pose_dir, raw_dir)[:2]


def load_mendeley(pose_dir: Path, raw_dir: Path) -> list[Rep]:
    """load_mendeley_report의 Rep만."""
    return load_mendeley_report(pose_dir, raw_dir)[0]


def write_summary(pose_dir: Path, info: dict, excluded: list[dict]) -> None:
    """반복 수 정보를 pose_dir/_summary.json에 합친다(영상별 reps 항목, 최상위 _reps_table·_excluded)."""
    path = Path(pose_dir) / "_summary.json"
    s = json.loads(path.read_text(encoding="utf8")) if path.exists() else {}
    for name, v in info["videos"].items():
        s.setdefault(name, {})["reps"] = v
    for e in excluded:
        s.setdefault(e["file"], {})["reps"] = {"n_reps": 0, "excluded": e["reason"]}
    s["_reps_table"] = info["table"]
    s["_reps_info"] = {"n_too_long": info["n_too_long"], "max_rep_sec": info["max_rep_sec"],
                       "n_excluded_videos": len(excluded),
                       "needs_check": sorted(n for n, v in info["videos"].items() if v["needs_check"])}
    path.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf8")
