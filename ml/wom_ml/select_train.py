"""모델 선정 비교의 공통 학습·평가(설계 6.2·6.6절). 모든 후보 모델이 이 함수로 학습·채점된다.

데이터 약속: data_ms.build_data_ms의 {분할: (X, Y, meta)}. Y = {운동: (N, 칸 수) int8, 그 운동 아닌 행은 -1},
칸은 sources.ALL_HEAD_LABELS(마지막 칸 anyError). meta에 scorable, source, subject, (있으면) view·orientation·yaw,
플랭크 조각은 seq_id·win. X는 행 번호로 꺼낼 수 있는 배열이면 된다(관절 배열·영상 클립·특징 모두).
모델 약속: model(x, exercise) -> (B, 칸 수) 로짓.

공개 함수
- fit_multi: 여러 운동을 한 모델로 학습. 운동마다 미니배치를 번갈아 넣는다(라운드마다 운동 순서를 시드로 섞고,
  각 운동은 매 에폭 자기 행을 모두 한 번씩 쓴다). 손실은 v2의 가림 BCE(train._masked_bce, 운동별 pos_weight).
  조기 종료·체크포인트 = val 운동별 anyError AUC의 **운동 평균**(운동마다 같은 가중치). val에 양성·음성이 둘 다 없는
  운동은 평균에서 빼고 val_excluded에 적는다. scorable=False 행은 val 점수·임계값에서 빼고 학습 손실에는 넣는다.
  임계값 = train.tune_thresholds(v2 사전 등록: anyError는 소스 균형 Youden J, 종류 칸은 val F1)를 운동마다 val에서.
- score: 운동별·소스별·시점별 anyError AUC·재현율·정상 헛경보율·종류 칸 F1·표본 수. 확률 dict도 받는다(모델 종류 무관).
  플랭크(seq_id가 있는 행)는 조각 점수 + 시퀀스 다수결 점수 + 시퀀스 안 판정 바뀜 횟수.
- bootstrap_ci / bootstrap_mean_auc_ci: 사람((source, subject)) 단위 재표본, n=1000, seed=0, 95% 구간.
- assert_not_eval_ms: 학습·검증 메타에 평가 전용 사람(final·test·본인 녹화)이 섞이면 ValueError.
- fit_multi_oom: OOM이면 모델을 새로 만들어 작은 배치로 다시 학습(v2 run_all과 같은 방식). VRAM 상한
  (R17, scripts/run_all.set_vram_cap)은 실행 스크립트가 시작 때 건다.
"""
from __future__ import annotations

import copy
import gc
import json
import time
from pathlib import Path
from typing import Callable

import numpy as np
import torch
from torch import nn

from wom_ml import metrics as mt
from wom_ml import paths
from wom_ml import train as tr
from wom_ml.exercises import ANY
from wom_ml.sources import ALL_HEAD_LABELS

EVAL_ONLY_SOURCES = ("own", "own2")              # 본인 녹화: 최종 관문 전용
NO_PERSON_SOURCES = ("mohamad", "physiovision")  # 사람 정보 없음 → 점수에 "사람 분리 안 됨" 표시(설계 6.1)
BOOT_N, BOOT_SEED, BOOT_ALPHA = 1000, 0, 0.05

DEFAULT_CFG_MS: dict = {
    "device": "cuda" if torch.cuda.is_available() else "cpu",
    "batch_size": 64,
    "eval_batch_size": 256,
    "lr": 1e-3,
    "weight_decay": 1e-4,
    "max_epochs": 100,
    "patience": 15,
    "min_delta": 1e-4,
    "pos_weight": "auto",        # None | "auto"(운동마다 train 라벨의 칸별 음성/양성 비율)
    "param_groups": None,        # callable(model) -> 옵티마이저 파라미터 그룹
    "exercises": None,           # None이면 train에 행이 있는 모든 운동(이름순)
    "epochs": None,              # 정수면 val 없이 그 epoch만큼(최종 관문 재학습, 1단계에서 고른 epoch 수)
    "split_json": None,          # 오염 검사용 고정 분할(경로 | dict). None이면 paths.SPLIT_MS_JSON
    "allow_test_people": False,  # refit(train+val+test 합침)일 때만 True. epochs 필수·val 금지. final·본인 녹화는 언제나 막는다
    "allow_unfrozen_split": False,  # 테스트·스모크 전용: 고정 분할도 meta split도 없을 때 소스 규칙만으로 허용
    "amp": False,                # True면 CUDA에서 fp16 autocast + GradScaler(PoseC3D·영상). CPU에서는 무시
    "grad_accum": 1,             # 배치 몇 개마다 옵티마이저 한 번(실효 배치 = batch_size x grad_accum, 영상)
}


