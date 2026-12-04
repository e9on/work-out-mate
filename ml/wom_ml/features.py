"""모델 선정 후보 1·2: 관절 각도 특징 + 로지스틱 회귀(LR) / LightGBM.

입력 X (N,64,17,3) [x, y(아래가 +), conf] H36M 17점을 사람이 읽을 수 있는 각도·비율 시계열 12개로 바꾸고,
시계열마다 요약 통계를 뽑아 (N, D) 특징을 만든다(`angle_features`). 그 위에서 운동·칸마다 따로 LR 또는 LightGBM을
학습한다(`fit_feature_model`). 오염 검사·val 선택·임계값은 select_train(Task 12)의 함수를 그대로 쓴다.

## 특징 (D = 12 시계열 x 6 통계 + 좌우 차이 4 + 극값 순간 값 12 = 88)
시계열(프레임마다, 단위: 각도는 도(degree), 비율은 무차원):
- 각도 9개: l_knee·r_knee(엉덩이-무릎-발목), l_hip·r_hip(어깨-엉덩이-무릎), trunk(골반->목 벡터와 수직선 사이각),
  l_elbow·r_elbow(어깨-팔꿈치-손목), l_shoulder·r_shoulder(팔꿈치-어깨-엉덩이 = 팔-몸통 사이각)
- 거리 비율 3개: ankle_hip_ratio(발목 간격/엉덩이 간격), knee_ankle_ratio(무릎 간격/발목 간격),
  wrist_shoulder_ratio(손목 간격/어깨 간격). 간격은 2D 유클리드 거리.
시계열마다 6개 통계(접미사): min, max, range(max-min), tmin·tmax(최솟값·최댓값이 나온 시점, 유효 프레임이 아니라
전체 64프레임 기준 0~1로 정규화한 위치 = idx/63), maxvel(인접한 두 프레임이 모두 유효할 때의 프레임 간 변화 절댓값의 최댓값).
좌우 차이 평균 4개: lrdiff_knee·hip·elbow·shoulder = 두 쪽이 모두 유효한 프레임에서 (왼쪽 - 오른쪽)의 평균.
극값 순간 값 12개(접미사 atext): 반복의 "극값 순간"에서 그 시계열의 값. 극값 순간 = 그 운동 주 신호
`EXERCISES[ex].signal`(segment.signal_of)이 가장 큰 유효 프레임(신호 방향 규약상 큰 쪽이 가장 깊은/굽힌 쪽,
hysteresis_reps의 extreme과 같은 방향). 주 신호가 None인 운동(plank, fms_shoulderMobility, fms_rotary, bench)은
"어떤 시계열이든 유한한 프레임"(유효 프레임)의 가운데 프레임(유효 프레임 목록의 len//2번째)이다. 그 프레임에서 시계열이
무효면 NaN이다(가까운 프레임으로 대체하지 않는다). 그래서 angle_features는 운동을 받는다. D는 운동과 무관하게 고정이다.
좌우 반전하면 l_*<->r_* 특징이 맞바뀌고 lrdiff_* 부호만 바뀌며 trunk·비율 특징은 그대로다.

무효 처리: 시계열 한 프레임은 필요한 관절이 모두 conf>0이고 벡터 길이가 0이 아닐 때만 유효하다. 무효 프레임은 모든
통계에서 빠지고, 유효 프레임이 하나도 없으면(속도는 인접 유효 쌍이 없으면) 그 통계는 NaN이다. LightGBM은 NaN을
그대로 받고, LR은 train 중앙값(그 운동 train 행)으로 채운 뒤 표준화한다(중앙값을 못 구하는 특징은 0).

## 학습 (`fit_feature_model`)
운동마다·칸마다 따로 학습하고 class_weight="balanced"다(소스 균형 sample_weight는 곱해진다). 양성이나 음성이 없는 칸은
학습하지 않고 train 양성 비율의 상수 확률로 둔다(constant_columns에 기록). 설정 선택은 운동마다 하나: val의
채점 가능한 행으로 anyError AUC가 가장 높은 설정(동점이면 그리드의 앞쪽). 임계값·val 점수는 Task 12 fit_multi와 같은
규칙(tune_thresholds + 소스 균형 Youden, 운동 평균 AUC 동일 가중).
결과 확률은 `predict_probs`가 {운동: (그 운동 행 수, 칸 수)}로 낸다 — Task 12 `score`가 그대로 받는 형식이다.

설정 그리드(함수 인자, Task 19가 정한다). 기본값:
- LR: cfg["lr_grid"] = (0.01, 0.1, 1.0) (C. 특징이 88개뿐이라 규제를 강하게~약하게 넓게 훑는다)
- LightGBM: cfg["lgbm_grid"] = num_leaves {7, 15} x learning_rate {0.05, 0.1} x n_estimators {100, 300} = 8개
  (표본이 수천 행뿐이라 얕은 트리 + 낮은 학습률/적은 트리 조합으로 과적합 정도를 val로 가린다)
"""
from __future__ import annotations

