"""데이터 소스(EC3D, Zenodo, 본인 녹화)를 반복 1회 단위 `Rep`으로 읽는다.

`Rep`과 `HEAD_LABELS`는 여기 두고 `wom_ml.dataset`이 다시 내보낸다(소스 모듈이 dataset을
import하면 순환이 생기므로).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

import numpy as np

# 운동별 머리의 오류 칸. 순서가 곧 라벨 배열의 열 순서다 — 바꾸지 말 것.
HEAD_LABELS: dict[str, list[str]] = {
    # 2차 실험(7.1절)부터 각 운동 마지막에 anyError("오류 있음")를 둔다. 오류 종류 라벨이 있는 소스는
    # 종류 칸의 OR로 채우고, 바름/틀림만 있는 소스는 종류 칸을 -1(모름)로 둔다.
    "squat": ["kneeIn", "shallow", "feetWide", "trunkLean", "anyError"],
    "lunge": ["shallow", "kneeOverToe", "anyError"],
    "plank": ["archedBack", "hunchBack", "anyError"],
}
ANY = "anyError"


@dataclass
class Rep:
    """반복 1회.

    seq: 정규화 전 좌표.
      - zenodo·own·own2·mendeley·rehab: (F,17,3) [x, y, conf] 2D. 화소 비율(가로:세로)이 실제와 같게 맞춘 좌표.
      - ec3d: (F,17,4) [x, y, z, conf] 카메라식 3D(투영 전). yaw 투영은 dataset.build_arrays가 한다.
    labels: 그 운동 머리의 오류 칸 전부(HEAD_LABELS 순서), 값 0/1, 모르는 칸은 -1(손실·평가에서 가림).
    meta: 소스별 부가 정보(own: file, index, group / ec3d: name, cls, rep / zenodo: file).
    """
    source: Literal["ec3d", "zenodo", "own", "mendeley", "rehab", "own2"]
    exercise: Literal["squat", "lunge", "plank"]
    subject: str
    seq: np.ndarray
    labels: dict[str, int]
    meta: dict = field(default_factory=dict)


def empty_labels(exercise: str) -> dict[str, int]:
    """그 운동의 오류 칸을 모두 0으로(HEAD_LABELS 순서)."""
    return {k: 0 for k in HEAD_LABELS[exercise]}


def fill_any_error(exercise: str, lab: dict[str, int]) -> dict[str, int]:
    """종류 칸에서 anyError를 정해 새 dict로 돌려준다(HEAD_LABELS 순서).

    하나라도 1이면 1. 1이 없고 하나라도 -1(모름)이면 -1(오류가 숨어 있을 수 있어 0이라 단정 못 함). 전부 0이면 0.
    """
    kinds = [lab[k] for k in HEAD_LABELS[exercise] if k != ANY]
    any_err = 1 if 1 in kinds else (-1 if -1 in kinds else 0)
    return {k: (any_err if k == ANY else lab[k]) for k in HEAD_LABELS[exercise]}


def make_labels(exercise: str, *on: str) -> dict[str, int]:
    """on에 적힌 칸만 1, anyError는 종류 칸의 OR. 없는 칸 이름이면 예외(오타로 라벨이 조용히 사라지지 않게)."""
    lab = empty_labels(exercise)
    for k in on:
        if k not in lab:
            raise ValueError(f"{exercise} 머리에 없는 라벨 칸: {k}")
        lab[k] = 1
    return fill_any_error(exercise, lab)


def binary_labels(exercise: str, bad: int) -> dict[str, int]:
    """바름/틀림만 아는 소스(Mendeley, REHAB24-6)용: 종류 칸은 -1(모름), anyError만 bad(0/1)."""
    if bad not in (0, 1):
        raise ValueError(f"bad는 0 또는 1이어야 함: {bad}")
    return {k: (bad if k == ANY else -1) for k in HEAD_LABELS[exercise]}
