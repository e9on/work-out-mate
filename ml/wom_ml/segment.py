"""반복 자르기와 버티기 조각(모델 선정 비교, 소스 로더 공통).

v2 Mendeley 스쿼트의 골반 높이 히스테리시스 방식(`sources/mendeley.py::find_reps_by_pelvis`)을
같은 원리로 일반화했다. 그 파일은 바꾸지 않는다.

관절 배열은 (F,17,3) [x, y(아래가 +), conf] H36M 17점. conf 0은 무효다.
(EC3D 3D 같은 (F,17,4) [x,y,z,conf]도 `hold_segment`는 받는다: 마지막 채널이 conf.)

신호 방향 규약: 모든 신호는 "쉬는 자세에서 작고, 동작의 가장 깊은/높은/굽힌 지점에서 큰" 값이다.
그래서 `hysteresis_reps`가 돌려주는 extreme은 항상 정규화 신호가 큰 쪽(0.65 넘는 쪽) 프레임이다.
  pelvis_height   골반 y / 다리 길이. 앉을수록 큼(y가 아래로 +라 그대로).
  shoulder_height 어깨 중점 y / 몸통 길이. 푸시업·테이블 푸시업에서 내려갈수록 큼.
  hip_angle       180 - (목-엉덩이-무릎 각도, 좌우 평균). 상체를 숙여 엉덩이를 접을수록 큼(데드리프트).
  elbow_angle     180 - 팔꿈치 각도(좌우 평균). 팔을 굽힐수록 큼(컬·로우·트라이셉스).
  wrist_height    -손목 y / 몸통 길이(좌우 평균). 손이 위로 갈수록 큼(숄더프레스·팔 벌리기).
  trunk_angle     골반→목 벡터가 수평과 이루는 각(도). 상체를 일으킬수록 큼(복근).
  ankle_spread    양 발목 x 간격 / 다리 길이. 다리를 벌릴수록 큼.
  ankle_height    양 발목 y 차이의 절댓값 / 다리 길이. 한 발을 들수록 큼(허들 스텝·ASLR).
무효 프레임(필요한 관절 conf 0)은 NaN이다. 정규화 길이는 영상 전체 중앙값이라 프레임별로 흔들리지 않는다.
"""
from __future__ import annotations

import warnings

import numpy as np

from wom_ml.skeleton import H36M

_I = {n: i for i, n in enumerate(H36M)}
_LEGS = [("l_hip", "l_knee", "l_ankle"), ("r_hip", "r_knee", "r_ankle")]
_ARMS = [("l_shoulder", "l_elbow", "l_wrist"), ("r_shoulder", "r_elbow", "r_wrist")]


# ---------------------------------------------------------------- 신호

def _valid(seq: np.ndarray, *names: str) -> np.ndarray:
    return (seq[:, [_I[n] for n in names], 2] > 0).all(axis=1)


def _xy(seq: np.ndarray, name: str) -> np.ndarray:
    return seq[:, _I[name], :2]


def _angle_deg(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """b에서 a와 c가 이루는 각(도)."""
    u, v = a - b, c - b
    den = np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1)
    with np.errstate(invalid="ignore", divide="ignore"):
        cos = np.einsum("fi,fi->f", u, v) / den
    return np.degrees(np.arccos(np.clip(cos, -1.0, 1.0)))


def _median_pos(d: np.ndarray) -> float | None:
    if len(d) == 0:
        return None
    m = float(np.median(d))
    return m if m > 1e-6 else None


def _leg_scale(seq: np.ndarray) -> float | None:
    """다리 길이(엉덩이-무릎-발목) 중앙값. v2 pelvis_height와 같다."""
    parts = []
    for h, k, a in _LEGS:
        ok = _valid(seq, h, k, a)
        d = (np.linalg.norm(_xy(seq, h) - _xy(seq, k), axis=-1)
             + np.linalg.norm(_xy(seq, k) - _xy(seq, a), axis=-1))
        parts.append(d[ok])
    return _median_pos(np.concatenate(parts))


def _torso_scale(seq: np.ndarray) -> float | None:
    """몸통 길이(골반-어깨 중점) 중앙값."""
    sh = (_xy(seq, "l_shoulder") + _xy(seq, "r_shoulder")) / 2
    ok = _valid(seq, "l_shoulder", "r_shoulder", "pelvis")
    return _median_pos(np.linalg.norm(sh - _xy(seq, "pelvis"), axis=-1)[ok])


def _nan(f: int) -> np.ndarray:
    return np.full(f, np.nan)


def _side_mean(vals: list[np.ndarray], oks: list[np.ndarray]) -> np.ndarray:
    st = np.stack([np.where(o, v, np.nan) for v, o in zip(vals, oks)])
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # 양쪽 다 NaN인 프레임
        return np.nanmean(st, axis=0)


