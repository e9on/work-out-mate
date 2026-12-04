"""모델에 독립적인 학습·평가 루프(방식 A 작은 GRU, 방식 B MotionBERT 분류기 공용).

모델 약속: `model(x (B,T,17,3) float, exercise: str) -> (B, len(HEAD_LABELS[exercise]))` 로짓.
주의(1차 결과 재현): 1차 결과(ml/runs/{rules,small,mb_*})는 anyError 추가 전 커밋(a173727 이전) 기준이다.
지금 코드로 1차 명령(train.main, run_all)을 다시 돌리면 HEAD_LABELS에 anyError 칸이 있어 손실·조기 종료·
런지/플랭크 app_style 값이 달라진다. 1차 재현은 해당 커밋을 체크아웃해서 한다.

데이터 약속: data = {"train", "val", "test_ec3d", "test_own"}(version=2는 test_own2·test_mendeley·test_rehab 추가) 각 값은 dataset.build_arrays의 (X, Y, meta).

평가 오염 방지(가장 중요)
- 학습(`fit`)·`train_model`은 test 분할을 읽지 않는다. test는 `final_eval`에서만 읽는다.
- fit은 train·val 메타를 다시 검사해, 본인 녹화(source="own")나 EC3D 피험자 4가 섞여 있으면 ValueError.
- 조기 종료·체크포인트 선택은 val로만. cfg["select"]="loss"(기본, 1차)는 val 손실, "auc"(2차)는 val에서 양성·음성이
  모두 있는 칸의 AUC 평균. 임계값은 loss면 0.5 고정, auc면 학습 뒤 칸마다 val F1이 가장 높은 값(tune_thresholds,
  val 메타를 다시 검사해 test 샘플이면 ValueError). 결과의 thresholds를 evaluate·final_eval이 쓴다.
- cfg["use_feature_cache"]=True(probe 전용)면 고정 몸통 특징(feature_cache)을 한 번 계산해 두고 머리만 학습한다.

조기 종료(컨트롤러 R9): 한 번의 train_model 호출은 운동 하나(cfg["exercise"])의 머리를 학습한다.
그 운동의 val 샘플이 있으면(스쿼트: Zenodo val) val 손실로 조기 종료하고 가장 좋은 epoch의 가중치를 쓴다.
val 샘플이 없으면(런지·플랭크: EC3D뿐이고 피험자 1~3이 모두 train) cfg["fixed_epochs"][운동]만큼 학습하고
마지막 가중치를 쓴다.

실행(ml 폴더에서): python -m wom_ml.train --exercise squat --seeds 0 1 2
결과: runs/small/seed{N}/val_metrics.json(train_model), runs/small/seed{N}/metrics.json(final_eval, test 포함),
runs/small/seed{N}/model.pt, runs/small/summary.json. 모두 집계 지표만.
R15: train_model은 val만 평가·반환한다. test는 final_eval이 학습 뒤 한 번만 계산해 파일에만 쓴다.
터미널에는 val 지표만 출력한다(test 숫자를 보고 하이퍼파라미터를 고르는 사람 경로 오염 방지).
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import random
import time
from pathlib import Path

# cuBLAS 결정론(torch.use_deterministic_algorithms)에 필요. CUDA 초기화 전에 정해야 한다.
os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")

import numpy as np  # noqa: E402
import torch  # noqa: E402
from torch import nn  # noqa: E402

from wom_ml import metrics as mt  # noqa: E402
from wom_ml import paths  # noqa: E402
from wom_ml.sources import ANY as ANY_COL  # noqa: E402
from wom_ml.sources import HEAD_LABELS  # noqa: E402

THRESHOLD = 0.5
# 결과 JSON에서 1차 기록 호환용 고정 임계값(0.5)의 키. 판정에는 쓰지 않는다(판정은 thresholds). 예전 이름은 'threshold'.
LEGACY_THRESHOLD_KEY = "legacy_threshold_v1"


def legacy_threshold(res: dict):
    """결과 dict의 1차 호환 임계값. 새 키(legacy_threshold_v1)가 없으면 예전 키('threshold')를 읽는다."""
    return res.get(LEGACY_THRESHOLD_KEY, res.get("threshold"))
# 규칙 판정이 내는 칸(Task 5 기준선과 같은 칸으로 앱 방식 지표를 따로 낸다)
RULE_COLUMNS = {"squat": ["kneeIn", "shallow"]}

DEFAULT_CFG: dict = {
    "exercise": "squat",
    "device": "cuda" if torch.cuda.is_available() else "cpu",
    "batch_size": 64,
    "lr": 1e-3,
    "weight_decay": 1e-4,
    "max_epochs": 100,
    "patience": 15,
    "min_delta": 1e-4,
    # val이 없는 운동의 고정 epoch 수(R9). 모든 시드 공통 상수, test 분할은 보지 않고 정했다.
    # 근거: 스쿼트(같은 SmallGRU·학습률·pos_weight="auto")의 Zenodo val 조기 종료 최적 epoch가
    # 시드 0·1·2에서 4·9·5(수정 1회차 재학습에서 4·9·4)였다(task-6-report). 가장 큰 값 근처로 올려 10. 런지·플랭크 train 샘플 수
    # (950·780)가 스쿼트(1362)와 같은 자릿수라 그대로 쓴다. 방식 B는 자기 cfg에서 따로 정한다.
    "fixed_epochs": {"lunge": 10, "plank": 10},
    # None이면 보통 BCE. "auto"면 train 라벨의 칸별 음성/양성 비율(train만으로 계산)을 pos_weight로.
    # 기본 "auto": None과 비교해 세 시드 모두 val 손실(가중치 없는 BCE)이 낮고 val shallow F1도 높았다
    # (val만으로 고름, task-6-report). None이면 오류 칸 양성이 드물어 거의 아무것도 지적하지 않았다.
    "pos_weight": "auto",
    # 선택: callable(model) -> 옵티마이저 파라미터 그룹(방식 B에서 층별 학습률 등). 없으면 requires_grad 전부.
    "param_groups": None,
    # 2차(Task 3). 기본값은 1차와 같은 동작.
    "select": "loss",            # "loss" | "auc": epoch 고르는 기준(auc면 칸별 임계값도 val F1로 정함)
    "head": None,                # 기록·확인용. 값을 주면 model.head와 같아야 한다(모델 머리는 모델을 만들 때 정함)
    "use_feature_cache": False,  # True면 probe 모델의 고정 몸통 특징을 캐시해 머리만 학습
    "feature_cache_dir": None,   # None이면 ml/data/interim/feat_cache
}


# ---------------------------------------------------------------- 재현성
def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False
    torch.use_deterministic_algorithms(True, warn_only=True)


# ---------------------------------------------------------------- 데이터 고르기
def _select_rows(split, exercise: str):
    """select와 같고 고른 행 번호(분할 안의 위치)도 돌려준다."""
    k = len(HEAD_LABELS[exercise])
    if split is None:
        return np.zeros((0, 64, 17, 3), np.float32), np.zeros((0, k), np.int8), [], np.zeros(0, np.int64)
    X, Y, meta = split
    y = np.asarray(Y[exercise])
    rows = np.flatnonzero((y >= 0).any(axis=1))
    return np.asarray(X)[rows].astype(np.float32), y[rows], [meta[i] for i in rows], rows


def select(split, exercise: str):
    """(X, Y, meta) -> 그 운동 샘플만 (X, y (n,칸), meta). split이 None이면 빈 것."""
    return _select_rows(split, exercise)[:3]


V2_ASSIGNED_SOURCES = ("mendeley", "rehab")  # 사람 단위 무작위 배정이라 배정 파일 없이는 test 사람을 알 수 없는 소스


def _v2_test_people(split_json=None, meta: list[dict] | None = None) -> set[tuple[str, str]]:
    """split_v2 배정 파일의 test 사람 {(소스, 피험자)}.

    파일이 없을 때: meta에 Mendeley·REHAB24-6 샘플이 있으면 그 test 사람을 가려낼 수 없으므로 ValueError
    (조용히 통과시키지 않는다). 그런 샘플이 없으면 빈 집합(source 규칙만 적용).
    """
    path = Path(split_json) if split_json is not None else paths.SPLIT_V2_JSON
    if not path.is_file():
        found = sorted({str(m.get("source")) for m in (meta or []) if m.get("source") in V2_ASSIGNED_SOURCES})
        if found:
            raise ValueError(f"{', '.join(found)} 샘플이 있는데 배정 파일({path})이 없어 test 사람을 검사할 수 없음 "
                             "— split_v2를 먼저 만들 것")
        return set()
    doc = json.loads(path.read_text(encoding="utf8"))
    return {(src, str(n)) for src in ("mendeley", "rehab") for n in doc.get(src, {}).get("test", [])}


def assert_not_test(meta: list[dict], name: str, split_json=None) -> None:
    """학습·검증 데이터에 평가 전용 샘플 표식이 있으면 ValueError.

    1차 규칙: source가 own, EC3D 피험자 4, split이 test*. 2차에서 더한 규칙: source가 own2, 그리고
    배정 파일(ml/data/interim/split_v2.json)의 test 사람(Mendeley·REHAB)이면 예외. 파일이 없으면 source 규칙만이되,
    Mendeley·REHAB 샘플이 있으면 test 사람을 가려낼 수 없으므로 ValueError.
    """
    test_people = _v2_test_people(split_json, meta)
    for m in meta:
        if (m.get("source") in ("own", "own2") or (m.get("source") == "ec3d" and str(m.get("subject")) == "4")
                or str(m.get("split", "")).startswith("test")
                or (m.get("source"), str(m.get("subject"))) in test_people):
            raise ValueError(f"{name}에 평가 전용 샘플이 있음(source={m.get('source')}, subject={m.get('subject')})")


def balance_source_weights(split, exercise: str) -> np.ndarray:
    """분할 행마다 손실 가중치(2차, 설정 balance_sources). 그 운동 행 안에서 **소스별 가중치 합이 같도록** 한다.

    소스 s 행의 가중치 = n / (소스 수 × n_s) (n = 그 운동 행 수, n_s = 그 운동의 소스 s 행 수) → 그 운동 행 평균 1.
    그 운동이 아닌 행은 0(fit이 어차피 쓰지 않는다). 행 수는 샘플(증강·반전·EC3D 5방향 포함) 기준.
    근거: 스쿼트 train의 약 72%가 Mendeley라 손실이 한 소스(약한 영상 단위 라벨)에 끌려가지 않게.
    """
    X, Y, meta = split
    rows = np.flatnonzero((np.asarray(Y[exercise]) >= 0).any(axis=1))
    w = np.zeros(len(meta), dtype=np.float64)
    if len(rows) == 0:
        return w
    src = np.asarray([str(meta[i].get("source")) for i in rows])
    names, counts = np.unique(src, return_counts=True)
    per = {n: len(rows) / (len(names) * c) for n, c in zip(names, counts)}
    w[rows] = [per[s] for s in src]
    return w


def _masked_bce(logits, y, pos_weight=None, weight=None):
    """-1(모름) 칸을 가린 BCE 평균. weight(행별 가중치, (B,))를 주면 가중 평균(가린 칸 제외)."""
    mask = (y >= 0).float()
    if weight is not None:
        mask = mask * weight.to(mask.dtype).reshape(-1, 1)
    loss = nn.functional.binary_cross_entropy_with_logits(
        logits, y.clamp(min=0).float(), reduction="none", pos_weight=pos_weight)
    if weight is None:
        return (loss * mask).sum() / mask.sum().clamp(min=1)
    return (loss * mask).sum() / mask.sum().clamp(min=1e-12)


def _binarize(prob: np.ndarray, thresholds: dict, names: list[str]) -> np.ndarray:
    th = np.asarray([float(thresholds[c]) for c in names], dtype=np.float64)
    return (prob >= th).astype(np.int8)


@torch.no_grad()
def predict(model, X: np.ndarray, exercise: str, device, batch_size: int = 256, thresholds: dict | None = None):
    """확률 (n, 칸). thresholds({칸: 값})를 주면 칸별 임계값 이상을 1로 한 0/1(int8)."""
    model.eval()
    out = []
    for i in range(0, len(X), batch_size):
        xb = torch.as_tensor(X[i:i + batch_size], device=device)
        out.append(torch.sigmoid(model(xb, exercise)).float().cpu().numpy())
    prob = np.concatenate(out) if out else np.zeros((0, len(HEAD_LABELS[exercise])), np.float32)
    if thresholds is None:
        return prob
    return _binarize(prob, thresholds, HEAD_LABELS[exercise])


# ---------------------------------------------------------------- AUC·임계값(val만)
def mean_auc(y: np.ndarray, prob: np.ndarray) -> float | None:
    """양성·음성이 모두 있는 칸(-1 제외)의 ROC AUC 평균. 그런 칸이 없으면 None. 동점은 sklearn 방식(반씩 셈)."""
    from sklearn.metrics import roc_auc_score

    y, prob = np.asarray(y), np.asarray(prob)
    vals = []
    for j in range(y.shape[1]):
        ok = y[:, j] >= 0
        t = y[ok, j]
        if (t == 1).any() and (t == 0).any():
            vals.append(float(roc_auc_score(t, prob[ok, j])))
    return float(np.mean(vals)) if vals else None


def balanced_youden(y, p, sources, th: float) -> float | None:
    """소스 균형 Youden J(설계 7.4절): 양성·음성이 모두 있는 소스마다 TPR−FPR를 구해 평균. 그런 소스가 없으면 None."""
    y, p, g = np.asarray(y).reshape(-1), np.asarray(p, dtype=np.float64).reshape(-1), np.asarray(sources)
    vals = []
    for s_ in sorted(set(g.tolist())):
        m = (g == s_) & (y >= 0)
        t, q = y[m] == 1, p[m] >= th
        if t.any() and (~t).any():
            vals.append(float((t & q).sum() / t.sum() - (~t & q).sum() / (~t).sum()))
    return float(np.mean(vals)) if vals else None


def _best_threshold(p: np.ndarray, score) -> float:
    """후보(_threshold_candidates) 중 score(th)가 가장 큰 값. 동점이면 0.5에 가까운 값, 그래도 같으면 작은 값."""
    best_key, best_th = None, THRESHOLD
    for th in _threshold_candidates(p):
        sc = score(th)
        if sc is None:
            continue
        key = (sc, -abs(th - 0.5), -th)
        if best_key is None or key > best_key:
            best_key, best_th = key, float(th)
    return best_th


def tune_thresholds(y: np.ndarray, prob: np.ndarray, names: list[str], meta: list[dict],
                    any_rule: str = "youden", guard=None) -> dict[str, float]:
    """칸마다 임계값(예측 = 확률 >= 임계값). val에서만 부른다.

    - 종류 칸: val F1 최대(설계 3절 #3).
    - anyError 칸(설계 7.4절, 사전 등록): any_rule="youden"(기본)이면 val의 **소스 균형 Youden J**
      (balanced_youden: 소스마다 TPR−FPR 평균) 최대. '전부 양성'의 J는 0이라 붕괴점을 고르지 않는다.
      양성·음성이 모두 있는 소스가 하나도 없으면 F1로 대신한다. any_rule="f1"이면 1차·Task 3과 같은 F1(보조 지표용).
    후보는 정렬한 고유 확률의 인접 중점, 그리고 최저값 아래(전부 양성)·최고값 위(전부 음성) 값.
    고유값 그대로를 쓰면 경계 샘플 확률에 딱 붙어 1e-6 수준 계산 차이(캐시 머리 vs 전체 모델)로 그 샘플이
    뒤집힐 수 있어서 중점을 쓴다. 동점이면 0.5에 가까운 값(그래도 같으면 작은 값).
    그 칸에 양성이나 음성이 없으면 0.5. meta에 평가 전용 샘플이 있으면 ValueError(test로 고르지 않게).
    guard: 평가 전용 샘플 검사 함수 guard(meta, 이름). 없으면 v2 규칙(assert_not_test). 모델 선정 분할은 사람 배정이
    v2와 달라 select_train.assert_not_eval_ms를 넘긴다(v2 동작은 그대로).
    """
    if any_rule not in ("youden", "f1"):
        raise ValueError(f"any_rule은 youden/f1: {any_rule}")
    (assert_not_test if guard is None else guard)(meta, "임계값 데이터")
    y, prob = np.asarray(y), np.asarray(prob, dtype=np.float64)
    src = np.asarray([str(m.get("source")) for m in meta])
    out: dict[str, float] = {}
    for j, c in enumerate(names):
        ok = y[:, j] >= 0
        t, p = y[ok, j] == 1, prob[ok, j]
        if not t.any() or t.all():
            out[c] = THRESHOLD
            continue

        def f1(th, t=t, p=p):
            pr = p >= th
            tp, fp, fn = int((t & pr).sum()), int((~t & pr).sum()), int((t & ~pr).sum())
            return 2 * tp / (2 * tp + fp + fn)

        if c == ANY_COL and any_rule == "youden" and balanced_youden(t.astype(int), p, src[ok], 0.5) is not None:
            out[c] = _best_threshold(p, lambda th, t=t, p=p, g=src[ok]: balanced_youden(t.astype(int), p, g, th))
        else:
            out[c] = _best_threshold(p, f1)
    return out


def _threshold_candidates(p: np.ndarray) -> np.ndarray:
    """고유값 u의 인접 중점 + 최저값 아래(u0/2) + 최고값 위((u_max+1)/2, u_max가 1이면 1보다 조금 큰 값)."""
    u = np.unique(p)
    lo = u[0] / 2.0
    hi = (u[-1] + 1.0) / 2.0 if u[-1] < 1.0 else float(np.nextafter(1.0, 2.0))
    if hi <= u[-1]:  # u_max가 1 바로 아래라 중점이 같아지는 경우
        hi = float(np.nextafter(u[-1], np.inf))
    if lo >= u[0]:  # u0 = 0
        lo = float(np.nextafter(u[0], -np.inf))
    return np.concatenate([[lo], (u[:-1] + u[1:]) / 2.0, [hi]])


class _HeadOnly(nn.Module):
    """특징 캐시 학습용: 입력이 몸통 특징 (B,17,512)이고 모델의 머리만 계산한다."""

    def __init__(self, model):
        super().__init__()
        self.m = model

    def forward(self, f, exercise):
        return self.m.head_logits(f, exercise)


@torch.no_grad()
def _loss_on(model, X, y, exercise, device, batch_size=256) -> float:
    model.eval()
    tot, cnt = 0.0, 0.0
    for i in range(0, len(X), batch_size):
        xb = torch.as_tensor(X[i:i + batch_size], device=device)
        yb = torch.as_tensor(y[i:i + batch_size], device=device)
        m = float((yb >= 0).sum())
        tot += _masked_bce(model(xb, exercise), yb).item() * m
        cnt += m
    return tot / max(cnt, 1.0)


# ---------------------------------------------------------------- 학습
def fit(model, train, val, cfg: dict, seed: int, out_dir: Path, sample_weight=None) -> dict:
    """train으로 학습, val로 epoch 선택·조기 종료(val이 없으면 고정 epoch). test 분할은 받지 않는다.

    cfg["select"]: "loss"(val 손실) | "auc"(val AUC 평균; 고른 뒤 칸별 임계값을 val F1로 정함).
    sample_weight: 선택. train 분할 행마다 가중치 (len(train X),). 손실 가중에만 쓴다(기본 없음 = 모두 1).
        BN 머리(joint_mlp)에서는 가중치 0 행도 배치 통계(BatchNorm 평균·분산)에는 들어간다.
    끝나면 model에 고른 가중치를 올리고 out_dir/model.pt로 저장. 학습 정보 dict 반환(thresholds 포함).
    """
    cfg = {**DEFAULT_CFG, **cfg}
    ex, device = cfg["exercise"], torch.device(cfg["device"])
    names = HEAD_LABELS[ex]
    sel = cfg["select"]
    if sel not in ("loss", "auc"):
        raise ValueError(f"select는 loss/auc 중 하나: {sel}")
    if cfg["head"] is not None and getattr(model, "head", cfg["head"]) != cfg["head"]:
        raise ValueError(f"cfg head({cfg['head']})와 모델 머리({model.head})가 다름")
    # 그 운동 행만이 아니라 분할의 모든 메타를 검사(리뷰 Minor)
    assert_not_test(train[2], "train")
    if val is not None:
        assert_not_test(val[2], "val")
    Xtr, ytr, mtr, rows = _select_rows(train, ex)
    Xva, yva, mva = select(val, ex)
    if len(Xtr) == 0:
        raise ValueError(f"train에 {ex} 샘플이 없음")
    w_t = None
    if sample_weight is not None:
        sw = np.asarray(sample_weight, dtype=np.float32).reshape(-1)
        if len(sw) != len(train[0]):
            raise ValueError(f"sample_weight 길이 {len(sw)} != train 행 수 {len(train[0])}")
        if (sw < 0).any() or not np.isfinite(sw).all():
            raise ValueError("sample_weight는 0 이상 유한값")
        w_t = torch.as_tensor(sw[rows], device=device)
    has_val = len(Xva) > 0
    epochs = cfg["max_epochs"] if has_val else int(cfg["fixed_epochs"][ex])

    model.to(device)
    net = model
    cache_seconds = None
    if cfg["use_feature_cache"]:
        from wom_ml import feature_cache as fc

        if getattr(model, "freeze", None) != "probe" or not hasattr(model, "head_logits"):
            raise ValueError("use_feature_cache는 몸통이 고정된 probe MotionBertClassifier만")
        tc = time.time()
        Xtr = fc.cached_features(model, Xtr, fc.feature_key(model, Xtr), device=device,
                                 cache_dir=cfg["feature_cache_dir"])
        if has_val:
            Xva = fc.cached_features(model, Xva, fc.feature_key(model, Xva), device=device,
                                     cache_dir=cfg["feature_cache_dir"])
        cache_seconds = round(time.time() - tc, 1)
        net = _HeadOnly(model)  # 이후 학습·val 계산은 캐시 특징 위에서 머리만
    has_bn = any(isinstance(m, nn.modules.batchnorm._BatchNorm) for m in model.modules())
    Xtr_t, ytr_t = torch.as_tensor(Xtr, device=device), torch.as_tensor(ytr, device=device)
    pos_weight = None
    if cfg["pos_weight"] == "auto":
        pos = (ytr == 1).sum(0).astype(np.float64)
        neg = (ytr == 0).sum(0).astype(np.float64)
        pos_weight = torch.as_tensor(neg / np.maximum(pos, 1), dtype=torch.float32, device=device)
    groups = cfg["param_groups"](model) if callable(cfg["param_groups"]) else \
        [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(groups, lr=cfg["lr"], weight_decay=cfg["weight_decay"])
    gen = torch.Generator().manual_seed(seed)

    t0 = time.time()
    # select_used: auc를 골랐어도 val에 양성·음성이 모두 있는 칸이 하나도 없으면 손실로 대신 고른다(기록에 남김)
    select_used = sel
    if sel == "auc" and has_val and mean_auc(yva, np.full(yva.shape, 0.5)) is None:
        select_used = "loss"
    # auc를 골랐는데 그대로 쓰지 못한 경우를 명시: val이 없으면 고정 epoch·임계값 0.5, AUC 칸이 없으면 손실 기준
    select_fallback = None
    if sel == "auc" and not has_val:
        select_fallback = "no_val"
    elif sel == "auc" and select_used == "loss":
        select_fallback = "no_auc_columns"
    # score는 클수록 좋게: loss면 -val손실, auc면 val AUC 평균. min_delta 넘게 좋아질 때만 갱신(동점이면 앞 epoch).
    history, best, best_epoch, best_state, bad = [], -float("inf"), 0, None, 0
    best_loss, best_auc = None, None
    stopped_by = "max_epochs" if has_val else "fixed_epochs"
    epoch = 0
    for epoch in range(1, epochs + 1):
        net.train()
        perm = torch.randperm(len(Xtr), generator=gen).to(device)
        tl, nb = 0.0, 0
        for i in range(0, len(perm), cfg["batch_size"]):
            idx = perm[i:i + cfg["batch_size"]]
            if has_bn and len(idx) < 2:  # BatchNorm은 학습 중 크기 1 배치를 받지 못한다
                continue
            opt.zero_grad(set_to_none=True)
            loss = _masked_bce(net(Xtr_t[idx], ex), ytr_t[idx], pos_weight,
                               None if w_t is None else w_t[idx])
            loss.backward()
            opt.step()
            tl, nb = tl + loss.item(), nb + 1
        if nb == 0:
            raise ValueError(f"학습한 배치가 없음(BatchNorm 머리는 크기 1 배치를 건너뜀; train {len(Xtr)}개, "
                             f"batch_size {cfg['batch_size']})")
        rec = {"epoch": epoch, "train_loss": tl / nb}
        if has_val:
            vl = _loss_on(net, Xva, yva, ex, device)
            rec["val_loss"] = vl
            if sel == "auc":
                rec["val_auc"] = mean_auc(yva, predict(net, Xva, ex, device))
            score = -vl if select_used == "loss" else rec["val_auc"]
            if score is not None and np.isfinite(score) and score > best + cfg["min_delta"]:
                best, best_epoch, bad = score, epoch, 0
                best_loss, best_auc = vl, rec.get("val_auc")
                best_state = copy.deepcopy({k: v.detach().cpu() for k, v in model.state_dict().items()})
            else:
                bad += 1
        history.append(rec)
        if has_val and bad >= cfg["patience"]:
            stopped_by = "early_stop"
            break
    if has_val:
        if best_state is None:
            what = "검증 손실" if select_used == "loss" else "검증 AUC"
            raise RuntimeError(
                f"{what}이 한 번도 좋아지지 않아(값이 NaN이거나 계속 무한대) 저장할 최적 상태가 없습니다. "
                "학습률·데이터·검증 계산을 확인하세요.")
        model.load_state_dict(best_state)
    else:
        best_epoch = epoch
    # 임계값: auc 선택이면 고른 가중치로 val 확률을 내 칸별 F1 최대값(val만). 그 밖은 0.5 고정(1차와 같음).
    thresholds = {c: THRESHOLD for c in names}
    thresholds_f1 = dict(thresholds)
    if sel == "auc" and has_val:
        pva = predict(net, Xva, ex, device)
        thresholds = tune_thresholds(yva, pva, names, mva)
        thresholds_f1 = tune_thresholds(yva, pva, names, mva, any_rule="f1")  # 7.4절 보조 지표
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    torch.save(model.state_dict(), out_dir / "model.pt")
    return {"epochs_run": epoch, "best_epoch": best_epoch, "stopped_by": stopped_by,
            "val_loss": best_loss if has_val else None, "n_train": int(len(Xtr)), "n_val": int(len(Xva)),
            "seconds": round(time.time() - t0, 1), "history": history,
            "select": sel, "select_used": select_used if has_val else None, "select_fallback": select_fallback,
            "val_auc": best_auc if has_val else None, "thresholds": thresholds, "thresholds_f1": thresholds_f1,
            "threshold_rule": {c: ("youden_source_balanced" if c == ANY_COL and sel == "auc" and has_val else
                                   ("f1" if sel == "auc" and has_val else "fixed_0.5")) for c in names},
            "feature_cache": bool(cfg["use_feature_cache"]), "feature_cache_seconds": cache_seconds,
            "head": getattr(model, "head", None), "sample_weight": sample_weight is not None}


# ---------------------------------------------------------------- 평가(학습이 끝난 뒤에만)
def _scores(y, pred, names, ex) -> dict:
    out = {"n": int(len(y)), "per_error": mt.per_error(y, pred, names), "app_style": mt.app_style(y, pred, names)}
    if ex in RULE_COLUMNS:
        cols = [names.index(c) for c in RULE_COLUMNS[ex]]
        out["app_style_rule_columns"] = mt.app_style(y[:, cols], pred[:, cols], RULE_COLUMNS[ex])
    return out


def score_split(y: np.ndarray, prob: np.ndarray, meta: list[dict], ex: str, thresholds: dict) -> dict:
    """확률·정답 → 한 분할의 집계 지표(모델 공용: 신경망 evaluate, raw_lr). 손실은 넣지 않는다.

    per_error·app_style(알려진 칸 기준)·app_style_rule_columns(스쿼트) + 2차 지표:
    auc(칸별, 양성·음성이 모두 있는 칸만 값), any_error(anyError 칸 AUC·F1·잡은 오류·오지적),
    any_error_by_source(소스별 분해), any_error_by_view(Mendeley view·REHAB orientation이 있으면 '소스/시점'별). yaw가 있으면(EC3D) by_yaw도.
    """
    names = HEAD_LABELS[ex]
    pred = _binarize(prob, thresholds, names)
    res = _scores(y, pred, names, ex)
    res["auc"] = {c: mt.auc(y[:, j], prob[:, j]) for j, c in enumerate(names)}
    if ANY_COL in names:
        j = names.index(ANY_COL)
        res["any_error"] = mt.any_error(y[:, j], prob[:, j], pred[:, j])
        res["any_error_by_source"] = mt.any_error_by(y[:, j], prob[:, j], pred[:, j],
                                                     [m.get("source") for m in meta])
        views = [m.get("view") or m.get("orientation") for m in meta]  # Mendeley view, REHAB orientation
        if any(v is not None for v in views):
            res["any_error_by_view"] = mt.any_error_by(y[:, j], prob[:, j], pred[:, j],
                                                       [f"{m.get('source')}/{v}" for m, v in zip(meta, views)])
    yaws = [m.get("yaw") for m in meta]
    if any(v is not None for v in yaws):
        res["by_yaw"] = {}
        for v in sorted({v for v in yaws if v is not None}):
            idx = [i for i, w in enumerate(yaws) if w == v]
            res["by_yaw"][str(v)] = _scores(y[idx], pred[idx], names, ex)
    return res


def evaluate(model, split, cfg: dict, thresholds: dict | None = None) -> dict | None:
    """한 분할의 집계 지표(score_split + 손실). 그 운동 샘플이 없으면 None.

    thresholds({칸: 값}, train_model 결과의 thresholds)를 쓴다. 없으면 모든 칸 0.5.
    """
    cfg = {**DEFAULT_CFG, **cfg}
    ex, names = cfg["exercise"], HEAD_LABELS[cfg["exercise"]]
    X, y, meta = select(split, ex)
    if len(X) == 0:
        return None
    device = torch.device(cfg["device"])
    th = thresholds if thresholds is not None else {c: THRESHOLD for c in names}
    prob = predict(model, X, ex, device)
    res = score_split(y, prob, meta, ex, th)
    res["loss"] = _loss_on(model, X, y, ex, device)
    return res


def train_model(model, data: dict, cfg: dict, seed: int, out_dir: Path, sample_weight=None) -> dict:
    """학습(fit: train·val만) → val만 평가 → out_dir/val_metrics.json. test 분할은 읽지 않는다(R15).

    반환: {exercise, seed, legacy_threshold_v1, thresholds, train_info, val}. 하이퍼파라미터 선택 실행은 이것만 쓴다.
    legacy_threshold_v1은 1차 기록 호환용(0.5, 판정에 쓰지 않음), 실제로 쓰는 값은 thresholds({칸: 값}).
    예전 결과 파일에는 같은 값이 'threshold'로 들어 있다(legacy_threshold로 둘 다 읽는다).
    test 지표는 학습이 다 끝난 뒤 final_eval로 한 번만, 파일에만 남긴다.
    모델 초기값을 시드로 정하려면 모델을 만들기 전에 set_seed(seed)를 부른다(여기선 학습 순서만 고정).
    """
    cfg = {**DEFAULT_CFG, **cfg}
    set_seed(seed)
    info = fit(model, data["train"], data.get("val"), cfg, seed, out_dir, sample_weight=sample_weight)
    res = {"exercise": cfg["exercise"], "seed": seed, LEGACY_THRESHOLD_KEY: THRESHOLD, "thresholds": info["thresholds"],
           "train_info": info, "val": evaluate(model, data.get("val"), cfg, info["thresholds"])}
    Path(out_dir).mkdir(parents=True, exist_ok=True)
    (Path(out_dir) / "val_metrics.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf8")
    return res


def final_eval(model, data: dict, cfg: dict, train_result: dict, out_dir: Path, name: str = "metrics.json") -> Path:
    """최종 평가(학습·선택이 모두 끝난 뒤 한 번만): test_ec3d·test_own 지표를 out_dir/metrics.json에 쓴다.

    test 지표는 반환하지 않고 파일 경로만 돌려준다(터미널에 test 숫자를 찍지 않게 — R15).
    metrics.json = train_result(val 포함) + test_ec3d + test_own + data에 있는 그 밖의 test_*(version=2).
    임계값은 train_result["thresholds"](val에서 정한 값). 없으면(1차 결과) 0.5.
    """
    cfg = {**DEFAULT_CFG, **cfg}
    th = train_result.get("thresholds")
    tests = ["test_ec3d", "test_own"] + sorted(k for k in data if k.startswith("test_")
                                               and k not in ("test_ec3d", "test_own"))
    res = {**train_result, **{k: evaluate(model, data.get(k), cfg, th) for k in tests}}
    out = Path(out_dir) / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf8")
    return out


# ---------------------------------------------------------------- 실제 데이터 실행
def build_data(data_seed: int = 0, version: int = 2) -> dict:
    """실제 데이터 → {분할: (X, Y, meta)}. 증강 시드는 data_seed로 고정(모델 시드와 별개).

    주의: version=1도 HEAD_LABELS의 anyError 칸이 들어간다. 1차 결과(ml/runs/{rules,small,mb_*})는 anyError 추가 전
    커밋(a173727 이전) 기준이라 지금 코드로 다시 돌리면 값이 달라진다. 1차 재현은 그 커밋을 체크아웃해서 한다.

    version=1: 1차 실험(EC3D·Zenodo·본인, ds.split, 분할 4개). version=2: 새 소스(Mendeley·REHAB24-6·본인2)까지
    포함한 ds.split_v2(분할 7개, 사람 배정은 ml/data/interim/split_v2.json에 기록). Mendeley·REHAB의 종류 칸은 -1(모름).
    """
    from wom_ml import dataset as ds

    reps = (ds.load_ec3d(paths.DATA_RAW / "ec3d") + ds.load_zenodo(paths.DATA_RAW / "zenodo")
            + ds.load_own(paths.PRIVATE_OWN))
    if version == 1:
        sp, names = ds.split(reps), ds.SPLITS
    elif version == 2:
        reps += (ds.load_own2(paths.PRIVATE_DEPTH3D) + ds.load_mendeley(paths.MENDELEY_POSE, paths.MENDELEY_RAW)
                 + ds.load_rehab(paths.REHAB_RAW))
        sp, names = ds.split_v2(reps), ds.SPLITS_V2
    else:
        raise ValueError(f"version은 1 또는 2: {version}")
    out = {}
    for k in names:
        X, Y, meta = ds.build_arrays(sp[k], train=(k == "train"), seed=data_seed)
        out[k] = (X.astype(np.float32), Y, meta)
    return out


def _fmt(x) -> str:
    return "n/a" if x is None else f"{x:.3f}"


def _mean_std(vals):
    """시드별 값 → 평균·표준편차. None(판단 불가)은 평균에서 빼고 values에는 None으로 남긴다. 전부 None이면 평균·표준편차도 None."""
    ok = np.asarray([v for v in vals if v is not None], dtype=np.float64)
    return {"mean": float(ok.mean()) if len(ok) else None, "std": float(ok.std(ddof=0)) if len(ok) else None,
            "values": [None if v is None else float(v) for v in vals]}


def summarize(results: list[dict]) -> dict:
    """시드별 결과 → 주요 지표 평균·표준편차."""
    ex = results[0]["exercise"]
    names = HEAD_LABELS[ex]
    s: dict = {"exercise": ex, "seeds": [r["seed"] for r in results],
               "best_epoch": [r["train_info"]["best_epoch"] for r in results]}
    for split in ("val", "test_ec3d", "test_own"):
        if results[0].get(split) is None:
            continue
        d = {f"{c}_f1": _mean_std([r[split]["per_error"][c]["f1"] for r in results]) for c in names}
        key = "app_style_rule_columns" if ex in RULE_COLUMNS else "app_style"
        for m in ("errors_caught_rate", "clean_flagged_rate"):
            d[f"{key}.{m}"] = _mean_std([r[split][key][m] for r in results])
        s[split] = d
    return s


def main(argv=None):
    ap = argparse.ArgumentParser(description="방식 A 작은 GRU 학습·평가")
    ap.add_argument("--exercise", default="squat", choices=list(HEAD_LABELS))
    ap.add_argument("--seeds", type=int, nargs="+", default=[0, 1, 2])
    ap.add_argument("--hidden", type=int, default=128)
    ap.add_argument("--out", type=Path, default=paths.RUNS / "small")
    a = ap.parse_args(argv)

    from wom_ml.models.small import SmallGRU

    data = build_data(version=1)  # CLI는 1차 실험 경로(분할 4개)
    heads = {ex: len(c) for ex, c in HEAD_LABELS.items()}
    cfg = {**DEFAULT_CFG, "exercise": a.exercise}
    finals = []
    for seed in a.seeds:
        set_seed(seed)
        model = SmallGRU(heads, hidden=a.hidden)
        r = train_model(model, data, cfg, seed, a.out / f"seed{seed}")
        path = final_eval(model, data, cfg, r, a.out / f"seed{seed}")
        finals.append(json.loads(path.read_text(encoding="utf8")))
        i, v = r["train_info"], r["val"]
        line = f"seed {seed}: epochs {i['epochs_run']} best {i['best_epoch']} ({i['stopped_by']}, {i['seconds']}s)"
        if v is not None:
            f1 = " ".join(f"{c}={_fmt(m['f1'])}" for c, m in v["per_error"].items())
            line += f" | val loss {v['loss']:.4f} F1 {f1}"
        print(line)  # 터미널에는 val만. test 지표는 metrics.json·summary.json 파일에만(R15).
    s = summarize(finals)
    (a.out / "summary.json").write_text(json.dumps(s, ensure_ascii=False, indent=2), encoding="utf8")
    print(f"val 요약: {json.dumps(s.get('val'), ensure_ascii=False)}")
    print(f"test 지표는 파일에만 저장: {a.out}/seed*/metrics.json, {a.out}/summary.json")

if __name__ == "__main__":
    main()
