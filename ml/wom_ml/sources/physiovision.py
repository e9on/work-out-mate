"""Kaggle wideindeed PhysioVision 바이셉 컬 CSV → 반복 1회 단위 Rep.

입력: `physiovision_bicep_curls.csv`(long 형식, 한 행 = 한 프레임). 열은 video_id, class_label, frame_number,
x0,y0,z0 … x32,y32,z32(MediaPipe Pose 33점). visibility 열은 없다.
- 좌표: 0~1 정규화 좌표가 아니라 MediaPipe **월드 좌표**(미터, 엉덩이 중점 원점, y는 아래)로 보인다
  (코 y≈-0.54, 손목 y≈+0.19, 값 범위 x -0.43~0.40, y -0.77~0.89). 그래서 종횡비 보정 없이 (x, y)를 그대로 2D로 쓴다.
- 라벨: Perfect → 0, Drag/Half/Heave/Swing → 같은 이름 칸, anyError는 종류의 OR. 영상 하나는 클래스 하나다.
- 실/합성: dataset-metadata.json이 "real and synthetic 혼합, 증강(시간 왜곡·좌표 지터·진폭 배율) 적용"이라 하고,
  video_id가 `vid_NNNN_orig`(원본 49개)와 `vid_NNNN_aug_K`(원본당 10개, 490개)로 갈린다. `_orig` → synthetic=False,
  `_aug_K` → synthetic=True. 이 패턴 밖의 id는 구분 근거가 없으니 synthetic=None이다.
  합성(True)과 모름(None)은 학습에만 쓰고 채점에서 뺀다 → `is_scorable`이 synthetic is False인 Rep만 True.
- subject: `vid:<NNNN>`. 증강본은 원본에서 만들어져 같은 동작을 담으므로 같은 묶음으로 센다(원본이 val, 증강이 train에
  들어가는 누수를 막는다). 패턴 밖 id는 `vid:<video_id>`. 사람 정보가 없어 meta no_person=True.
- 반복 자르기: elbow_angle 히스테리시스(mendeley.cut_reps)가 **2회 이상**을 찾으면 그대로 자른다. 실데이터 클립은 약 72프레임
  (16~86)이라 대부분 반복 1회가 안 닫히거나(올라가기만 함) 폭이 30도 미만(Half는 일부러 덜 굽힘)이어서 히스테리시스가
  0~1회만 찾는다(전부 자르면 539개 중 437개가 버려진다). 그래서 0~1회면 영상 전체를 반복 1회로 쓴다(MyDeadlift와 같은 방식,
  meta segmented=False). elbow_angle 신호가 유효한 프레임이 2개 미만일 때만 제외 목록에 둔다.
meta: video_id, class_label, rep, start, end, extreme, synthetic, no_person, segmented, n_hyst_reps.
"""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import pandas as pd

from wom_ml import segment as sg
from wom_ml import skeleton as sk
from wom_ml.sources import Rep, make_labels
from wom_ml.sources.mendeley import cut_reps

CLASS_KINDS = {"Perfect": (), "Drag": ("drag",), "Half": ("half",), "Heave": ("heave",), "Swing": ("swing",)}
_ID = re.compile(r"^vid_(\d+)_(orig|aug_\d+)$")
_XY_COLS = [f"{a}{i}" for i in range(33) for a in "xy"]


def parse_id(video_id: str) -> tuple[str, bool | None]:
    """video_id → (subject, synthetic). 패턴 밖이면 ("vid:<id>", None)."""
    m = _ID.match(video_id)
    if not m:
        return f"vid:{video_id}", None
    return f"vid:{m.group(1)}", m.group(2) != "orig"


def is_scorable(rep: Rep) -> bool:
    """채점에 쓸 수 있는가: 실제 영상(synthetic=False)만. 합성·모름은 학습 전용."""
    return rep.meta.get("synthetic") is False


def _seq(g: pd.DataFrame) -> np.ndarray:
    """한 영상의 행들 → (F,17,3) [x, y, conf=1]."""
    g = g.sort_values("frame_number")
    xy = g[_XY_COLS].to_numpy(dtype=np.float64).reshape(len(g), 33, 2)
    return sk.from_mediapipe33(xy, np.ones((len(g), 33)))


def load_physiovision(csv: Path) -> tuple[list[Rep], list[dict]]:
    """(Rep 목록, 제외 영상 목록[{video_id, class_label, reason}]). 영상은 video_id 순."""
    df = pd.read_csv(csv)
    reps: list[Rep] = []
    excluded: list[dict] = []
    for vid, g in sorted(df.groupby("video_id", sort=False), key=lambda t: t[0]):
        classes = g["class_label"].unique()
        if len(classes) != 1 or classes[0] not in CLASS_KINDS:
            raise ValueError(f"영상 {vid}의 class_label이 하나가 아니거나 모르는 값: {list(classes)}")
        cls = str(classes[0])
        subject, synthetic = parse_id(str(vid))
        seq = _seq(g)
        sig = sg.signal_of("elbow_angle", seq)
        ok = np.flatnonzero(np.isfinite(sig))
        if len(ok) < 2:
            excluded.append({"video_id": str(vid), "class_label": cls, "reason": "elbow_angle 신호를 못 구함(관절 미검출)"})
            continue
        segs, _ = cut_reps(seq, "elbow_angle")
        n_hyst = len(segs)
        if n_hyst >= 2:
            cuts, segmented = segs, True
        else:   # 0~1회: 자르지 않고 신호가 유효한 첫~마지막 프레임 전체
            cuts, segmented = [(int(ok[0]), int(ok[-1]), int(ok[np.argmax(sig[ok])]))], False
        for n, (s, e, x) in enumerate(cuts, start=1):
            reps.append(Rep(source="physiovision", exercise="curl", subject=subject, seq=seq[s:e + 1],
                            labels=make_labels("curl", *CLASS_KINDS[cls]),
                            meta={"video_id": str(vid), "class_label": cls, "rep": n, "start": int(s),
                                  "end": int(e), "extreme": int(x), "synthetic": synthetic, "no_person": True,
                                  "segmented": segmented, "n_hyst_reps": n_hyst}))
    return reps, excluded


def summarize(reps: list[Rep], excluded: list[dict]) -> dict:
    """클래스별 영상·반복·채점 가능(실제 영상) 수·제외 수."""
    out = {}
    for c in CLASS_KINDS:
        rs = [r for r in reps if r.meta["class_label"] == c]
        sc = [r for r in rs if is_scorable(r)]
        out[c] = {"n_videos": len({r.meta["video_id"] for r in rs}), "n_reps": len(rs),
                  "n_scorable_videos": len({r.meta["video_id"] for r in sc}), "n_scorable_reps": len(sc),
                  "n_excluded": sum(1 for e in excluded if e["class_label"] == c)}
    return out