# ---------------------------------------------------------------- 오염 방지
def _load_assign(split_json) -> dict | None:
    """split_json(경로 | 분할 JSON dict | assign dict | None=paths.SPLIT_MS_JSON) → assign {소스: {분할: [사람]}}.
    경로인데 파일이 없으면 None."""
    if isinstance(split_json, dict):
        return split_json["assign"] if "assign" in split_json else split_json
    path = Path(paths.SPLIT_MS_JSON if split_json is None else split_json)
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf8"))["assign"]


def assert_not_eval_ms(meta: list[dict], name: str, split_json=None, allow_test: bool = False,
                       allow_unfrozen: bool = False) -> str:
    """학습·검증 메타에 평가 전용 샘플이 있으면 ValueError(**fail-closed**). 검사 방식을 돌려준다.

    언제나 막는 것: source own·own2, EC3D 피험자 4, meta["split"](build_data_ms가 넣는 원래 분할 이름)이
    final·test_own*, 그리고 allow_test=False면 test.
    사람 단위 근거(셋 중 하나가 꼭 있어야 한다):
    - "people": split_json(경로 | 분할 JSON dict | assign dict, 기본 paths.SPLIT_MS_JSON)의 final·test_own·test_own2
      사람과 (allow_test=False면) test 사람을 막는다.
    - "meta_split": 고정 파일이 없어도 **모든 행**에 meta["split"]이 있으면 그것으로 막는다(build_data_ms 출력).
    - "unfrozen_source_rules_only": 둘 다 없을 때 allow_unfrozen=True(테스트·스모크 전용)면 소스 규칙만.
    셋 다 아니면 ValueError(v2 _v2_test_people처럼 조용히 줄이지 않는다).
    """
    assign = _load_assign(split_json)
    blocked: dict[tuple[str, str], str] = {}
    if assign is not None:
        mode = "people"
        keys = ("final", "test_own", "test_own2") + (() if allow_test else ("test",))
        for src, parts in assign.items():
            for k in keys:
                for n in parts.get(k, []):
                    blocked[(str(src), str(n))] = k
    elif meta and all("split" in m for m in meta):
        mode = "meta_split"
    elif allow_unfrozen:
        mode = "unfrozen_source_rules_only"
    else:
        raise ValueError(f"{name} 오염 검사 불가: 고정 분할 파일({split_json or paths.SPLIT_MS_JSON})이 없고 meta에 "
                         "split 키도 없음 — `data_ms --summary --freeze`로 고정하거나 build_data_ms 출력을 쓸 것"
                         "(테스트·스모크만 allow_unfrozen_split=True)")
    for m in meta:
        src, sub, sp = str(m.get("source")), str(m.get("subject")), str(m.get("split", ""))
        bad = (src in EVAL_ONLY_SOURCES or (src == "ec3d" and sub == "4") or sp == "final"
               or sp.startswith("test_own") or (sp.startswith("test") and not allow_test))
        if bad or (src, sub) in blocked:
            raise ValueError(f"{name}에 평가 전용 샘플이 있음(source={src}, subject={sub}, "
                             f"분할={blocked.get((src, sub), sp or '?')})")
    return mode


def _guard(cfg: dict) -> Callable:
    """임계값(val) 검사용: test 사람은 언제나 막는다(allow_test=False)."""
    return lambda meta, name: assert_not_eval_ms(meta, name, cfg["split_json"], False, cfg["allow_unfrozen_split"])


# ---------------------------------------------------------------- 행 고르기·예측
def _rows(split, ex: str) -> np.ndarray:
    """그 운동 라벨이 하나라도 있는 행 번호."""
    Y = split[1]
    if ex not in Y:
        return np.zeros(0, np.int64)
    return np.flatnonzero((np.asarray(Y[ex]) >= 0).any(axis=1))


def _scorable(meta: list[dict], rows) -> np.ndarray:
    """행마다 채점 가능 여부(scorable 키가 없으면 True)."""
    return np.asarray([bool(meta[i].get("scorable", True)) for i in rows], dtype=bool)


@torch.no_grad()
def predict_rows(model, X, rows, ex: str, device, batch_size: int = 256) -> np.ndarray:
    """X[rows]의 확률 (len(rows), 칸). 배치마다 장치로 옮긴다(전체를 GPU에 올리지 않는다)."""
    model.eval()
    out = []
    for i in range(0, len(rows), batch_size):
        xb = torch.as_tensor(np.asarray(X[rows[i:i + batch_size]]), device=device)
        out.append(torch.sigmoid(model(xb, ex)).float().cpu().numpy())
    return np.concatenate(out) if out else np.zeros((0, len(ALL_HEAD_LABELS[ex])), np.float32)