import itertools
import json
import pickle
import time
import warnings
from pathlib import Path
from typing import Literal

import numpy as np

from wom_ml import select_train as st
from wom_ml import train as tr
from wom_ml.exercises import EXERCISES
from wom_ml.segment import signal_of
from wom_ml.skeleton import H36M
from wom_ml.sources import ALL_HEAD_LABELS

_J = {n: i for i, n in enumerate(H36M)}
EPS = 1e-6
_T_DEN = 63.0  # tmin·tmax 정규화(T=64)

LR_GRID = (0.01, 0.1, 1.0)
LGBM_GRID = [{"num_leaves": nl, "learning_rate": lr, "n_estimators": ne}
             for nl, lr, ne in itertools.product((7, 15), (0.05, 0.1), (100, 300))]
MAX_ITER = 2000

# (이름, 세 점 (a, 꼭짓점 b, c)) — b에서 a·c 사이의 각도
_ANGLES = [("l_knee", ("l_hip", "l_knee", "l_ankle")), ("r_knee", ("r_hip", "r_knee", "r_ankle")),
           ("l_hip", ("l_shoulder", "l_hip", "l_knee")), ("r_hip", ("r_shoulder", "r_hip", "r_knee")),
           ("l_elbow", ("l_shoulder", "l_elbow", "l_wrist")), ("r_elbow", ("r_shoulder", "r_elbow", "r_wrist")),
           ("l_shoulder", ("l_elbow", "l_shoulder", "l_hip")), ("r_shoulder", ("r_elbow", "r_shoulder", "r_hip"))]
SERIES = ["l_knee", "r_knee", "l_hip", "r_hip", "trunk", "l_elbow", "r_elbow", "l_shoulder", "r_shoulder",
          "ankle_hip_ratio", "knee_ankle_ratio", "wrist_shoulder_ratio"]
STATS = ["min", "max", "range", "tmin", "tmax", "maxvel"]
LR_PAIRS = [("knee", "l_knee", "r_knee"), ("hip", "l_hip", "r_hip"), ("elbow", "l_elbow", "r_elbow"),
            ("shoulder", "l_shoulder", "r_shoulder")]
FEATURE_NAMES: list[str] = ([f"{s}_{t}" for s in SERIES for t in STATS] + [f"lrdiff_{n}" for n, _, _ in LR_PAIRS]
                            + [f"{s}_atext" for s in SERIES])


def feature_dim() -> int:
    return len(FEATURE_NAMES)