def signal_of(name: str, seq: np.ndarray) -> np.ndarray:
    """(F,17,3) → (F,) 반복 신호. 방향 규약은 모듈 docstring. 무효 프레임은 NaN."""
    seq = np.asarray(seq, dtype=np.float64)
    f = len(seq)
    if name == "pelvis_height":
        sc = _leg_scale(seq)
        if sc is None:
            return _nan(f)
        return np.where(_valid(seq, "pelvis"), _xy(seq, "pelvis")[:, 1] / sc, np.nan)
    if name in ("ankle_spread", "ankle_height"):
        sc = _leg_scale(seq)
        if sc is None:
            return _nan(f)
        d = _xy(seq, "l_ankle") - _xy(seq, "r_ankle")
        v = np.abs(d[:, 0]) if name == "ankle_spread" else np.abs(d[:, 1])
        return np.where(_valid(seq, "l_ankle", "r_ankle"), v / sc, np.nan)
    if name == "hip_angle":
        neck = _xy(seq, "neck")
        vals = [180.0 - _angle_deg(neck, _xy(seq, h), _xy(seq, k)) for h, k, _ in _LEGS]
        return _side_mean(vals, [_valid(seq, "neck", h, k) for h, k, _ in _LEGS])
    if name == "elbow_angle":
        vals = [180.0 - _angle_deg(_xy(seq, s), _xy(seq, e), _xy(seq, w)) for s, e, w in _ARMS]
        return _side_mean(vals, [_valid(seq, s, e, w) for s, e, w in _ARMS])
    if name == "trunk_angle":
        v = _xy(seq, "neck") - _xy(seq, "pelvis")
        ang = np.degrees(np.arctan2(np.abs(v[:, 1]), np.abs(v[:, 0])))
        return np.where(_valid(seq, "neck", "pelvis"), ang, np.nan)
    if name == "shoulder_height":
        sc = _torso_scale(seq)
        if sc is None:
            return _nan(f)
        sh = (_xy(seq, "l_shoulder") + _xy(seq, "r_shoulder")) / 2
        return np.where(_valid(seq, "l_shoulder", "r_shoulder"), sh[:, 1] / sc, np.nan)
    if name == "wrist_height":
        sc = _torso_scale(seq)
        if sc is None:
            return _nan(f)
        vals = [-_xy(seq, w)[:, 1] / sc for _, _, w in _ARMS]
        return _side_mean(vals, [_valid(seq, w) for _, _, w in _ARMS])
    raise ValueError(f"알 수 없는 신호 이름: {name}")


# ---------------------------------------------------------------- 반복 자르기

def _median5(a: np.ndarray) -> np.ndarray:
    pad = np.pad(a, 2, mode="edge")
    return np.median(np.stack([pad[i:i + len(a)] for i in range(5)]), axis=0)


def hysteresis_reps(sig: np.ndarray, lo: float = 0.35, hi: float = 0.65,
                    min_range: float | None = None) -> list[tuple[int, int, int]]:
    """신호 → [(start, end, extreme)]. start·extreme은 프레임 인덱스, end는 끝 프레임(포함).

    NaN은 가까운 유효 프레임 값으로 메우고 5프레임 중앙값으로 평활한 뒤, 5·95퍼센타일을 0~1로
    정규화한다(v2 Mendeley와 같다). 쉬는 쪽(≤lo)에서 무장하고, hi 이상에 닿았다가 다시 lo 이하로
    돌아오면 반복 1회다. start는 hi로 향하기 전 마지막으로 쉬던 프레임, extreme은 그 반복에서
    정규화 신호가 가장 큰 프레임. 끝까지 돌아오지 않은 반복은 세지 않는다.
    min_range가 있으면 5~95퍼센타일 폭(신호 단위)이 그보다 작을 때 빈 목록이다. 없으면 완전 평탄만 거른다.
    """
    x = np.asarray(sig, dtype=np.float64)
    ok = np.isfinite(x)
    if ok.sum() < 2:
        return []
    idx = np.arange(len(x))
    h = _median5(np.interp(idx, idx[ok], x[ok]))
    p5, p95 = np.percentile(h, [5, 95])
    rng = float(p95 - p5)
    if rng < 1e-9 or (min_range is not None and rng < min_range):
        return []
    n = (h - p5) / rng
    reps, i, prev_end, armed, m = [], 0, 0, False, len(n)
    while i < m:
        if n[i] <= lo:
            armed = True
        if armed and n[i] >= hi:
            s = i
            while s - 1 >= prev_end and n[s - 1] > lo:
                s -= 1
            s = max(s - 1, prev_end)  # 마지막으로 쉬던 프레임
            j = i
            while j < m and n[j] > lo:
                j += 1
            if j >= m:
                break  # 끝까지 돌아오지 않음
            reps.append((s, j, s + int(np.argmax(n[s:j + 1]))))
            prev_end = j
            i = j
        else:
            i += 1
    return reps