def mean_over_exercises(vals: dict[str, float | None]) -> tuple[float | None, list[str], list[str]]:
    """운동별 값 → (운동 평균(같은 가중치), 평균에 넣은 운동, 뺀 운동(값 None)). 넣은 운동이 없으면 평균 None."""
    used = sorted(k for k, v in vals.items() if v is not None)
    dropped = sorted(k for k, v in vals.items() if v is None)
    return (float(np.mean([vals[k] for k in used])) if used else None), used, dropped


def _val_eval(model, val, exercises, device, bs) -> dict:
    """운동별 val anyError AUC(채점 가능 행만). {ex: {auc, n, n_pos, n_neg, prob, y, meta}}."""
    X, Y, meta = val
    out = {}
    for ex in exercises:
        rows = _rows(val, ex)
        rows = rows[_scorable(meta, rows)]
        y = np.asarray(Y[ex])[rows] if ex in Y else np.zeros((0, len(ALL_HEAD_LABELS[ex])), np.int8)
        p = predict_rows(model, X, rows, ex, device, bs) if len(rows) else np.zeros(y.shape, np.float32)
        ya = y[:, -1]
        out[ex] = {"auc": mt.auc(ya, p[:, -1]) if len(rows) else None, "n": int(len(rows)),
                   "n_pos": int((ya == 1).sum()), "n_neg": int((ya == 0).sum()),
                   "prob": p, "y": y, "meta": [meta[i] for i in rows]}
    return out


def _excluded_reason(d: dict) -> str:
    return "no_rows" if d["n"] == 0 else "one_class"


def balance_source_weights_multi(split, exercises) -> np.ndarray:
    """운동마다 train.balance_source_weights(그 운동 안에서 소스별 가중치 합이 같게)를 구해 더한 행별 가중치.
    행은 한 운동에만 속하므로 겹치지 않는다. 고른 운동이 아닌 행은 0."""
    w = np.zeros(len(split[2]), np.float64)
    for ex in exercises:
        w += tr.balance_source_weights(split, ex)
    return w


