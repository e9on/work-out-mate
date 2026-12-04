"""REHAB24-6 (모캡 기준 2D 관절, 카메라 c17·c18) → 반복 1회 단위 Rep. 스쿼트(Ex6)·런지(Ex5).

입력(raw_dir)
- Segmentation.csv(';' 구분): exercise_id 6=Squats, 5=Leg lunge. first_frame~last_frame(포함)은 30fps 프레임 번호.
- 2d_joints.zip: `Ex{N}/{video_id}-c17-30fps.npy`, `...-c18-30fps.npy`. (F,26,2) 화소 좌표(y 아래).
  120fps 파일은 구간 프레임이 30fps 기준이라 쓰지 않는다.

26점(joints_names.txt) → H36M 17점: Hips→pelvis, Spine1→spine, Neck→neck, Head→nose, Head_end→head(눈이 없어 코는 Head, 머리는 머리 끝),
Left/RightUpLeg→hip, Left/RightLeg→knee, Left/RightFoot→ankle, Left/RightArm→shoulder,
Left/RightForeArm→elbow, Left/RightHand→wrist. conf는 모두 1(모캡 값, R14). 좌표가 NaN이면 그 관절만 conf 0.

meta의 start·end·bottom은 30fps 프레임 번호(끝 포함, 규칙 기준선용).
카메라마다 Rep 하나씩(같은 동작의 다른 시점). mocap_erroneous=1인 반복은 뺀다.
라벨: correctness 1 → {"anyError": 0}, 0 → {"anyError": 1}. 종류 칸은 -1(모름).
orientation: Segmentation의 cam17_orientation. c18은 직교 카메라라 front↔profile, half-profile은 그대로.
"""
from __future__ import annotations

import csv
import io
import zipfile
from pathlib import Path

import numpy as np

from wom_ml import skeleton as sk
from wom_ml.sources import Rep, binary_labels

EXERCISES = {6: "squat", 5: "lunge"}   # v2 재현 경로(load_rehab)가 쓰는 운동
# 모델 선정 비교용 전체 운동(Ex1~4는 종류 칸 없이 바름/틀림만)
ALL_EXERCISES = {1: "rehab_armAbduction", 2: "rehab_armVW", 3: "rehab_tablePushup", 4: "rehab_legAbduction",
                 5: "lunge", 6: "squat"}
CAMS = ("c17", "c18")
# H36M 각 칸에 해당하는 REHAB24-6 26점 인덱스
_SRC = {"pelvis": 0, "r_hip": 21, "r_knee": 22, "r_ankle": 23, "l_hip": 16, "l_knee": 17, "l_ankle": 18,
        "spine": 2, "neck": 3, "nose": 4, "head": 5,
        "l_shoulder": 7, "l_elbow": 8, "l_wrist": 9, "r_shoulder": 12, "r_elbow": 13, "r_wrist": 14}
_C18_ORIENT = {"front": "profile", "profile": "front", "half-profile": "half-profile"}


def to_h36m(joints26: np.ndarray) -> np.ndarray:
    """(F,26,2) → (F,17,3) [x,y,conf=1]. NaN/inf 관절은 좌표 0, conf 0."""
    j = np.asarray(joints26, dtype=np.float64)
    sel = j[:, [_SRC[n] for n in sk.H36M], :]
    ok = np.isfinite(sel).all(axis=-1)
    return np.concatenate([np.where(ok[..., None], sel, 0.0), ok[..., None].astype(np.float64)], axis=-1)


def _bottom_offset(seg: np.ndarray) -> int:
    """구간 (F,26,2) 안의 바닥 프레임 번호: 양 엉덩이 y 평균이 가장 큰(화면 아래) 프레임. 규칙 기준선(rules_v2)이 쓴다.

    엉덩이 좌표가 NaN인 프레임은 빼고, 한쪽만 있으면 그쪽 값. 모든 프레임이 NaN이면 구간 가운데(경고 없이).
    """
    y = np.asarray(seg, dtype=np.float64)[:, [_SRC["l_hip"], _SRC["r_hip"]], 1]
    ok = np.isfinite(y)
    cnt = ok.sum(axis=1)
    if not cnt.any():
        return (len(seg) - 1) // 2
    mean = np.where(cnt > 0, np.where(ok, y, 0.0).sum(axis=1) / np.maximum(cnt, 1), -np.inf)
    return int(np.argmax(mean))


def _load(raw_dir: Path, exercises: dict[int, str]) -> tuple[list[Rep], list[dict]]:
    """exercises(exercise_id → 운동 키)에 든 운동만 읽는다. load_rehab_with_skipped·load_rehab_all의 공통 본체."""
    raw_dir = Path(raw_dir)
    skipped: list[dict] = []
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
            if ex not in exercises or int(r["mocap_erroneous"]) == 1:
                continue
            a, b = int(r["first_frame"]), int(r["last_frame"])
            for cam in CAMS:
                arr = joints(ex, r["video_id"], cam)
                why = None
                if arr is None:
                    why = "30fps 파일 없음"
                elif b > len(arr):  # 마지막 프레임이 길이보다 1 큰 경우(b == len)는 끝 프레임을 잘라 쓴다
                    why = f"구간 끝 {b}이 길이 {len(arr)}를 넘음"
                if why:
                    skipped.append({"video_id": r["video_id"], "rep": int(r["repetition_number"]),
                                    "cam": cam, "reason": why})
                    continue
                e = min(b, len(arr) - 1)
                ori = r["cam17_orientation"]
                bottom = a + _bottom_offset(arr[a:e + 1])
                out.append(Rep(
                    source="rehab", exercise=exercises[ex], subject=f"r{int(r['person_id'])}",
                    seq=to_h36m(arr[a:e + 1]),
                    labels=binary_labels(exercises[ex], 1 - int(r["correctness"])),
                    meta={"video_id": r["video_id"], "cam": cam, "rep": int(r["repetition_number"]),
                          "orientation": ori if cam == "c17" else _C18_ORIENT[ori],
                          "mocap_erroneous": int(r["mocap_erroneous"]),
                          "start": a, "end": e, "bottom": int(bottom)}))
    return out, skipped


def load_rehab(raw_dir: Path) -> list[Rep]:
    """load_rehab_with_skipped의 Rep만."""
    return load_rehab_with_skipped(raw_dir)[0]


def load_rehab_with_skipped(raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """(Rep 목록, 건너뛴 (반복, 카메라) 목록[{video_id, rep, cam, reason}]). Ex5·6만. 모캡 오류·다른 운동은 건너뜀에 넣지 않는다."""
    return _load(raw_dir, EXERCISES)


def load_rehab_all(raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """Ex1~6 전부(모델 선정 비교용). Ex5·6 결과는 load_rehab_with_skipped와 같다. (Rep 목록, 건너뜀 목록)."""
    return _load(raw_dir, ALL_EXERCISES)