# ---------------------------------------------------------------- 특징 계산
def _angle(P, valid, a, b, c):
    """(n,T,17,2)·(n,T,17) -> b에서 a-b-c 각도(도) (n,T), 무효 프레임은 NaN."""
    u, v = P[:, :, _J[a]] - P[:, :, _J[b]], P[:, :, _J[c]] - P[:, :, _J[b]]
    nu, nv = np.linalg.norm(u, axis=-1), np.linalg.norm(v, axis=-1)
    ok = valid[:, :, _J[a]] & valid[:, :, _J[b]] & valid[:, :, _J[c]] & (nu > EPS) & (nv > EPS)
    cos = (u * v).sum(-1) / np.where(ok, nu * nv, 1.0)
    return np.where(ok, np.degrees(np.arccos(np.clip(cos, -1.0, 1.0))), np.nan)


def _gap(P, valid, a, b):
    d = np.linalg.norm(P[:, :, _J[a]] - P[:, :, _J[b]], axis=-1)
    return d, valid[:, :, _J[a]] & valid[:, :, _J[b]]


def _ratio(P, valid, num, den):
    n, okn = _gap(P, valid, *num)
    d, okd = _gap(P, valid, *den)
    ok = okn & okd & (d > EPS)
    return np.where(ok, n / np.where(ok, d, 1.0), np.nan)


def _series(P, valid) -> np.ndarray:
    """(n,T,17,2),(n,T,17) -> (n,T,12) 시계열(무효 NaN). 순서는 SERIES."""
    out = {name: _angle(P, valid, *pts) for name, pts in _ANGLES}
    # 몸통-수직: 골반->목 벡터와 위쪽 수직선(0,-1)의 사이각
    v = P[:, :, _J["neck"]] - P[:, :, _J["pelvis"]]
    nv = np.linalg.norm(v, axis=-1)
    ok = valid[:, :, _J["neck"]] & valid[:, :, _J["pelvis"]] & (nv > EPS)
    cos = -v[..., 1] / np.where(ok, nv, 1.0)
    out["trunk"] = np.where(ok, np.degrees(np.arccos(np.clip(cos, -1.0, 1.0))), np.nan)
    out["ankle_hip_ratio"] = _ratio(P, valid, ("l_ankle", "r_ankle"), ("l_hip", "r_hip"))
    out["knee_ankle_ratio"] = _ratio(P, valid, ("l_knee", "r_knee"), ("l_ankle", "r_ankle"))
    out["wrist_shoulder_ratio"] = _ratio(P, valid, ("l_wrist", "r_wrist"), ("l_shoulder", "r_shoulder"))
    return np.stack([out[s] for s in SERIES], axis=-1)