# ---------------------------------------------------------------- 학습
def fit_multi(model, data: dict, cfg: dict, seed: int, out_dir, sample_weight=None) -> dict:
    """여러 운동 공통 학습(모듈 docstring). data = {"train", "val"(선택)}. test·final은 읽지 않는다.

    cfg["epochs"]가 정수면 val 없이 그 epoch만큼 학습하고 마지막 가중치를 쓴다(thresholds None — 1단계 값을 쓴다).
    이때 data에 val이 있으면 ValueError. allow_test_people=True는 이 고정 epoch 경로에서만 쓸 수 있다.
    아니면 val이 꼭 있어야 하고, val에 양성·음성이 둘 다 있는 운동이 하나도 없으면 ValueError.
    오염 검사(assert_not_eval_ms)는 fail-closed: 고정 분할도 meta split도 없으면 ValueError(allow_unfrozen_split 제외).
    sample_weight: train 행마다 손실 가중치 (len(train X),). 끝나면 고른 가중치를 model에 올리고 out_dir/model.pt 저장.
    반환: best_epoch, val_score, val_by_exercise, val_excluded, thresholds({운동: {칸: 값}}), threshold_rule, history 등.
    """
    cfg = {**DEFAULT_CFG_MS, **cfg}
    tr.set_seed(seed)
    train, val = data["train"], data.get("val")
    fixed = cfg["epochs"]
    if fixed is not None and val is not None:
        raise ValueError("cfg['epochs'](고정 epoch)와 val을 함께 줄 수 없음 — val을 말없이 무시하지 않는다. "
                         "고정 epoch 학습이면 data에서 val을 뺄 것")
    if cfg["allow_test_people"] and (fixed is None or val is not None):
        raise ValueError("allow_test_people=True(refit)는 cfg['epochs'] 정수가 필요하고 val·임계값 경로를 쓰지 않는다")
    guard_mode = assert_not_eval_ms(train[2], "train", cfg["split_json"], cfg["allow_test_people"],
                                    cfg["allow_unfrozen_split"])
    if val is not None:  # val은 언제나 test 사람 금지
        assert_not_eval_ms(val[2], "val", cfg["split_json"], False, cfg["allow_unfrozen_split"])
    exercises = sorted(cfg["exercises"] or [ex for ex in ALL_HEAD_LABELS if len(_rows(train, ex))])
    tr_rows = {ex: _rows(train, ex) for ex in exercises}
    empty = [ex for ex, r in tr_rows.items() if len(r) == 0]
    if empty:
        raise ValueError(f"train에 샘플이 없는 운동: {empty}")
    has_val = fixed is None
    if has_val and val is None:
        raise ValueError("val이 없으면 cfg['epochs'](고정 epoch 수)를 줘야 한다")
    device = torch.device(cfg["device"])
    bs, ebs = int(cfg["batch_size"]), int(cfg["eval_batch_size"])
    Xtr, Ytr = train[0], train[1]

    w_np = None
    if sample_weight is not None:
        w_np = np.asarray(sample_weight, dtype=np.float32).reshape(-1)
        if len(w_np) != len(train[2]):
            raise ValueError(f"sample_weight 길이 {len(w_np)} != train 행 수 {len(train[2])}")
        if (w_np < 0).any() or not np.isfinite(w_np).all():
            raise ValueError("sample_weight는 0 이상 유한값")
    pos_weight = {}
    for ex in exercises:
        pos_weight[ex] = None
        if cfg["pos_weight"] == "auto":
            y = np.asarray(Ytr[ex])[tr_rows[ex]]
            pos, neg = (y == 1).sum(0).astype(np.float64), (y == 0).sum(0).astype(np.float64)
            pos_weight[ex] = torch.as_tensor(neg / np.maximum(pos, 1), dtype=torch.float32, device=device)

    model.to(device)
    has_bn = any(isinstance(m, nn.modules.batchnorm._BatchNorm) for m in model.modules())
    groups = cfg["param_groups"](model) if callable(cfg["param_groups"]) else \
        [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(groups, lr=cfg["lr"], weight_decay=cfg["weight_decay"])
    amp = bool(cfg["amp"]) and device.type == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=amp)
    accum = int(cfg["grad_accum"])
    if accum < 1:
        raise ValueError(f"grad_accum은 1 이상: {accum}")
    gen = torch.Generator().manual_seed(seed)   # 운동 안 행 섞기
    rng = np.random.default_rng(seed)           # 라운드마다 운동 순서 섞기

    if has_val:  # 미리 확인: 평균에 넣을 운동이 하나라도 있어야 한다(라벨만 보면 알 수 있다)
        pre = {}
        for ex in exercises:
            r = _rows(val, ex)
            ya = np.asarray(val[1][ex])[r[_scorable(val[2], r)], -1] if ex in val[1] else np.zeros(0)
            pre[ex] = (ya == 1).any() and (ya == 0).any()
        if not any(pre.values()):
            raise ValueError("val에 양성·음성이 둘 다 있는 운동이 없어 조기 종료 기준을 계산할 수 없음")

    t0 = time.time()
    epochs = int(cfg["max_epochs"]) if has_val else int(fixed)
    history, best, best_epoch, best_state, bad = [], -float("inf"), 0, None, 0
    best_by, best_excl = None, None
    stopped_by = "max_epochs" if has_val else "fixed_epochs"
    epoch = 0
    for epoch in range(1, epochs + 1):
        model.train()
        queues = {}
        for ex in exercises:
            perm = torch.randperm(len(tr_rows[ex]), generator=gen).numpy()
            idx = tr_rows[ex][perm]
            queues[ex] = [idx[i:i + bs] for i in range(0, len(idx), bs)]
        ptr = {ex: 0 for ex in exercises}
        loss_sum = {ex: 0.0 for ex in exercises}
        nb = {ex: 0 for ex in exercises}
        pending = 0  # 아직 옵티마이저에 반영하지 않은 배치 수(grad_accum)
        opt.zero_grad(set_to_none=True)
        while True:
            live = [ex for ex in exercises if ptr[ex] < len(queues[ex])]
            if not live:
                break
            for ex in rng.permutation(live):
                ex = str(ex)
                idx = queues[ex][ptr[ex]]
                ptr[ex] += 1
                if has_bn and len(idx) < 2:  # BatchNorm은 학습 중 크기 1 배치를 받지 못한다
                    continue
                xb = torch.as_tensor(np.asarray(Xtr[idx]), device=device)
                yb = torch.as_tensor(np.asarray(Ytr[ex])[idx], device=device)
                wb = None if w_np is None else torch.as_tensor(w_np[idx], device=device)
                with torch.autocast(device.type, dtype=torch.float16, enabled=amp):
                    logits = model(xb, ex)
                loss = tr._masked_bce(logits.float(), yb, pos_weight[ex], wb)
                scaler.scale(loss / accum).backward()
                pending += 1
                if pending == accum:
                    scaler.step(opt)
                    scaler.update()
                    opt.zero_grad(set_to_none=True)
                    pending = 0
                loss_sum[ex] += loss.item()
                nb[ex] += 1
        if pending:  # 에폭 끝에 남은 누적 기울기도 반영한다
            scaler.step(opt)
            scaler.update()
            opt.zero_grad(set_to_none=True)
        if sum(nb.values()) == 0:
            raise ValueError("학습한 배치가 없음(BatchNorm 모델은 크기 1 배치를 건너뜀)")
        rec = {"epoch": epoch, "train_loss": {ex: (loss_sum[ex] / nb[ex] if nb[ex] else None) for ex in exercises}}
        if has_val:
            ev = _val_eval(model, val, exercises, device, ebs)
            score_, used, dropped = mean_over_exercises({ex: d["auc"] for ex, d in ev.items()})
            rec["val_score"] = score_
            rec["val_auc"] = {ex: d["auc"] for ex, d in ev.items()}
            if score_ is not None and np.isfinite(score_) and score_ > best + cfg["min_delta"]:
                best, best_epoch, bad = score_, epoch, 0
                best_by = {ex: {k: d[k] for k in ("auc", "n", "n_pos", "n_neg")} for ex, d in ev.items()}
                best_excl = {ex: _excluded_reason(ev[ex]) for ex in dropped}
                best_state = copy.deepcopy({k: v.detach().cpu() for k, v in model.state_dict().items()})
            else:
                bad += 1
        history.append(rec)
        if has_val and bad >= cfg["patience"]:
            stopped_by = "early_stop"
            break

    thresholds, rule = None, None
    if has_val:
        if best_state is None:
            raise RuntimeError("val 운동 평균 AUC가 한 번도 계산되지 않아(NaN 등) 저장할 최적 상태가 없음")
        model.load_state_dict(best_state)
        ev = _val_eval(model, val, exercises, device, ebs)
        thresholds, rule = {}, {}
        for ex in exercises:
            names = ALL_HEAD_LABELS[ex]
            d = ev[ex]
            if d["n"] == 0:
                thresholds[ex] = {c: tr.THRESHOLD for c in names}
                rule[ex] = {c: "fixed_0.5_no_val" for c in names}
                continue
            thresholds[ex] = tr.tune_thresholds(d["y"], d["prob"], names, d["meta"], guard=_guard(cfg))
            rule[ex] = {c: _rule_name(c, d["y"][:, j], d["meta"]) for j, c in enumerate(names)}
    else:
        best_epoch = epoch
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    torch.save(model.state_dict(), out_dir / "model.pt")
    return {"exercises": exercises, "epochs_run": epoch, "best_epoch": best_epoch, "stopped_by": stopped_by,
            "val_score": best if has_val else None, "val_by_exercise": best_by, "val_excluded": best_excl,
            "thresholds": thresholds, "threshold_rule": rule, "history": history,
            "n_train": {ex: int(len(r)) for ex, r in tr_rows.items()},
            "batch_size": bs, "grad_accum": accum, "amp": amp, "seconds": round(time.time() - t0, 1), "guard": guard_mode,
            "sample_weight": sample_weight is not None}


