"""운동 정의를 한곳에 모은다(모델 선정 비교 설계 4.1·4.7절).

운동 키, 오류 종류 칸, 유지(hold) 운동 여부, 반복 신호 이름을 여기서만 정한다.
`ExerciseDef.signal`은 신호 이름(문자열)만 둔다. 신호 함수는 이후 작업(Task 3)이 만든다.
"""
from __future__ import annotations

from dataclasses import dataclass, field

ANY = "anyError"


@dataclass(frozen=True)
class ExerciseDef:
    """운동 하나의 정의.

    key: 운동 키. kinds: 오류 종류 칸(순서가 곧 라벨 열 순서). hold: 버티기 운동이면 True.
    signal: 반복을 나누는 신호 이름. None이면 신호로 나누지 않는다(통째 에피소드 또는 학습 전용).
    """
    key: str
    kinds: list[str] = field(default_factory=list)
    hold: bool = False
    signal: str | None = None


def _d(key: str, kinds: list[str], signal: str | None, hold: bool = False) -> ExerciseDef:
    return ExerciseDef(key=key, kinds=kinds, hold=hold, signal=signal)


# 순서 주의: 앞 세 운동(v2)의 키 순서와 칸 순서는 바꾸지 말 것.
EXERCISES: dict[str, ExerciseDef] = {d.key: d for d in [
    _d("squat", ["kneeIn", "shallow", "feetWide", "trunkLean"], "pelvis_height"),
    _d("lunge", ["shallow", "kneeOverToe"], "pelvis_height"),
    _d("plank", ["archedBack", "hunchBack"], None, hold=True),
    _d("pushup", [], "shoulder_height"),
    _d("deadlift", ["kneeForward", "roundBack"], "hip_angle"),
    _d("curl", ["drag", "half", "heave", "swing"], "elbow_angle"),
    _d("shoulderPress", [], "wrist_height"),
    _d("row", [], "elbow_angle"),
    _d("triceps", [], "elbow_angle"),
    _d("abs", [], "trunk_angle"),
    _d("rehab_armAbduction", [], "wrist_height"),
    _d("rehab_armVW", [], "wrist_height"),
    _d("rehab_tablePushup", [], "shoulder_height"),
    _d("rehab_legAbduction", [], "ankle_spread"),
    _d("fms_hurdleStep", [], "ankle_height"),
    _d("fms_aslr", [], "ankle_height"),
    _d("fms_shoulderMobility", [], None),  # 에피소드 통째
    _d("fms_rotary", [], None),  # 에피소드 통째
    _d("bench", [], None),  # AttentiveSkel 학습 전용(Task 8)
]}

# 운동별 머리의 칸: 종류 칸 + 마지막 anyError.
HEAD_LABELS: dict[str, list[str]] = {k: [*d.kinds, ANY] for k, d in EXERCISES.items()}

# v2 재현 경로가 쓰는 운동(칸 순서 고정).
V2_EXERCISES: tuple[str, ...] = ("squat", "lunge", "plank")