def _stats(S: np.ndarray) -> np.ndarray:
    """(n,T,K) 시계열(NaN 무효) -> (n,K,6) [min,max,range,tmin,tmax,maxvel]."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        anyv = np.isfinite(S).any(axis=1)                    # (n,K)
        mn, mx = np.nanmin(S, axis=1), np.nanmax(S, axis=1)
        tmin = np.argmin(np.where(np.isfinite(S), S, np.inf), axis=1) / _T_DEN
        tmax = np.argmax(np.where(np.isfinite(S), S, -np.inf), axis=1) / _T_DEN
        vel = np.abs(np.diff(S, axis=1))                     # 인접 두 프레임이 모두 유효할 때만 유한
        mv = np.nanmax(vel, axis=1) if vel.shape[1] else np.full(mn.shape, np.nan)
    out = np.stack([mn, mx, mx - mn, np.where(anyv, tmin, np.nan), np.where(anyv, tmax, np.nan), mv], axis=-1)
    return out


def _extreme_frames(X: np.ndarray, S: np.ndarray, signal: str | None) -> np.ndarray:
    """(n,) 극값 순간 프레임 인덱스, 없으면 -1. signal이 있으면 signal_of 최대 유효 프레임, None이면 유효 프레임의 가운데."""
    out = np.full(len(X), -1, np.int64)
    for i in range(len(X)):
        if signal is None:
            fr = np.flatnonzero(np.isfinite(S[i]).any(axis=-1))
            if len(fr):
                out[i] = fr[len(fr) // 2]
        else:
            sig = signal_of(signal, X[i])
            if np.isfinite(sig).any():
                out[i] = int(np.nanargmax(sig))
    return out


def _angle_features_chunk(X: np.ndarray, signal: str | None) -> np.ndarray:
    P = X[..., :2].astype(np.float64)
    valid = np.isfinite(P).all(-1) & (X[..., 2] > 0)
    P = np.where(valid[..., None], P, 0.0)
    S = _series(P, valid)
    st_ = _stats(S)                                           # (n,12,6)
    idx = {s: i for i, s in enumerate(SERIES)}
    lr = []
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        for _, l, r in LR_PAIRS:
            d = S[:, :, idx[l]] - S[:, :, idx[r]]            # 한쪽이라도 무효면 NaN
            lr.append(np.nanmean(d, axis=1))
    fr = _extreme_frames(X, S, signal)
    at = np.where((fr >= 0)[:, None], S[np.arange(len(X)), np.maximum(fr, 0)], np.nan)
    return np.concatenate([st_.reshape(len(X), -1), np.stack(lr, axis=-1), at], axis=1)


def angle_features(X: np.ndarray, exercise: str, chunk: int = 1024) -> np.ndarray:
    """(N,64,17,3) -> (N, D) float32 각도·비율 특징(모듈 docstring). 무효는 NaN. FEATURE_NAMES가 열 이름.
    exercise: 극값 순간 값(atext)을 정하는 운동 키(EXERCISES[exercise].signal)."""
    if exercise not in EXERCISES:
        raise ValueError(f"알 수 없는 운동: {exercise}")
    signal = EXERCISES[exercise].signal
    X = np.asarray(X)
    if X.ndim != 4 or X.shape[2:] != (17, 3):
        raise ValueError(f"X는 (N,T,17,3)이어야 함: {X.shape}")
    out = np.empty((len(X), feature_dim()), np.float32)
    for i in range(0, len(X), chunk):
        out[i:i + chunk] = _angle_features_chunk(X[i:i + chunk], signal)
    return out


# ---------------------------------------------------------------- 모델
def _import_lightgbm():
    """lightgbm 모듈 또는 None(설치 안 됨)."""
    try:
        import lightgbm
        return lightgbm
    except ImportError:
        return None


def _cfg_key(c: dict) -> str:
    return json.dumps(c, sort_keys=True)


def _impute_stats(F: np.ndarray):
    """train 특징의 열별 중앙값(전부 NaN이면 0), 채운 뒤의 평균·표준편차(0이면 1)."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        med = np.nanmedian(F, axis=0)
    med = np.where(np.isfinite(med), med, 0.0)
    Fi = np.where(np.isfinite(F), F, med[None])
    mean, scale = Fi.mean(0), Fi.std(0)
    return med, mean, np.where(scale > 1e-12, scale, 1.0)


def _fit_columns(kind, F, y, sw, config, seed, prep, lgbm_params):
    """칸마다 학습. 반환 [{"const": p} | {"coef","intercept"} | {"est"}]와 상수 칸 이름 위치."""
    cols = []
    if kind == "lr":
        from sklearn.exceptions import ConvergenceWarning
        from sklearn.linear_model import LogisticRegression
        Z = (np.where(np.isfinite(F), F, prep["median"][None]) - prep["mean"]) / prep["scale"]
    for j in range(y.shape[1]):
        ok = y[:, j] >= 0
        t = y[ok, j]
        if len(t) == 0 or t.min() == t.max():
            cols.append({"const": float(t.mean()) if len(t) else 0.5})
            continue
        w = None if sw is None else sw[ok]
        if kind == "lr":
            m = LogisticRegression(C=float(config["C"]), class_weight="balanced", max_iter=MAX_ITER)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", ConvergenceWarning)
                m.fit(Z[ok], t, sample_weight=w)
            cols.append({"coef": m.coef_[0].copy(), "intercept": float(m.intercept_[0])})
        else:
            lgb = _import_lightgbm()
            params = {"class_weight": "balanced", "subsample": 0.8, "subsample_freq": 1, "colsample_bytree": 0.8,
                      "random_state": int(seed), "n_jobs": 4, "verbose": -1, **lgbm_params, **config}
            m = lgb.LGBMClassifier(**params)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                m.fit(F[ok], t, sample_weight=w)
            cols.append({"est": m})
    return cols