def _rule_name(col: str, y: np.ndarray, meta: list[dict]) -> str:
    """tune_thresholds가 그 칸에 실제로 쓴 규칙의 이름(기록용)."""
    ok = y >= 0
    t = y[ok] == 1
    if not t.any() or t.all():
        return "fixed_0.5_one_class"
    if col == ANY:
        src = np.asarray([str(m.get("source")) for m in meta])[ok]
        if tr.balanced_youden(t.astype(int), np.full(len(t), 0.5), src, 0.5) is not None:
            return "youden_source_balanced"
    return "f1"


def fit_multi_oom(make_model: Callable[[], nn.Module], data: dict, cfg: dict, seed: int, out_dir,
                  sample_weight=None, fallback_batch: int | None = None):
    """fit_multi + OOM 때 배치 줄이기(v2 run_all과 같은 방식). → (model, info).

    모델은 set_seed(seed) 뒤 make_model()로 만든다. OOM이면 모델을 버리고 새로 만들어 fallback_batch로 처음부터
    다시 학습한다. fallback_batch가 없거나 이미 그 이하면 OOM을 그대로 올린다. info["oom_retries"]에 기록.
    """
    batch = int({**DEFAULT_CFG_MS, **cfg}["batch_size"])
    retries = []
    while True:
        tr.set_seed(seed)
        model = make_model()
        try:
            info = fit_multi(model, data, {**cfg, "batch_size": batch}, seed, out_dir, sample_weight)
            break
        except torch.OutOfMemoryError:
            if not fallback_batch or batch <= fallback_batch:
                raise
            retries.append({"from": batch, "to": int(fallback_batch)})
            print(f"seed {seed}: 배치 {batch}에서 OOM → 배치 {fallback_batch}로 다시 학습", flush=True)
            batch, model = int(fallback_batch), None
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
    info["oom_retries"] = retries
    return model, info


