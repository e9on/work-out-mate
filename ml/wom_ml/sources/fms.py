"""FMS(Azure Kinect 스켈레톤, 45명) → 에피소드 1개 = Rep 1개. 정면(Front)·측면(Side)이 각각 한 Rep.

입력(root)
- `Skeleton data/{Front,Side}/{front|side}_sNN_mMM_<ts>_eK.json`: frames[].bodies[0]의
  `joint_position_2d_color`(32,2 컬러 영상 화소)·`confidence_level`(32, 0 NONE~3 HIGH).
- `Experts_score.json[sNN][mMM][eK]`: 전문가 3명 점수. 중앙값을 쓴다.

Azure Kinect Body Tracking 32관절(Microsoft 공식 순서, 실제 JSON 상식 검사 통과) → H36M 17점.
Kinect 쪽 관절 이름의 좌우는 사람 기준이다(화면에서는 반대쪽에 보인다). H36M도 사람 기준 l_/r_이라 이름대로 대응.
spine·head 대응은 _SRC 주석 참고.

conf: 이진(레벨 >= 1이면 1, 0이면 무효 conf 0·좌표 0). 레벨 1(LOW)은 가림 등으로 추정된 값이지만 좌표는 쓸 만하고,
3단계 값을 연속 신뢰도로 쓰면 소스 간 conf 분포가 달라지므로 REHAB(모캡 conf 1)과 같은 이진으로 둔다.
몸이 없는 프레임은 모든 관절 conf 0.

점수: m02만 만점 2, 나머지 3. 중앙값 < 만점이면 anyError 1. 중앙값 0은 제외("pain_score_0").
종류 칸은 -1(binary_labels). 자르지 않는다(에피소드 전체가 한 Rep).
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from statistics import median

import numpy as np

from wom_ml import skeleton as sk
from wom_ml.sources import Rep, binary_labels

MOVEMENTS = {"m01": "squat", "m02": "squat", "m03": "fms_hurdleStep", "m04": "fms_hurdleStep",
             "m05": "lunge", "m06": "lunge", "m07": "fms_shoulderMobility", "m08": "fms_shoulderMobility",
             "m09": "fms_aslr", "m10": "fms_aslr", "m11": "pushup",
             "m12": "fms_rotary", "m13": "fms_rotary", "m14": "fms_rotary", "m15": "fms_rotary"}
MAX_SCORE = {m: (2 if m == "m02" else 3) for m in MOVEMENTS}
VIEWS = ("front", "side")

# Azure Kinect Body Tracking 32관절 순서(Microsoft 공식)
KINECT = ["PELVIS", "SPINE_NAVEL", "SPINE_CHEST", "NECK", "CLAVICLE_LEFT", "SHOULDER_LEFT", "ELBOW_LEFT",
          "WRIST_LEFT", "HAND_LEFT", "HANDTIP_LEFT", "THUMB_LEFT", "CLAVICLE_RIGHT", "SHOULDER_RIGHT",
          "ELBOW_RIGHT", "WRIST_RIGHT", "HAND_RIGHT", "HANDTIP_RIGHT", "THUMB_RIGHT", "HIP_LEFT", "KNEE_LEFT",
          "ANKLE_LEFT", "FOOT_LEFT", "HIP_RIGHT", "KNEE_RIGHT", "ANKLE_RIGHT", "FOOT_RIGHT", "HEAD", "NOSE",
          "EYE_LEFT", "EAR_LEFT", "EYE_RIGHT", "EAR_RIGHT"]
# H36M 칸 → Kinect 관절. spine은 SPINE_CHEST(골반~목 사이, H36M 척추 위치에 가깝게 가슴 쪽),
# head는 HEAD(머리 중심; H36M head는 눈 중점이라 HEAD가 가장 가깝다), nose는 NOSE.
_SRC = {"pelvis": "PELVIS", "r_hip": "HIP_RIGHT", "r_knee": "KNEE_RIGHT", "r_ankle": "ANKLE_RIGHT",
        "l_hip": "HIP_LEFT", "l_knee": "KNEE_LEFT", "l_ankle": "ANKLE_LEFT",
        "spine": "SPINE_CHEST", "neck": "NECK", "nose": "NOSE", "head": "HEAD",
        "l_shoulder": "SHOULDER_LEFT", "l_elbow": "ELBOW_LEFT", "l_wrist": "WRIST_LEFT",
        "r_shoulder": "SHOULDER_RIGHT", "r_elbow": "ELBOW_RIGHT", "r_wrist": "WRIST_RIGHT"}
_SRC_IDX = [KINECT.index(_SRC[n]) for n in sk.H36M]
_NAME = re.compile(r"^(front|side)_(s\d+)_(m\d+)_\d+_(e\d+)\.json$")


def to_h36m(frames: list[list[dict]]) -> np.ndarray:
    """프레임별 bodies 목록 → (F,17,3) [x,y,conf]. 몸 없음·레벨 0·비유한 값은 좌표 0, conf 0."""
    out = np.zeros((len(frames), 17, 3), dtype=np.float64)
    for t, bodies in enumerate(frames):
        if not bodies:
            continue
        b = bodies[0]
        xy = np.asarray(b["joint_position_2d_color"], dtype=np.float64)[_SRC_IDX]
        lv = np.asarray(b["confidence_level"], dtype=np.float64)[_SRC_IDX]
        ok = (lv >= 1) & np.isfinite(xy).all(axis=-1)
        out[t, :, :2] = np.where(ok[:, None], xy, 0.0)
        out[t, :, 2] = ok.astype(np.float64)
    return out


def load_fms(root: Path) -> tuple[list[Rep], list[dict]]:
    """(Rep 목록, 제외 목록[{file, view, subject, movement, episode, reason}])."""
    root = Path(root)
    scores = json.loads((root / "Experts_score.json").read_text(encoding="utf8"))
    reps: list[Rep] = []
    skipped: list[dict] = []
    for view in VIEWS:
        for p in sorted((root / "Skeleton data" / view.capitalize()).glob("*.json")):
            mt = _NAME.match(p.name)
            if not mt or mt.group(1) != view:
                continue
            _, s, m, e = mt.groups()
            info = {"file": p.name, "view": view, "subject": s, "movement": m, "episode": e}
            if m not in MOVEMENTS:
                skipped.append({**info, "reason": "알 수 없는 동작"})
                continue
            sc = scores.get(s, {}).get(m, {}).get(e)
            if not sc:
                skipped.append({**info, "reason": "점수 없음"})
                continue
            med = median(sc)
            if med == 0:
                skipped.append({**info, "reason": "pain_score_0"})
                continue
            frames = [f.get("bodies") or [] for f in json.loads(p.read_text(encoding="utf8"))["frames"]]
            if not any(frames):
                skipped.append({**info, "reason": "몸이 검출된 프레임 없음"})
                continue
            reps.append(Rep(source="fms", exercise=MOVEMENTS[m], subject=s, seq=to_h36m(frames),
                            labels=binary_labels(MOVEMENTS[m], int(med < MAX_SCORE[m])),
                            meta={"view": view, "movement": m, "episode": e, "score": float(med),
                                  "scores": [float(x) for x in sc], "file": p.name}))
    return reps, skipped