def _predict_model(kind: str, mdl: dict, F: np.ndarray) -> np.ndarray:
    """한 운동 모델 + 특징 (n,D) -> 확률 (n,칸)."""
    n, cols = len(F), mdl["cols"]
    out = np.zeros((n, len(cols)), np.float64)
    if n == 0:  # val·채점 분할에 그 운동 행이 없음(예: train에만 있는 벤치). LightGBM은 0행을 받지 못한다
        return out
    if kind == "lr":
        p = mdl["prep"]
        Z = (np.where(np.isfinite(F), F, p["median"][None]) - p["mean"]) / p["scale"]
    for j, c in enumerate(cols):
        if "const" in c:
            out[:, j] = c["const"]
        elif kind == "lr":
            z = np.clip(Z @ c["coef"] + c["intercept"], -500, 500)
            out[:, j] = 1.0 / (1.0 + np.exp(-z))
        else:
            out[:, j] = c["est"].predict_proba(F)[:, 1]
    return out


def _features_for(split, rows, ex: str) -> np.ndarray:
    return angle_features(np.asarray(split[0])[rows], ex)


def fit_feature_model(kind: Literal["lr", "lgbm"], data: dict, cfg: dict, seed: int, sample_weight=None) -> dict:
    """운동·칸마다 따로 학습(모듈 docstring). data = {"train", "val"(선택)} = (X, Y, meta) 분할. test·final은 읽지 않는다.

    cfg(없으면 select_train.DEFAULT_CFG_MS의 같은 이름 키): exercises, split_json, allow_test_people,
    allow_unfrozen_split(오염 검사 — fail-closed, select_train.assert_not_eval_ms와 같다) 그리고
      - lr_grid: C 목록(기본 (0.01, 0.1, 1.0))
      - lgbm_grid: LightGBM 설정 dict 목록(num_leaves·learning_rate·n_estimators, 기본 8개)
      - lgbm_params: 모든 설정에 공통으로 덮어쓸 LGBMClassifier 인자(선택)
      - chosen: {운동: 설정} — val 없이 학습(최종 관문 재학습)할 때 1단계에서 고른 설정. val과 함께 줄 수 없다.
    val이 있으면 운동마다 val anyError AUC(채점 가능한 행)로 설정을 고르고 val로 임계값을 정한다(Task 12와 같은 규칙).
    sample_weight: train 행마다 손실 가중치(길이 = train 행 수), class_weight와 곱해진다.
    lightgbm이 없으면 kind="lgbm"은 {"status": "skipped_no_dep", ...}를 돌려준다.
    반환: status, kind, seed, exercises, chosen, val_auc_by_config, val_score(운동 평균 AUC), val_by_exercise, val_excluded,
    thresholds({운동: {칸: 값}} | None), threshold_rule, constant_columns({운동: [칸]}), n_train, guard, feature_dim,
    seconds, sample_weight, model({운동: 모델}). 확률은 predict_probs로 낸다.
    """
    if kind not in ("lr", "lgbm"):
        raise ValueError(f"kind는 lr 또는 lgbm: {kind}")
    if kind == "lgbm" and _import_lightgbm() is None:
        return {"status": "skipped_no_dep", "kind": "lgbm", "dependency": "lightgbm"}
    cfg = {**st.DEFAULT_CFG_MS, **cfg}
    train, val = data["train"], data.get("val")
    chosen_in = cfg.get("chosen")
    if chosen_in is not None and val is not None:
        raise ValueError("cfg['chosen'](고정 설정)과 val을 함께 줄 수 없음 — val을 말없이 무시하지 않는다")
    if chosen_in is None and val is None:
        raise ValueError("val이 없으면 cfg['chosen']({운동: 설정})을 줘야 한다")
    if cfg["allow_test_people"] and (chosen_in is None or val is not None):
        raise ValueError("allow_test_people=True(refit)는 cfg['chosen']이 필요하고 val·임계값 경로를 쓰지 않는다")
    guard_mode = st.assert_not_eval_ms(train[2], "train", cfg["split_json"], cfg["allow_test_people"],
                                       cfg["allow_unfrozen_split"])
    if val is not None:
        st.assert_not_eval_ms(val[2], "val", cfg["split_json"], False, cfg["allow_unfrozen_split"])
    exercises = sorted(cfg["exercises"] or [ex for ex in ALL_HEAD_LABELS if len(st._rows(train, ex))])
    tr_rows = {ex: st._rows(train, ex) for ex in exercises}
    empty = [ex for ex, r in tr_rows.items() if len(r) == 0]
    if empty:
        raise ValueError(f"train에 샘플이 없는 운동: {empty}")
    sw_all = None
    if sample_weight is not None:
        sw_all = np.asarray(sample_weight, dtype=np.float64).reshape(-1)
        if len(sw_all) != len(train[2]):
            raise ValueError(f"sample_weight 길이 {len(sw_all)} != train 행 수 {len(train[2])}")
        if (sw_all < 0).any() or not np.isfinite(sw_all).all():
            raise ValueError("sample_weight는 0 이상 유한값")
    grid = ([{"C": float(c)} for c in cfg.get("lr_grid", LR_GRID)] if kind == "lr"
            else [dict(g) for g in cfg.get("lgbm_grid", LGBM_GRID)])
    lgbm_params = dict(cfg.get("lgbm_params") or {})
    if not grid and chosen_in is None:
        raise ValueError("설정 그리드가 비어 있음")

    t0 = time.time()
    model, chosen, by_cfg, constant, val_by, val_pred = {}, {}, {}, {}, {}, {}
    for ex in exercises:
        names = ALL_HEAD_LABELS[ex]
        rows = tr_rows[ex]
        F = _features_for(train, rows, ex)
        y = np.asarray(train[1][ex])[rows]
        sw = None if sw_all is None else sw_all[rows]
        med, mean, scale = _impute_stats(F) if kind == "lr" else (None, None, None)
        prep = {"median": med, "mean": mean, "scale": scale}

        def build(config):
            return {"prep": prep, "config": config,
                    "cols": _fit_columns(kind, F, y, sw, config, seed, prep, lgbm_params)}

        if chosen_in is not None:
            if ex not in chosen_in:
                raise ValueError(f"cfg['chosen']에 {ex}의 설정이 없음")
            model[ex] = build(dict(chosen_in[ex]))
            chosen[ex] = dict(chosen_in[ex])
        else:
            vrows = st._rows(val, ex)
            vrows = vrows[st._scorable(val[2], vrows)]
            Fv = _features_for(val, vrows, ex)
            yv = np.asarray(val[1][ex])[vrows]
            ya = yv[:, -1]
            usable = len(ya) > 0 and (ya == 1).any() and (ya == 0).any()
            aucs, fits = {}, {}
            from sklearn.metrics import roc_auc_score
            for config in grid:
                m = build(config)
                fits[_cfg_key(config)] = m
                if usable:
                    ok = ya >= 0
                    aucs[_cfg_key(config)] = float(roc_auc_score(ya[ok], _predict_model(kind, m, Fv)[ok, -1]))
                else:
                    aucs[_cfg_key(config)] = None
            by_cfg[ex] = aucs
            if usable:
                best = max(range(len(grid)), key=lambda i: (aucs[_cfg_key(grid[i])], -i))  # 동점이면 앞쪽
            else:
                best = len(grid) // 2   # val로 못 고르면 그리드 가운데(raw_lr와 같은 규칙)
            chosen[ex] = grid[best]
            model[ex] = fits[_cfg_key(grid[best])]
            val_by[ex] = {"auc": aucs[_cfg_key(grid[best])], "n": int(len(ya)), "n_pos": int((ya == 1).sum()),
                          "n_neg": int((ya == 0).sum()), "usable": bool(usable), "select_fallback": None if usable
                          else ("no_rows" if len(ya) == 0 else "one_class")}
            val_pred[ex] = (vrows, yv, _predict_model(kind, model[ex], Fv))
        constant[ex] = [c for c, col in zip(names, model[ex]["cols"]) if "const" in col]

    thresholds, rule, val_score, val_excl = None, None, None, None
    if val is not None:
        thresholds, rule = {}, {}
        for ex in exercises:
            names = ALL_HEAD_LABELS[ex]
            vrows, yv, pv = val_pred[ex]
            if len(vrows) == 0:
                thresholds[ex] = {c: tr.THRESHOLD for c in names}
                rule[ex] = {c: "fixed_0.5_no_val" for c in names}
                continue
            vm = [val[2][i] for i in vrows]
            thresholds[ex] = tr.tune_thresholds(yv, pv, names, vm, guard=st._guard(cfg))
            rule[ex] = {c: st._rule_name(c, yv[:, j], vm) for j, c in enumerate(names)}
        val_score, used, dropped = st.mean_over_exercises({ex: (val_by[ex]["auc"] if val_by[ex]["usable"] else None)
                                                           for ex in exercises})
        val_excl = {ex: val_by[ex]["select_fallback"] for ex in dropped}
    res = {"status": "ok", "kind": kind, "seed": int(seed), "exercises": exercises, "chosen": chosen,
           "val_auc_by_config": {ex: v for ex, v in by_cfg.items()} if by_cfg else None,
           "val_score": val_score, "val_by_exercise": val_by or None, "val_excluded": val_excl,
           "thresholds": thresholds, "threshold_rule": rule, "constant_columns": constant,
           "n_train": {ex: int(len(r)) for ex, r in tr_rows.items()}, "guard": guard_mode,
           "feature_dim": feature_dim(), "seconds": round(time.time() - t0, 1),
           "sample_weight": sample_weight is not None, "model": model}
    return res