# ---------------------------------------------------------------- 채점
def _any(y, p, pred) -> dict:
    """metrics.any_error + 이름을 분명히 한 별칭(정상 헛경보율 = 그 집합의 정상 중 오류로 판정한 비율)."""
    d = mt.any_error(y, p, pred)
    d["normal_false_alarm_rate"] = d["clean_flagged_rate"]
    return d


def _any_by(y, p, pred, groups) -> dict:
    g = np.asarray([str(x) for x in groups])
    return {k: _any(y[g == k], p[g == k], pred[g == k]) for k in sorted(set(g.tolist()))}


def sequence_votes(pred: np.ndarray, prob: np.ndarray, th: float) -> tuple[int, int]:
    """시간순 조각 판정 → (시퀀스 판정, 판정 바뀜 횟수). 다수결, 동수면 조각 확률 평균 ≥ 임계값."""
    pred = np.asarray(pred).astype(int)
    n1, n = int(pred.sum()), len(pred)
    if 2 * n1 != n:
        vote = int(2 * n1 > n)
    else:
        vote = int(float(np.mean(prob)) >= th)
    return vote, int((pred[1:] != pred[:-1]).sum())


def _sequence_scores(y, p, pred, meta, th, merge_views: bool = False) -> dict:
    """seq_id가 있는 행을 시퀀스로 묶어 시퀀스 다수결 점수·바뀜 횟수를 낸다.

    merge_views=False: (seq_id, yaw, flip) 단위, win 시작순 정렬, 바뀜 횟수 포함.
    merge_views=True: seq_id 단위(방향·반전의 모든 조각을 합쳐 다수결). 시간순이 하나가 아니라 바뀜 횟수는 None.
    시퀀스 확률(AUC용)은 조각 확률 평균. 한 시퀀스 안 라벨이 다르면 ValueError."""
    seqs: dict[tuple, list[int]] = {}
    for i, m in enumerate(meta):
        if m.get("seq_id") is not None:
            key = (str(m["seq_id"]),) if merge_views else (str(m["seq_id"]), str(m.get("yaw")), str(m.get("flip")))
            seqs.setdefault(key, []).append(i)
    ys, ps, vs, flips, srcs = [], [], [], [], []
    for key in sorted(seqs):
        idx = sorted(seqs[key], key=lambda i: (str(meta[i].get("yaw")), str(meta[i].get("flip")),
                                               tuple(meta[i].get("win") or (0,))))
        labs = set(np.asarray(y)[idx].tolist())
        if len(labs) != 1:
            raise ValueError(f"한 시퀀스 안 anyError 라벨이 다름: {key} {sorted(labs)}")
        vote, fl = sequence_votes(pred[idx], p[idx], th)
        ys.append(labs.pop())
        ps.append(float(np.mean(p[idx])))
        vs.append(vote)
        flips.append(fl)
        srcs.append(meta[idx[0]].get("source"))
    ys, ps, vs, flips = np.asarray(ys, int), np.asarray(ps), np.asarray(vs, int), np.asarray(flips, int)
    d = _any(ys, ps, vs) if len(ys) else None
    out = {"unit": "seq_id" if merge_views else "seq_id/yaw/flip", "n_sequences": int(len(ys)), "any_error": d,
           "any_auc": None if d is None else d["auc"], "recall": None if d is None else d["recall"],
           "normal_false_alarm_rate": None if d is None else d["normal_false_alarm_rate"],
           "by_source": _any_by(ys, ps, vs, srcs) if len(ys) else {}}
    if merge_views:
        out.update(flips_total=None, flips_mean=None, sequences_with_flip=None)
    else:
        out.update(flips_total=int(flips.sum()), flips_mean=float(flips.mean()) if len(flips) else None,
                   sequences_with_flip=int((flips > 0).sum()))
    return out


