"""비교 대상: 원본 좌표 + 로지스틱 회귀(2차 설계 3절 #6, D2 "사전학습이 원본 좌표보다 나은가").

입력 (N,T,17,3) 정규화 좌표를 T×17×3 = 3264차원으로 펴고, train으로 맞춘 표준화(StandardScaler) 뒤
sklearn LogisticRegression(class_weight="balanced")을 **운동·칸마다 따로** 학습한다.

선택(val만, test는 보지 않는다)
- C는 C_grid(기본 0.01/0.1/1) 중 val AUC 평균(양성·음성이 모두 있는 칸, train.mean_auc)이 가장 높은 값.
  운동마다 하나(그 운동의 모든 칸이 같은 C). 동점이면 작은 C(규제가 센 쪽).
- 임계값은 고른 C의 val 확률로 train.tune_thresholds(신경망과 같은 규칙: 종류 칸 val F1 최대, anyError는 소스 균형
  Youden J, 설계 7.4절). F1 규칙 값은 thresholds_f1(보조). 모델(표준화·계수)은 out_dir/model.npz.
- val이 없거나 AUC를 낼 칸이 없으면 C_grid 가운데 값·임계값 0.5(select_fallback에 기록).
- train에서 한 클래스뿐인 칸은 학습하지 않고 그 클래스의 상수 확률(constant_columns에 기록).
sample_weight(설정 balance_sources)는 fit의 sample_weight로 넘긴다(class_weight와 곱해진다).

결과 모양은 train.train_model / final_eval과 같다(val_metrics.json, metrics.json). 결정적이라 시드 하나만 돈다.
"""
from __future__ import annotations

import json
import time
import warnings
from pathlib import Path

import numpy as np

from wom_ml import train as tr
from wom_ml.sources import HEAD_LABELS

C_GRID = (0.01, 0.1, 1.0)
MAX_ITER = 2000


def flatten(X: np.ndarray) -> np.ndarray:
    return np.asarray(X, dtype=np.float64).reshape(len(X), -1)


def _fit_columns(Xs, y, sw, C, max_iter):
    """칸마다 LogisticRegression → (coef (k,D), intercept (k,), const (k,) — 상수 칸이면 그 확률, 학습한 칸은 NaN), n_iter."""
    from sklearn.exceptions import ConvergenceWarning
    from sklearn.linear_model import LogisticRegression

    k, D = y.shape[1], Xs.shape[1]
    coef, icpt, const = np.zeros((k, D)), np.zeros(k), np.full(k, np.nan)
    n_iter = []
    for j in range(k):
        ok = y[:, j] >= 0
        t = y[ok, j]
        if len(t) == 0 or t.min() == t.max():
            const[j] = float(t[0]) if len(t) else 0.5
            continue
        m = LogisticRegression(C=C, class_weight="balanced", max_iter=max_iter)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", ConvergenceWarning)
            m.fit(Xs[ok], t, sample_weight=None if sw is None else sw[ok])
        coef[j], icpt[j] = m.coef_[0], m.intercept_[0]
        n_iter.append(int(np.max(m.n_iter_)))
    return {"coef": coef, "intercept": icpt, "const": const}, n_iter


def predict_proba(model: dict, X: np.ndarray) -> np.ndarray:
    """model = {mean, scale, coef, intercept, const}(모두 배열). 확률 = sigmoid(표준화 X · coef + intercept), 상수 칸은 const."""
    Xs = (flatten(X) - model["mean"]) / model["scale"]
    z = Xs @ model["coef"].T + model["intercept"]
    prob = 1.0 / (1.0 + np.exp(-np.clip(z, -500, 500)))
    const = model["const"]
    return np.where(np.isnan(const)[None, :], prob, np.nan_to_num(const)[None, :])


def save_model(model: dict, path: Path) -> None:
    """사후 재임계값(scripts/retune_v2.py)용: 표준화 평균·배율과 칸별 계수를 npz로(설계 7.4절 적용)."""
    np.savez(path, **{k: np.asarray(v) for k, v in model.items()})


def load_model(path: Path) -> dict:
    with np.load(path) as z:
        return {k: z[k] for k in ("mean", "scale", "coef", "intercept", "const")}


def _bce(y: np.ndarray, prob: np.ndarray) -> float:
    """-1 칸을 가린 BCE 평균(신경망 evaluate의 loss와 같은 정의, 확률에서 계산)."""
    p = np.clip(prob, 1e-7, 1 - 1e-7)
    ok = y >= 0
    t = np.clip(y, 0, 1)
    v = -(t * np.log(p) + (1 - t) * np.log(1 - p))
    return float(v[ok].mean()) if ok.any() else 0.0