def predict_probs(res: dict, split, exercises: list[str] | None = None) -> dict[str, np.ndarray]:
    """{운동: 확률 (그 운동 행 수, 칸)} — 행은 분할 순서대로(채점 불가 행 포함). select_train.score가 그대로 받는다."""
    if res.get("status") != "ok":
        raise ValueError(f"학습 결과가 ok가 아님: {res.get('status')}")
    out = {}
    for ex in exercises or res["exercises"]:
        rows = st._rows(split, ex)
        out[ex] = _predict_model(res["kind"], res["model"][ex], _features_for(split, rows, ex))
    return out


def save(res: dict, out_dir) -> None:
    """out_dir/fit.pkl(모델 포함 전체 결과, pickle — 내가 저장한 파일만 불러올 것)과 info.json(모델 제외 기록)을 쓴다."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    with open(out_dir / "fit.pkl", "wb") as f:
        pickle.dump(res, f, protocol=pickle.HIGHEST_PROTOCOL)
    info = {k: v for k, v in res.items() if k != "model"}
    (out_dir / "info.json").write_text(json.dumps(info, ensure_ascii=False, indent=2, default=str), encoding="utf8")


def load(out_dir) -> dict:
    with open(Path(out_dir) / "fit.pkl", "rb") as f:
        return pickle.load(f)