def _score_exercise(ex: str, y: np.ndarray, p: np.ndarray, meta: list[dict], th: dict) -> dict:
    names = ALL_HEAD_LABELS[ex]
    p = np.asarray(p, dtype=np.float64)
    pred = tr._binarize(p, th, names)
    j = names.index(ANY)
    ya, pa, qa = y[:, j], p[:, j], pred[:, j]
    ae = _any(ya, pa, qa)
    res = {"n": ae["n"], "n_pos": ae["n_pos"], "n_neg": ae["n_neg"], "any_auc": ae["auc"], "recall": ae["recall"],
           "normal_false_alarm_rate": ae["normal_false_alarm_rate"], "any_error": ae}
    kinds = [c for c in names if c != ANY]
    if kinds:
        ki = [names.index(c) for c in kinds]
        pe = mt.per_error(y[:, ki], pred[:, ki], kinds)
        res["kind_f1"] = {c: pe[c]["f1"] for c in kinds}
        res["per_error"] = pe
    srcs = [m.get("source") for m in meta]
    res["by_source"] = _any_by(ya, pa, qa, srcs)
    for s, d in res["by_source"].items():
        d["person_split"] = s not in NO_PERSON_SOURCES
    views = [m.get("view") or m.get("orientation") for m in meta]  # Mendeley view, REHAB orientation
    if any(v is not None for v in views):
        res["by_view"] = _any_by(ya, pa, qa, [f"{m.get('source')}/{v}" for m, v in zip(meta, views)])
    yaws = [m.get("yaw") for m in meta]
    if any(v is not None for v in yaws):
        res["by_yaw"] = _any_by(ya, pa, qa, [f"{m.get('source')}/{v}" for m, v in zip(meta, yaws)])
    if any(m.get("seq_id") is not None for m in meta):
        res["sequence"] = _sequence_scores(ya, pa, qa, meta, float(th[ANY]))
        res["sequence_seq_id"] = _sequence_scores(ya, pa, qa, meta, float(th[ANY]), merge_views=True)
    return res


def score(model_or_probs, split, thresholds: dict, cfg: dict | None = None) -> dict:
    """한 분할의 채점(학습·임계값이 정해진 뒤). scorable=False 행은 뺀다.

    model_or_probs: 모델(model(x, ex) -> 로짓) 또는 {운동: 확률 배열}. 확률 배열은 분할 전체 행(N, 칸) 또는
      그 운동 행(분할 순서대로, 채점 불가 행 포함)만 (n_ex, 칸). 확률 dict면 그 운동들만 채점한다.
    thresholds: {운동: {칸: 값}}(fit_multi 결과). 채점하는 운동의 값이 없으면 ValueError.
    반환: {"exercises": {운동: 지표}, "mean_any_auc"(운동 평균), "mean_over", "excluded_from_mean", "n_unscorable_dropped"}.
    """
    cfg = {**DEFAULT_CFG_MS, **(cfg or {})}
    X, Y, meta = split
    N = len(meta)
    given = isinstance(model_or_probs, dict)
    if given:
        exercises = sorted(model_or_probs)
    else:
        exercises = sorted(cfg["exercises"] or [ex for ex in ALL_HEAD_LABELS if len(_rows(split, ex))])
        device = torch.device(cfg["device"])
    out, dropped_n, no_rows = {}, 0, []
    for ex in exercises:
        rows = _rows(split, ex)
        ok = _scorable(meta, rows)
        dropped_n += int((~ok).sum())
        if given:
            p = np.asarray(model_or_probs[ex])
            if len(p) == N:
                p = p[rows]
            elif len(p) != len(rows):
                raise ValueError(f"{ex} 확률 행 수 {len(p)}가 분할 행 수 {N}도, 그 운동 행 수 {len(rows)}도 아님")
            p = p[ok]
        rows = rows[ok]
        if len(rows) == 0:  # 채점 가능한 행이 없음 → 결과에서 빠지되 이유를 남긴다
            no_rows.append(ex)
            continue
        if ex not in thresholds:
            raise ValueError(f"{ex}의 임계값이 없음")
        if not given:
            p = predict_rows(model_or_probs, X, rows, ex, device, int(cfg["eval_batch_size"]))
        out[ex] = _score_exercise(ex, np.asarray(Y[ex])[rows], p, [meta[i] for i in rows], thresholds[ex])
    mean, used, excl = mean_over_exercises({ex: d["any_auc"] for ex, d in out.items()})
    excluded = {**{ex: "one_class" for ex in excl}, **{ex: "no_rows" for ex in no_rows}}
    return {"exercises": out, "mean_any_auc": mean, "mean_over": used,
            "excluded_from_mean": dict(sorted(excluded.items())), "n_unscorable_dropped": dropped_n}