def evaluate(model: dict, split, ex: str, thresholds: dict) -> dict | None:
    X, y, meta = tr.select(split, ex)
    if len(X) == 0:
        return None
    prob = predict_proba(model, X)
    res = tr.score_split(y, prob, meta, ex, thresholds)
    res["loss"] = _bce(y, prob)
    return res


def train_model(data: dict, cfg: dict, seed: int, out_dir: Path, sample_weight=None) -> dict:
    """train으로 맞추고 val로 C·임계값을 고른다. data에는 train·val만. 반환·저장은 train.train_model과 같은 모양."""
    from sklearn.preprocessing import StandardScaler

    ex = cfg["exercise"]
    names = HEAD_LABELS[ex]
    grid = [float(c) for c in cfg.get("C_grid", C_GRID)]
    max_iter = int(cfg.get("max_iter", MAX_ITER))
    train, val = data["train"], data.get("val")
    tr.assert_not_test(train[2], "train")
    if val is not None:
        tr.assert_not_test(val[2], "val")
    Xtr, ytr, _, rows = tr._select_rows(train, ex)
    Xva, yva, mva = tr.select(val, ex)
    if len(Xtr) == 0:
        raise ValueError(f"train에 {ex} 샘플이 없음")
    sw = None
    if sample_weight is not None:
        sw_all = np.asarray(sample_weight, dtype=np.float64).reshape(-1)
        if len(sw_all) != len(train[0]):
            raise ValueError(f"sample_weight 길이 {len(sw_all)} != train 행 수 {len(train[0])}")
        sw = sw_all[rows]
    t0 = time.time()
    scaler = StandardScaler().fit(flatten(Xtr))
    norm = {"mean": scaler.mean_, "scale": scaler.scale_}
    Xs = scaler.transform(flatten(Xtr))
    has_val = len(Xva) > 0
    by_c, fits = {}, {}
    for C in grid:
        cols, n_iter = _fit_columns(Xs, ytr, sw, C, max_iter)
        fits[C] = ({**norm, **cols}, n_iter)
        if has_val:
            by_c[C] = tr.mean_auc(yva, predict_proba(fits[C][0], Xva))
    usable = {C: v for C, v in by_c.items() if v is not None}
    fallback = None
    if usable:
        C = max(usable, key=lambda c: (usable[c], -c))
    else:
        C = grid[len(grid) // 2]
        fallback = "no_val" if not has_val else "no_auc_columns"
    model, n_iter = fits[C]
    thresholds = {c: tr.THRESHOLD for c in names}
    thresholds_f1 = dict(thresholds)
    if usable:
        pva = predict_proba(model, Xva)
        thresholds = tr.tune_thresholds(yva, pva, names, mva)  # anyError는 소스 균형 Youden(7.4절)
        thresholds_f1 = tr.tune_thresholds(yva, pva, names, mva, any_rule="f1")
    info = {"C": C, "val_auc_by_C": {str(c): by_c.get(c) for c in grid}, "val_auc": usable.get(C),
            "select": "auc", "select_used": "auc" if usable else None, "select_fallback": fallback,
            "constant_columns": [c for c, v in zip(names, model["const"]) if not np.isnan(v)],
            "thresholds_f1": thresholds_f1,
            "threshold_rule": {c: ("youden_source_balanced" if c == "anyError" else "f1") if usable else "fixed_0.5"
                               for c in names},
            "max_n_iter": max(n_iter) if n_iter else 0, "max_iter": max_iter,
            "n_train": int(len(Xtr)), "n_val": int(len(Xva)), "seconds": round(time.time() - t0, 1),
            "best_epoch": None, "epochs_run": None, "stopped_by": "lbfgs", "thresholds": thresholds,
            "sample_weight": sample_weight is not None, "history": []}
    res = {"exercise": ex, "seed": seed, tr.LEGACY_THRESHOLD_KEY: tr.THRESHOLD, "thresholds": thresholds, "train_info": info,
           "val": evaluate(model, val, ex, thresholds) if has_val else None, "_model": model}
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    save_model(model, out_dir / "model.npz")
    (out_dir / "val_metrics.json").write_text(
        json.dumps({k: v for k, v in res.items() if k != "_model"}, ensure_ascii=False, indent=2), encoding="utf8")
    return res


def final_eval(data: dict, train_result: dict, out_dir: Path, name: str = "metrics.json") -> Path:
    """학습·선택이 끝난 뒤 test_* 지표를 out_dir/metrics.json에만 쓴다(반환은 경로뿐, R15)."""
    model, ex, th = train_result["_model"], train_result["exercise"], train_result["thresholds"]
    base = {k: v for k, v in train_result.items() if k != "_model"}
    tests = sorted(k for k in data if k.startswith("test_"))
    res = {**base, **{k: evaluate(model, data[k], ex, th) for k in tests}}
    out = Path(out_dir) / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf8")
    return out