def windows(start: int, end: int, fps: float, win_s: float = 2.0,
            hop_s: float = 1.0) -> list[tuple[int, int]]:
    """[start, end) 구간을 win_s초 창으로 hop_s초씩 밀며 자른다. 끝이 모자란 창은 버린다."""
    w, hop = int(round(win_s * fps)), int(round(hop_s * fps))
    return [(a, a + w) for a in range(start, end - w + 1, hop)]


# ---------------------------------------------------------------- 버티기 구간

HOLD_ANGLE_DEG = 90.0    # 어깨-엉덩이-발목 각도 하한. 플랭크 자세인지만 거른다(아래 근거)
HOLD_SPEED_PCT = 30.0    # 0.5초 평균 속도 하위 퍼센타일
HOLD_SMOOTH_S = 0.5
# 속도 하한(몸 길이/초): 이미 거의 가만한 조각에서 하위 30%만 고르지 않게 한다. EC3D 플랭크 조각의
# 0.5초 평균 속도는 중앙 0.11, 90분위 0.25 몸길이/초(미세한 흔들림)라 0.15를 바닥으로 둔다.
HOLD_SPEED_FLOOR = 0.15
# 각도 하한 근거(EC3D 플랭크 103개 3D 각도, Task 3 확인): 정상 최대각 중앙 161°·최소각 147°,
# 허리 꺾임 최대 178~180°, 등 굽음은 최대각 중앙 146°(95% 156°)·최소각 101~129°.
# 처음 시작점이던 160°는 정상 71%·등 굽음 전체를 버린다(자세 오류 자체가 각도를 바꾸므로 라벨 누출).
# 그래서 오류 종류와 무관하게 "몸이 접히지 않은" 90°로 낮췄고, 오류 판정은 모델이 하게 둔다.


def hold_segment(seq: np.ndarray, fps: float) -> tuple[int, int] | None:
    """버티는 가장 긴 연속 구간 (start, end), end는 미포함. 없으면 None.

    어깨·엉덩이·발목(좌우 중점)이 이루는 각이 90° 이상이고, 같은 세 점의 속도(몸 길이/초)를
    0.5초 이동 평균한 값이 하위 30%(또는 0.15 몸길이/초 중 큰 값) 이내인 프레임이 이어진 가장 긴 구간. 좌표는 마지막 채널(conf)을
    뺀 전부(2D·3D 모두)를 쓴다.
    """
    seq = np.asarray(seq, dtype=np.float64)
    f = len(seq)
    if f < 3:
        return None
    xyz, conf = seq[..., :-1], seq[..., -1]

    def mid(a, b):
        return (xyz[:, _I[a]] + xyz[:, _I[b]]) / 2, (conf[:, _I[a]] > 0) & (conf[:, _I[b]] > 0)

    sh, o1 = mid("l_shoulder", "r_shoulder")
    hp, o2 = mid("l_hip", "r_hip")
    an, o3 = mid("l_ankle", "r_ankle")
    ok = o1 & o2 & o3
    if ok.sum() < 3:
        return None
    u, v = sh - hp, an - hp
    den = np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1)
    with np.errstate(invalid="ignore", divide="ignore"):
        ang = np.degrees(np.arccos(np.clip((u * v).sum(-1) / den, -1, 1)))
    body = float(np.median(np.linalg.norm(sh - an, axis=-1)[ok]))
    if body < 1e-6:
        return None
    pts = np.stack([sh, hp, an], axis=1) / body  # (F,3,D)
    step = np.linalg.norm(np.diff(pts, axis=0), axis=-1).mean(axis=1) * fps  # (F-1,)
    spd = np.concatenate([step[:1], step])
    spd = np.where(ok & np.r_[True, ok[:-1]], spd, np.nan)
    idx = np.arange(f)
    good = np.isfinite(spd)
    spd = np.interp(idx, idx[good], spd[good])
    w = max(1, int(round(HOLD_SMOOTH_S * fps)))
    sm = np.convolve(np.pad(spd, (w // 2, w - 1 - w // 2), mode="edge"), np.ones(w) / w, mode="valid")
    thr = max(np.percentile(sm[ok], HOLD_SPEED_PCT), HOLD_SPEED_FLOOR)
    straight = ok & (ang >= HOLD_ANGLE_DEG)
    mask = straight & (sm <= thr)
    best, cur = (0, 0), None
    for t in range(f + 1):
        on = t < f and mask[t]
        if on and cur is None:
            cur = t
        elif not on and cur is not None:
            if t - cur > best[1] - best[0]:
                best = (cur, t)
            cur = None
    if best[1] <= best[0]:
        return None
    # 중앙 이동 평균은 움직임 가장자리를 w/2프레임 안쪽으로 번지게 하므로 그만큼 되돌린다(곧은 프레임 안에서만).
    a, b = best
    for _ in range(w // 2):
        if a > 0 and straight[a - 1]:
            a -= 1
        if b < f and straight[b]:
            b += 1
    return a, b