# ---------------------------------------------------------------- 부트스트랩(사람 단위)
def person_groups(meta: list[dict]) -> list[tuple[str, str]]:
    """행마다 사람 키 (source, subject)."""
    return [(str(m.get("source")), str(m.get("subject"))) for m in meta]


def _auc_fast(y, s) -> float | None:
    """순위 기반 ROC AUC(-1 제외, 동점 반씩 = metrics.auc와 같은 값). 양성·음성 중 하나가 없으면 None."""
    from scipy.stats import rankdata

    y, s = np.asarray(y).reshape(-1), np.asarray(s, dtype=np.float64).reshape(-1)
    ok = y >= 0
    y, s = y[ok], s[ok]
    npos, nneg = int((y == 1).sum()), int((y == 0).sum())
    if npos == 0 or nneg == 0:
        return None
    r = rankdata(s)
    return float((r[y == 1].sum() - npos * (npos + 1) / 2) / (npos * nneg))


def _group_index(groups) -> tuple[list[str], np.ndarray]:
    keys = ["\x1f".join(map(str, g)) if isinstance(g, (tuple, list)) else str(g) for g in groups]
    names, inv = np.unique(np.asarray(keys, dtype=object).astype(str), return_inverse=True)
    return list(names), inv


def _ci(vals, alpha) -> tuple[float | None, float | None]:
    if not vals:
        return None, None
    return float(np.quantile(vals, alpha / 2)), float(np.quantile(vals, 1 - alpha / 2))


def bootstrap_ci(y, p, groups, n: int = BOOT_N, seed: int = BOOT_SEED,
                 alpha: float = BOOT_ALPHA) -> tuple[float | None, float | None]:
    """anyError AUC의 사람 단위 부트스트랩 (1-alpha) 구간. groups: 행마다 사람 키(예: (source, subject)).

    사람을 복원 추출하고 뽑힌 사람의 행을 모두(뽑힌 횟수만큼) 넣는다. AUC를 못 내는 표본(한 클래스뿐)은 버린다.
    백분위 구간. 쓸 수 있는 표본이 없으면 (None, None)."""
    y, p = np.asarray(y).reshape(-1), np.asarray(p, dtype=np.float64).reshape(-1)
    _, inv = _group_index(groups)
    by_g = [np.flatnonzero(inv == g) for g in range(inv.max() + 1)] if len(inv) else []
    rng = np.random.default_rng(seed)
    vals = []
    for _ in range(n):
        pick = rng.integers(0, len(by_g), len(by_g))
        rows = np.concatenate([by_g[g] for g in pick])
        v = _auc_fast(y[rows], p[rows])
        if v is not None:
            vals.append(v)
    return _ci(vals, alpha)


def bootstrap_mean_auc_ci(per_exercise: dict, n: int = BOOT_N, seed: int = BOOT_SEED,
                          alpha: float = BOOT_ALPHA) -> tuple[float | None, float | None]:
    """주 지표(운동별 anyError AUC의 운동 평균)의 사람 단위 부트스트랩 구간.

    per_exercise: {운동: (y, p, groups)}. 같은 사람이 여러 운동에 있으면(Mendeley) 운동을 가로질러 한 번에 뽑는다.
    표본마다 AUC를 낼 수 있는 운동만 평균한다."""
    allnames: list[str] = []
    per = {}
    for ex, (y, p, groups) in per_exercise.items():
        names, inv = _group_index(groups)
        per[ex] = (np.asarray(y).reshape(-1), np.asarray(p, dtype=np.float64).reshape(-1), names, inv)
        allnames += names
    people = sorted(set(allnames))
    pos = {k: i for i, k in enumerate(people)}
    idx = {}
    for ex, (y, p, names, inv) in per.items():
        rows_of = {pos[names[g]]: np.flatnonzero(inv == g) for g in range(len(names))}
        idx[ex] = rows_of
    rng = np.random.default_rng(seed)
    vals = []
    for _ in range(n):
        pick = rng.integers(0, len(people), len(people))
        aucs = []
        for ex, (y, p, _, _) in per.items():
            parts = [idx[ex][g] for g in pick if g in idx[ex]]
            if not parts:
                continue
            rows = np.concatenate(parts)
            v = _auc_fast(y[rows], p[rows])
            if v is not None:
                aucs.append(v)
        if aucs:
            vals.append(float(np.mean(aucs)))
    return _ci(vals, alpha)
