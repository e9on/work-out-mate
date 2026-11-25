"""REHAB24-6 (모캡 기준 2D 관절, 카메라 c17·c18) → 반복 1회 단위 Rep. 스쿼트(Ex6)·런지(Ex5).

입력(raw_dir)
- Segmentation.csv(';' 구분): exercise_id 6=Squats, 5=Leg lunge. first_frame~last_frame(포함)은 30fps 프레임 번호.
- 2d_joints.zip: `Ex{N}/{video_id}-c17-30fps.npy`, `...-c18-30fps.npy`. (F,26,2) 화소 좌표(y 아래).
  120fps 파일은 구간 프레임이 30fps 기준이라 쓰지 않는다.

26점(joints_names.txt) → H36M 17점: Hips→pelvis, Spine1→spine, Neck→neck, Head→nose·head(눈이 없어 둘 다 Head),
Left/RightUpLeg→hip, Left/RightLeg→knee, Left/RightFoot→ankle, Left/RightArm→shoulder,
Left/RightForeArm→elbow, Left/RightHand→wrist. conf는 모두 1(모캡 값, R14). 좌표가 NaN이면 그 관절만 conf 0.

카메라마다 Rep 하나씩(같은 동작의 다른 시점). mocap_erroneous=1인 반복은 뺀다.
라벨: correctness 1 → {"anyError": 0}, 0 → {"anyError": 1}. HEAD_LABELS 칸으로 펼치는 건 Task 2.
orientation: Segmentation의 cam17_orientation. c18은 직교 카메라라 front↔profile, half-profile은 그대로.
"""
from __future__ import annotations

import csv
import io
import zipfile
from pathlib import Path

import numpy as np

from wom_ml import skeleton as sk
from wom_ml.sources import Rep

EXERCISES = {6: "squat", 5: "lunge"}
CAMS = ("c17", "c18")
# H36M 각 칸에 해당하는 REHAB24-6 26점 인덱스
_SRC = {"pelvis": 0, "r_hip": 21, "r_knee": 22, "r_ankle": 23, "l_hip": 16, "l_knee": 17, "l_ankle": 18,
        "spine": 2, "neck": 3, "nose": 4, "head": 4,
        "l_shoulder": 7, "l_elbow": 8, "l_wrist": 9, "r_shoulder": 12, "r_elbow": 13, "r_wrist": 14}
_C18_ORIENT = {"front": "profile", "profile": "front", "half-profile": "half-profile"}


def to_h36m(joints26: np.ndarray) -> np.ndarray:
    """(F,26,2) → (F,17,3) [x,y,conf=1]. NaN/inf 관절은 좌표 0, conf 0."""
    j = np.asarray(joints26, dtype=np.float64)
    sel = j[:, [_SRC[n] for n in sk.H36M], :]
    ok = np.isfinite(sel).all(axis=-1)
    return np.concatenate([np.where(ok[..., None], sel, 0.0), ok[..., None].astype(np.float64)], axis=-1)


def load_rehab(raw_dir: Path) -> list[Rep]:
    raw_dir = Path(raw_dir)
    with open(raw_dir / "Segmentation.csv", encoding="utf8", newline="") as f:
        rows = list(csv.DictReader(f, delimiter=";"))
    cache: dict = {}
    out: list[Rep] = []
    with zipfile.ZipFile(raw_dir / "2d_joints.zip") as z:
        names = set(z.namelist())

        def joints(ex: int, vid: str, cam: str):
            key = (ex, vid, cam)
            if key not in cache:
                name = f"Ex{ex}/{vid}-{cam}-30fps.npy"
                cache[key] = (np.load(io.BytesIO(z.read(name)), allow_pickle=False)
                              if name in names else None)
            return cache[key]

        for r in rows:
            ex = int(r["exercise_id"])
            if ex not in EXERCISES or int(r["mocap_erroneous"]) == 1:
                continue
            a, b = int(r["first_frame"]), int(r["last_frame"])
            for cam in CAMS:
                arr = joints(ex, r["video_id"], cam)
                if arr is None or b >= len(arr):
                    continue  # 파일이 없거나 구간이 길이를 넘으면 그 카메라는 건너뜀
                ori = r["cam17_orientation"]
                out.append(Rep(
                    source="rehab", exercise=EXERCISES[ex], subject=f"r{int(r['person_id'])}",
                    seq=to_h36m(arr[a:b + 1]),
                    labels={"anyError": 1 - int(r["correctness"])},
                    meta={"video_id": r["video_id"], "cam": cam, "rep": int(r["repetition_number"]),
                          "orientation": ori if cam == "c17" else _C18_ORIENT[ori],
                          "mocap_erroneous": int(r["mocap_erroneous"])}))
    return out
