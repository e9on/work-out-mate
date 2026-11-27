"""모델 선정 비교 실행기(설계 6.2·6.3·6.6절, Task 19): AttentiveSkel 결정 → 1단계 → 2단계.

실행(ml 폴더에서): python scripts/run_selection.py --stage {attn_decision,stage1,stage2} [--candidates 1,2,...]
                    [--dry-run] [--smoke]
설정: configs/model_selection.yaml(후보별 grid 최대 8개, 시드, 학습값). 후보 표: wom_ml/candidates.py.

단계
- attn_decision(설계 4.2): 후보 2·4의 첫 설정·첫 시드를 AttentiveSkel 포함/제외 데이터로 학습해 val(스쿼트·데드리프트)
  anyError AUC 평균을 비교한다. 두 후보 모두에서 포함 쪽이 낮으면 제외, 아니면 포함. → runs/ms/attn_decision.json.
  1·2단계는 이 결정을 읽어 모든 후보에 같게 적용한다(파일이 없으면 멈춘다. --smoke는 포함으로 본다).
- stage1(설계 6.2): 후보마다 grid × 시드. 학습·조기 종료·임계값은 train·val만(select_train). test는 채점해 파일에만.
  → runs/ms/stage1/<후보>/c<설정 번호>/seed<k>/{val.json, test.json, done.json}
  → runs/ms/stage1/stage1_rank.json: 설정마다 val 운동 평균 anyError AUC의 시드 평균, 후보마다 가장 좋은 설정, 그 값으로
    순위. **val.json만 읽는다**(test는 순위에 쓰지 않는다).
- stage2(설계 6.3): stage1_rank.json에서 관절 상위 4개(입력 joint·feature·heatmap)와 영상 상위 2개, 그리고 둘 다 있으면
  16번(관절 1위 + 영상 1위 확률 평균). 소스가 2개 이상인 운동(squat·lunge·pushup·curl)의 소스 s마다
  build_data_ms(sources_out={s})로 학습(학습·val에 s 행이 하나도 없음을 검사, final 사람은 loso_test에 없음을 검사)하고
  loso_test(그 운동들)로 채점한다. Mendeley 시점별 점수는 select_train.score의 by_view. 영상 있는 소스 s에서는 관절
  모델을 영상 클립이 있는 같은 행(loso_test_video)으로도 채점한다.
  → runs/ms/stage2/<후보>/fold_<s>/seed<k>/{val.json, loso_test.json[, loso_test_video.json], probs_*.npz, done.json}
  → runs/ms/stage2/stage2_pick.json, stage2_summary.json
- aux·final·report: 다음 Task(20~22)에서 만든다.

평가 오염 방지
- 학습 함수에는 {"train", "val"}만 넘긴다. test·loso_test는 학습이 끝난 뒤 채점에만 쓰고 결과는 파일에만.
  **터미널에는 val 점수만 찍는다.** final·본인 녹화는 build_data_ms 기본값(include_final=False)이라 읽지도 않는다.
- 0번 규칙은 rules_v2가 입력을 만들 수 있는 mendeley·rehab 스쿼트에서만 채점한다(본인 녹화는 최종 관문 전용).
  나머지는 "없음". 규칙은 순위 후보가 아니라 비교 기준선이다.
- 종류 칸 F1: metrics.per_error는 예측 양성이 0이면 F1 None이다. 그 칸에 양성이 있으면 0으로 집계한다(kind_f1_fixed).

이어받기: done.json이 있는 실행은 건너뛴다. 끊겨도 같은 명령으로 이어 돈다.
VRAM: 시작 때 run_all.set_vram_cap(R17). OOM이면 select_train.fit_multi_oom이 후보의 oom_fallback_batch로 다시 학습.
"""
from __future__ import annotations

import argparse
import gc
import hashlib
import json
import os
import sys
import time
import types
from pathlib import Path

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from wom_ml import train as tr  # noqa: E402  (CUBLAS 환경변수를 torch보다 먼저 정한다)
import numpy as np  # noqa: E402
import torch  # noqa: E402
import yaml  # noqa: E402
from torch import nn  # noqa: E402

import run_all as ra  # noqa: E402
from wom_ml import candidates as cd  # noqa: E402
from wom_ml import clips  # noqa: E402
from wom_ml import data_ms  # noqa: E402
from wom_ml import paths  # noqa: E402
from wom_ml import select_train as st  # noqa: E402
from wom_ml.sources import ALL_HEAD_LABELS  # noqa: E402

CONFIG = cd.CONFIG
STAGES = ("attn_decision", "stage1", "stage2", "aux", "final", "report")
LATER_STAGES = ("aux", "final", "report")
RULE_SOURCES = ("mendeley", "rehab")          # rules_v2가 입력을 만들 수 있는 학습 데이터 소스(스쿼트)
VIDEO_TRAIN_SOURCES = tuple(s for s in clips.VIDEO_SOURCES if s not in ("own", "own2"))
EVAL_KEYS_FORBIDDEN = ("final", "test_own", "test_own2")
ENSEMBLE = types.SimpleNamespace(id=16, name="ensemble", dirname="16_ensemble")


# ---------------------------------------------------------------- 설정
def validate(cfg: dict) -> None:
    for k in ("runs_dir", "seeds", "data_seed", "candidates"):
        if k not in cfg:
            raise ValueError(f"설정에 {k}가 없음")
    if not cfg["seeds"] or len(set(cfg["seeds"])) != len(cfg["seeds"]):
        raise ValueError(f"seeds가 비었거나 중복: {cfg['seeds']}")
    cd.load_candidates(cfg)  # 후보별 grid 최대 8개(설계 6.2) 검사
    s2 = cfg.get("stage2", {})
    for k in ("n_joint", "n_video"):
        if k in s2 and int(s2[k]) < 0:
            raise ValueError(f"stage2.{k}는 0 이상")


def load_config(path: Path | None = None) -> dict:
    cfg = yaml.safe_load(Path(path or CONFIG).read_text(encoding="utf8"))
    validate(cfg)
    return cfg


def resolve_runs(cfg: dict, smoke: bool, override: str | None = None) -> Path:
    if override:
        return Path(override)
    return ML / ("runs/ms_smoke" if smoke else cfg["runs_dir"])


def apply_smoke(cfg: dict, cands: dict) -> tuple[dict, dict]:
    """후보마다 설정 1개, 첫 시드, 1 epoch, 운동 2개, 행 수 제한."""
    sm = cfg.get("smoke", {})
    cfg = {**cfg, "seeds": cfg["seeds"][:1], "_smoke": True,
           "_force_train": {"max_epochs": int(sm.get("max_epochs", 1)), "patience": int(sm.get("patience", 1))},
           "_exercises": list(sm.get("exercises", ["squat", "pushup"])),
           "_limits": {"train": int(sm.get("rows_train", 256)), "eval": int(sm.get("rows_eval", 128))},
           "_folds": list(sm.get("folds", ["mendeley", "rehab"]))}
    import dataclasses
    cands = {k: dataclasses.replace(c, grid=c.grid[:1]) for k, c in cands.items()}
    return cfg, cands


def _np_default(o):
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return float(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    if isinstance(o, Path):
        return str(o)
    raise TypeError(f"JSON으로 못 바꿈: {type(o)}")


def _write(p: Path, obj) -> None:
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + f".tmp{os.getpid()}")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2, default=_np_default), encoding="utf8")
    os.replace(tmp, p)


def _read(p: Path):
    return json.loads(Path(p).read_text(encoding="utf8"))


# ---------------------------------------------------------------- 데이터
class LazyClips:
    """영상 클립 X: 배치마다 클립 파일(ml/data/interim/clips, 읽기만)을 읽는다. 반전(flip=True) 행은 좌우를 뒤집는다.
    X[idx] → (B,16,3,H,W) uint8(video.clips_to_input과 같은 축). 전체를 메모리에 올리지 않는다(클립 1개 2.4MB)."""

    def __init__(self, metas: list[dict], root: Path | None = None):
        self.metas, self.root = list(metas), root

    def __len__(self) -> int:
        return len(self.metas)

    @property
    def shape(self) -> tuple:
        return (len(self.metas), clips.CLIP_FRAMES, 3, clips.CLIP_SIZE, clips.CLIP_SIZE)

    def take(self, idx) -> "LazyClips":
        return LazyClips([self.metas[int(i)] for i in idx], self.root)

    def key(self) -> str:
        """행 정체(클립 id, 반전)의 해시 — 영상 probe 특징 캐시 키."""
        h = hashlib.sha256()
        for m in self.metas:
            h.update(f"{m['source']}/{clips.rep_id(m)}/{bool(m.get('flip'))}\n".encode("utf8"))
        return h.hexdigest()[:16]

    def __getitem__(self, idx):
        if isinstance(idx, (int, np.integer)):
            return self[[int(idx)]][0]
        idx = np.asarray(idx).reshape(-1)
        out = []
        for i in idx:
            m = self.metas[int(i)]
            c = np.load(clips.clip_path(m, self.root), allow_pickle=False)
            if m.get("flip"):
                c = c[:, :, ::-1]
            out.append(c)
        a = np.stack(out) if out else np.zeros((0, clips.CLIP_FRAMES, clips.CLIP_SIZE, clips.CLIP_SIZE, 3), np.uint8)
        return np.ascontiguousarray(a.transpose(0, 1, 4, 2, 3))


def subset(split, idx):
    X, Y, meta = split
    idx = np.asarray(idx, dtype=np.int64).reshape(-1)
    if X is None:
        Xs = None
    elif isinstance(X, LazyClips):
        Xs = X.take(idx)
    else:
        Xs = X[idx]
    return Xs, {k: np.asarray(v)[idx] for k, v in Y.items()}, [meta[int(i)] for i in idx]


def drop_source(split, src: str):
    return subset(split, [i for i, m in enumerate(split[2]) if m.get("source") != src])


def restrict_exercises(split, exercises) -> tuple:
    ex = set(exercises)
    return subset(split, [i for i, m in enumerate(split[2]) if m.get("exercise") in ex])


def limit_rows(split, n: int, seed: int = 0):
    """운동마다 최대 n행(스모크 전용, 시드 고정 무작위, 원래 순서 유지)."""
    rng = np.random.default_rng(seed)
    by: dict[str, list[int]] = {}
    for i, m in enumerate(split[2]):
        by.setdefault(m.get("exercise"), []).append(i)
    keep = []
    for ex, rows in by.items():
        keep += sorted(rng.choice(rows, size=n, replace=False).tolist()) if len(rows) > n else rows
    return subset(split, sorted(keep))


def _f32(split):
    X, Y, meta = split
    return (X.astype(np.float32, copy=False) if isinstance(X, np.ndarray) else X), Y, meta


def check_loso_clean(data: dict, sources_out) -> None:
    """LOSO 대조 검사(컨트롤러 결정 1): 학습·val(·test)에 뺀 소스 행이 하나라도 있으면 ValueError.
    loso_test에는 뺀 소스만, 원래 분할이 train·val·test인 사람만(final 없음) 있어야 한다."""
    out = set(sources_out)
    for k in ("train", "val", "test"):
        if k in data:
            bad = sorted({str(m.get("source")) for m in data[k][2]} & out)
            if bad:
                raise ValueError(f"LOSO 오염: {k}에 뺀 소스 {bad}의 행이 있음")
    if "loso_test" in data:
        for m in data["loso_test"][2]:
            if m.get("source") not in out:
                raise ValueError(f"loso_test에 뺀 소스가 아닌 행: {m.get('source')}")
            if m.get("split") not in ("train", "val", "test"):
                raise ValueError(f"loso_test에 원래 분할이 {m.get('split')}인 사람이 있음"
                                 f"(source={m.get('source')}, subject={m.get('subject')}) — final은 들어가면 안 된다")


def prepare_data(reps, cfg: dict, sources_out=frozenset(), attn_include: bool = True) -> dict:
    """build_data_ms(final·본인 녹화 없음) → float32. AttentiveSkel 제외 결정이면 train에서 뺀다(train에만 있다).
    sources_out이면 LOSO 대조 검사. 스모크면 운동 2개·행 수 제한."""
    d = data_ms.build_data_ms(data_seed=int(cfg.get("data_seed", 0)), sources_out=set(sources_out), reps=reps)
    for k in EVAL_KEYS_FORBIDDEN:
        if k in d:
            raise ValueError(f"1·2단계 데이터에 {k}가 있음(최종 관문 전용)")
    if not attn_include:
        d["train"] = drop_source(d["train"], "attentiveskel")
    d = {k: _f32(v) for k, v in d.items()}
    if sources_out:
        check_loso_clean(d, sources_out)
    if cfg.get("_exercises"):
        d = {k: restrict_exercises(v, cfg["_exercises"]) for k, v in d.items()}
    if cfg.get("_limits"):
        lim = cfg["_limits"]
        d = {k: limit_rows(v, lim["train" if k == "train" else "eval"]) for k, v in d.items()}
    return d


def clip_rows(split, root: Path | None = None) -> list[int]:
    """영상 클립이 있는 행(영상 소스, 본인 녹화 제외). 클립이 아직 없으면 그 행은 빠진다."""
    return [i for i, m in enumerate(split[2])
            if m.get("source") in VIDEO_TRAIN_SOURCES and clips.clip_path(m, root).exists()]


def video_split(split, root: Path | None = None):
    rows = clip_rows(split, root)
    X, Y, meta = subset((None, split[1], split[2]), rows)
    return (LazyClips(meta, root), Y, meta)


def video_data(data: dict, root: Path | None = None) -> dict:
    return {k: video_split(v, root) for k, v in data.items()}


def clip_coverage(data: dict, root: Path | None = None) -> dict:
    """영상 소스(본인 녹화 제외) 행 중 클립이 있는 비율. 클립 생성이 끝나기 전에 영상 후보가 일부 데이터로
    조용히 학습되지 않게 실행기가 검사한다(설정 min_clip_coverage)."""
    n_all = n_have = 0
    for split in data.values():
        n_all += sum(1 for m in split[2] if m.get("source") in VIDEO_TRAIN_SOURCES)
        n_have += len(clip_rows(split, root))
    return {"rows_video_sources": n_all, "rows_with_clip": n_have,
            "coverage": (n_have / n_all) if n_all else 0.0}


def video_ready(cfg: dict, data: dict, root: Path | None = None) -> tuple[bool, dict]:
    cov = clip_coverage(data, root)
    need = 0.0 if cfg.get("_smoke") else float(cfg.get("min_clip_coverage", 0.95))
    ok = cov["coverage"] >= need and cov["rows_with_clip"] > 0
    cov["required"] = need
    return ok, cov


def train_exercises(split) -> list[str]:
    return sorted(ex for ex in ALL_HEAD_LABELS if len(st._rows(split, ex)))


def n_scorable(split) -> int:
    return sum(1 for m in split[2] if m.get("scorable", True))


# ---------------------------------------------------------------- 종류 칸 F1(컨트롤러 결정 2)
def kind_f1_fixed(per_error: dict) -> dict:
    """칸별 F1. 그 칸에 양성이 있는데(tp+fn>0) F1이 None(예측 양성 0)이면 0. 양성이 없으면 None(집계에서 뺀다)."""
    out = {}
    for c, d in per_error.items():
        has_pos = int(d.get("tp", 0)) + int(d.get("fn", 0)) > 0
        f1 = d.get("f1")
        out[c] = (0.0 if f1 is None else float(f1)) if has_pos else None
    return out


def kind_f1_mean(score_res: dict) -> float | None:
    vals = []
    for d in score_res.get("exercises", {}).values():
        vals += [v for v in kind_f1_fixed(d.get("per_error") or {}).values() if v is not None]
    return float(np.mean(vals)) if vals else None


# ---------------------------------------------------------------- 특징 캐시(probe)
class HeadOnly(nn.Module):
    """고정 몸통 특징 위에서 머리만: forward(특징, 운동) = model.head_logits 또는 model.heads[운동]."""

    def __init__(self, model: nn.Module):
        super().__init__()
        self.model = model

    def forward(self, f, ex):
        if hasattr(self.model, "head_logits"):
            return self.model.head_logits(f, ex)
        if ex not in self.model.heads:
            raise KeyError(f"머리가 없는 운동: {ex}")
        return self.model.heads[ex](f)


def _state_sha16(module: nn.Module) -> str:
    h = hashlib.sha256()
    for k, v in sorted(module.state_dict().items()):
        h.update(k.encode("utf8"))
        h.update(v.detach().cpu().contiguous().numpy().tobytes())
    return h.hexdigest()[:16]


@torch.no_grad()
def probe_features(model, X, device, batch: int, cache_dir: Path | None = None) -> np.ndarray:
    """고정 몸통 특징(캐시). 관절 몸통(9·11)은 feature_cache(키 = 몸통 지문 + 입력 배열 해시),
    영상(13~15 probe)은 키 = arch + 몸통 지문 + 행 정체(LazyClips.key)."""
    from wom_ml import feature_cache as fc

    model.to(device)
    if hasattr(model, "features_joint"):
        return fc.cached_features(model, X, fc.feature_key(model, X), device, batch, cache_dir)
    d = Path(cache_dir) if cache_dir is not None else fc.CACHE_DIR
    key = f"video_{model.arch}_{_state_sha16(model.backbone)}_{X.key()}"
    path = d / f"{key}.npy"
    if path.is_file():
        F = np.load(path, allow_pickle=False)
        if len(F) != len(X):
            raise ValueError(f"영상 특징 캐시 행 수가 다름: {path}")
        return F
    was = model.training
    model.eval()
    out = []
    amp = torch.device(device).type == "cuda"
    try:
        for i in range(0, len(X), batch):
            xb = torch.as_tensor(X[np.arange(i, min(i + batch, len(X)))], device=device)
            with torch.autocast(torch.device(device).type, dtype=torch.float16, enabled=amp):
                out.append(model.features(xb).float().cpu().numpy())
    finally:
        model.train(was)
    F = np.concatenate(out).astype(np.float32) if out else np.zeros((0, 1), np.float32)
    d.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.stem + f".tmp{os.getpid()}.npy")
    np.save(tmp, F)
    os.replace(tmp, path)
    return F


# ---------------------------------------------------------------- 학습
def train_cfg(cdef: cd.CandidateDef, conf: dict, cfg: dict) -> tuple[dict, int | None]:
    """공통 train → 후보 train → 설정의 학습 키 → (스모크) 강제값. (fit_multi cfg, OOM 대체 배치)."""
    t = {**cfg.get("train", {}), **cdef.train, **cd.train_kwargs(conf), **cfg.get("_force_train", {})}
    fb = t.pop("oom_fallback_batch", None)
    return t, fb


def _sample_weight(cfg: dict, split):
    if not cfg.get("balance_sources"):
        return None
    return st.balance_source_weights_multi(split, train_exercises(split))


def _predict_model(model, split, exercises, tcfg) -> dict:
    device = torch.device(tcfg.get("device", st.DEFAULT_CFG_MS["device"]))
    ebs = int(tcfg.get("eval_batch_size", st.DEFAULT_CFG_MS["eval_batch_size"]))
    out = {}
    for ex in exercises:
        rows = st._rows(split, ex)
        if len(rows):
            out[ex] = st.predict_rows(model, split[0], rows, ex, device, ebs)
    return out


def _is_cuda(tcfg: dict) -> bool:
    return torch.cuda.is_available() and str(tcfg.get("device", st.DEFAULT_CFG_MS["device"])).startswith("cuda")


def train_candidate(cdef: cd.CandidateDef, conf: dict, seed: int, tdata: dict, out: Path, cfg: dict) -> dict:
    """{"train", "val"}로 학습 → {"status", "predict"(split → {운동: 확률}), "thresholds", "info"}.
    가중치가 없으면 status skipped_no_weights, train 행이 없으면 skipped_no_data."""
    train, val = tdata["train"], tdata["val"]
    exercises = train_exercises(train)
    if not exercises or n_scorable(val) == 0:
        return {"status": "skipped_no_data"}
    tcfg, fb = train_cfg(cdef, conf, cfg)
    sw = _sample_weight(cfg, train)
    heads = {ex: len(ALL_HEAD_LABELS[ex]) for ex in exercises}

    if cdef.kind == "feature":
        from wom_ml import features as fe
        kind = "lr" if cdef.id == 1 else "lgbm"
        fcfg = {k: tcfg[k] for k in ("split_json", "allow_unfrozen_split") if k in tcfg}
        if kind == "lr":
            fcfg["lr_grid"] = [float(conf["C"])]
        else:
            fcfg["lgbm_grid"] = [cd.model_kwargs(conf)]
        res = fe.fit_feature_model(kind, {"train": train, "val": val}, fcfg, seed, sample_weight=sw)
        if res.get("status") != "ok":
            return {"status": res.get("status", "failed")}
        info = {k: res.get(k) for k in ("val_score", "val_by_exercise", "val_excluded", "chosen", "constant_columns",
                                        "n_train", "guard", "seconds", "sample_weight", "threshold_rule")}
        def predict(split):  # 행이 없는 운동은 건너뛴다(빈 exercises는 predict_probs가 '전부'로 읽으므로 따로)
            exs = [ex for ex in res["exercises"] if len(st._rows(split, ex))]
            return fe.predict_probs(res, split, exs) if exs else {}
        return {"status": "ok", "predict": predict, "thresholds": res["thresholds"], "info": info}

    freeze = cd.conf_freeze(cdef, conf)
    device = torch.device(tcfg.get("device", st.DEFAULT_CFG_MS["device"]))

    def build():
        return cdef.build(heads, conf)

    try:
        tr.set_seed(seed)
        first = build()
    except (FileNotFoundError, NotImplementedError) as e:   # NoWeightsError는 FileNotFoundError
        return {"status": getattr(e, "status", "skipped_no_weights"), "reason": str(e).splitlines()[0]}

    if freeze == "probe":
        ebs = int(tcfg.get("eval_batch_size", 256))
        feats = {"train": probe_features(first, train[0], device, ebs), "val": probe_features(first, val[0], device, ebs)}
        fdata = {k: (feats[k], tdata[k][1], tdata[k][2]) for k in ("train", "val")}
        pool = [first]

        def make():
            return HeadOnly(pool.pop() if pool else build())
        model, info = st.fit_multi_oom(make, fdata, tcfg, seed, out, sw, fb)

        def predict(split):
            F = probe_features(model.model, split[0], device, ebs)
            return _predict_model(model, (F, split[1], split[2]), info["exercises"], tcfg)
        return {"status": "ok", "predict": predict, "thresholds": info["thresholds"], "info": _fit_info(info)}

    pool = [first]

    def make():
        return pool.pop() if pool else build()
    if freeze == "full" and hasattr(first, "param_groups"):
        lr = float(tcfg.get("lr", st.DEFAULT_CFG_MS["lr"]))
        tcfg = {**tcfg, "param_groups": lambda m: m.param_groups(lr)}
    model, info = st.fit_multi_oom(make, tdata, tcfg, seed, out, sw, fb)
    return {"status": "ok", "predict": lambda split: _predict_model(model, split, info["exercises"], tcfg),
            "thresholds": info["thresholds"], "info": _fit_info(info)}


def _fit_info(info: dict) -> dict:
    return {k: v for k, v in info.items() if k not in ("thresholds",)}


def _row_keys(meta: list[dict]) -> np.ndarray:
    """확률 저장용 행 정체(16번 합치기 정렬). 영상 소스는 클립 id, 나머지는 빈 문자열(합치기 대상 아님)."""
    out = []
    for m in meta:
        rid = clips.rep_id(m) if m.get("source") in VIDEO_TRAIN_SOURCES else ""
        out.append(f"{m.get('exercise')}|{rid}|{bool(m.get('flip'))}|{m.get('yaw')}" if rid else "")
    return np.asarray(out, dtype=str)


def save_probs(path: Path, probs: dict, split) -> None:
    arrs = {}
    keys = _row_keys(split[2])
    for ex, p in probs.items():
        rows = st._rows(split, ex)
        arrs[f"p__{ex}"] = np.asarray(p, np.float32)
        arrs[f"k__{ex}"] = keys[rows]
    tmp = path.with_name(path.stem + f".tmp{os.getpid()}.npz")
    np.savez_compressed(tmp, **arrs)
    os.replace(tmp, path)


def load_probs(path: Path) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    z = np.load(path, allow_pickle=False)
    return {k[3:]: (z[k], z["k__" + k[3:]]) for k in z.files if k.startswith("p__")}


def _val_line(tag: str, rec: dict) -> str:
    v = rec.get("val_score")
    s = "없음" if v is None else f"{v:.4f}"
    extra = f", {rec['seconds']}초" if rec.get("seconds") is not None else ""
    return f"[{tag}] val 운동 평균 AUC {s} ({rec.get('status')}{extra})"


def run_one(cdef, conf: dict, seed: int, data: dict, out: Path, cfg: dict, evals: dict, keep_probs: bool = False,
            tag: str | None = None) -> dict:
    """한 후보·설정·시드. done.json이 있으면 건너뛴다. 학습은 train·val만, evals(test·loso_test 등)는 채점해 파일에만."""
    out = Path(out)
    tag = tag or f"{cdef.dirname} seed{seed}"
    if (out / "done.json").is_file():
        d = _read(out / "done.json")
        print(f"[{tag}] 이미 끝남(done.json) — 건너뜀", flush=True)
        return {**d, "skipped_done": True}
    out.mkdir(parents=True, exist_ok=True)
    tcfg, _ = train_cfg(cdef, conf, cfg)
    cuda = _is_cuda(tcfg)
    if cuda:
        torch.cuda.reset_peak_memory_stats()
    t0 = time.time()
    tdata = {"train": data["train"], "val": data["val"]}   # 학습·선택에는 이것만
    r = train_candidate(cdef, conf, seed, tdata, out, cfg)
    rec = {"candidate": cdef.id, "name": cdef.name, "conf": conf, "seed": seed, "status": r["status"],
           "smoke": bool(cfg.get("_smoke"))}
    if r["status"] == "ok":
        vprobs = r["predict"](data["val"])
        vs = st.score(vprobs, data["val"], r["thresholds"])
        rec["val_score"] = vs["mean_any_auc"]
        _write(out / "val.json", {**rec, "mean_any_auc": vs["mean_any_auc"], "kind_f1_mean": kind_f1_mean(vs),
                                  "fit": r["info"], "thresholds": r["thresholds"], "score": vs})
        if keep_probs:
            save_probs(out / "probs_val.npz", vprobs, data["val"])
        for name, split in evals.items():
            probs = r["predict"](split)
            sc = st.score(probs, split, r["thresholds"])
            sc["kind_f1_mean"] = kind_f1_mean(sc)
            _write(out / f"{name}.json", {**rec, "split": name, **sc})
            if keep_probs:
                save_probs(out / f"probs_{name}.npz", probs, split)
    else:
        _write(out / "val.json", {**rec, "mean_any_auc": None, "reason": r.get("reason")})
    rec["seconds"] = round(time.time() - t0, 1)
    rec["vram"] = ({"peak_allocated_gib": round(torch.cuda.max_memory_allocated() / 2**30, 2),
                    "peak_reserved_gib": round(torch.cuda.max_memory_reserved() / 2**30, 2)} if cuda else None)
    info = r.get("info") or {}
    done = {k: rec.get(k) for k in ("candidate", "name", "seed", "status", "seconds", "vram", "val_score")}
    done.update(conf=conf, epochs_run=info.get("epochs_run"), best_epoch=info.get("best_epoch"),
                batch_size=info.get("batch_size"), oom_retries=info.get("oom_retries"),
                vram_cap=cfg.get("_vram_cap"))
    if rec["status"] == "ok":
        _write(out / "done.json", done)
    else:  # 건너뛴 실행(가중치·데이터·클립 없음)은 done.json을 쓰지 않아 다음 실행에서 다시 시도한다
        _write(out / "skipped.json", done)
    print(_val_line(tag, rec), flush=True)
    if not cfg.get("keep_checkpoints", False) and (out / "model.pt").exists():
        (out / "model.pt").unlink()
    r.clear()
    gc.collect()
    if cuda:
        torch.cuda.empty_cache()
    return done


# ---------------------------------------------------------------- 0번 규칙
def rule_rows(meta: list[dict]) -> list[int]:
    """규칙 입력을 만들 수 있는 행: mendeley·rehab 스쿼트(본인 녹화는 최종 관문 전용이라 여기 없다)."""
    return [i for i, m in enumerate(meta) if m.get("source") in RULE_SOURCES and m.get("exercise") == "squat"]


def _mendeley_doc(meta: dict) -> Path:
    """mendeley 로더(_squat_all)와 같은 순서로 포즈 JSON을 찾는다: 옛 이름 <stem>.json(새 폴더→옛 폴더), 없으면 새 이름."""
    from wom_ml.sources.mendeley import _find_pose
    dirs = [paths.MENDELEY_POSE_MV7, paths.MENDELEY_POSE]
    stem = Path(meta["file"]).stem
    for d in dirs:
        if (d / f"{stem}.json").exists():
            return d / f"{stem}.json"
    p = _find_pose(dirs, "squat", meta["quality"], meta["view"], stem)
    if p is None:
        raise FileNotFoundError(f"mendeley 포즈 JSON 없음: {meta['file']}")
    return p


def _mendeley_rule_sets(metas: list[dict]) -> list[dict]:
    """rules_v2.mendeley_sets와 같은 형식(halpe 26점), 포즈 JSON 위치만 영상마다 찾는다."""
    by: dict[str, list[dict]] = {}
    for m in metas:
        by.setdefault(m["file"], []).append(m)
    out = []
    for name in sorted(by):
        doc = _read(_mendeley_doc(by[name][0]))
        fr = [{"t": float(f["t"]), "kps": None if f["k"] is None or f["s"] is None else
               [[float(p[0]), float(p[1]), float(c)] for p, c in zip(f["k"], f["s"])]} for f in doc["frames"]]
        reps = [{"index": int(m["rep"]), "startT": fr[m["start"]]["t"], "bottomT": fr[m["bottom"]]["t"],
                 "endT": fr[m["end"]]["t"]} for m in sorted(by[name], key=lambda x: x["rep"])]
        out.append({"file": name, "kind": "halpe", "frames": fr, "reps": reps})
    return out


def run_rules_eval(splits: dict, out_dir: Path) -> dict:
    """0번 규칙을 분할마다 채점해 <out_dir>/<분할>.json에 쓴다(집계만). 학습 없음."""
    import zipfile

    from wom_ml import rules_v2 as rv

    out_dir = Path(out_dir)
    if (out_dir / "done.json").is_file():
        print(f"[00_rules] 이미 끝남(done.json) — 건너뜀", flush=True)
        return _read(out_dir / "done.json")
    out_dir.mkdir(parents=True, exist_ok=True)
    names = ALL_HEAD_LABELS["squat"]
    inputs, rows_of = {}, {}
    for name, split in splits.items():
        X, Y, meta = split
        rows = [i for i in rule_rows(meta) if meta[i].get("scorable", True)]
        rows_of[name] = rows
        if not rows:
            continue
        mend = [meta[i] for i in rows if meta[i]["source"] == "mendeley"]
        reh = [meta[i] for i in rows if meta[i]["source"] == "rehab"]
        sets = _mendeley_rule_sets(mend) if mend else []
        if reh:
            with zipfile.ZipFile(paths.REHAB_RAW / "2d_joints.zip") as z:
                sets += rv.rehab_sets([types.SimpleNamespace(exercise="squat", meta=m) for m in reh], rv.rehab_loader(z))
        items = []
        for i in rows:
            m = meta[i]
            key = (m["file"], int(m["rep"])) if m["source"] == "mendeley" else (rv.rehab_set_name(m), int(m["rep"]))
            items.append((key, {c: int(Y["squat"][i, j]) for j, c in enumerate(names)}))
        inputs[name] = (sets, items)
    res_all = {}
    if inputs:
        inp, outp = out_dir / "input.json", out_dir / "output.json"
        inp.write_text(json.dumps(rv.combined_input(inputs)), encoding="utf8")
        ra._load_rules_baseline().run_node(inp, outp, bundle=out_dir / "run_rules.cjs")
        output = _read(outp)
        rv.collect(inputs, output)  # 반복 집합 일치 검사
        pred = {}
        for s in output["sets"]:
            sp, f = s["file"].split("|", 1)
            for r in s["reps"]:
                pred[(sp, f, r["index"])] = r
        for name, (sets, items) in inputs.items():
            meta = splits[name][2]
            labs = [lab for _, lab in items]
            outs = [pred[(name, *k)] for k, _ in items]
            srcs = [meta[i]["source"] for i in rows_of[name]]
            views = [f"{meta[i]['source']}/{meta[i].get('view') or meta[i].get('orientation')}" for i in rows_of[name]]

            def by(groups):
                g = np.asarray(groups)
                return {k: rv.split_metrics([labs[j] for j in np.flatnonzero(g == k)],
                                            [outs[j] for j in np.flatnonzero(g == k)]) for k in sorted(set(groups))}
            res_all[name] = {"status": "ok", "squat": rv.split_metrics(labs, outs), "by_source": by(srcs),
                             "by_view": by(views)}
        inp.unlink(missing_ok=True)  # 좌표가 든 입력은 남기지 않는다(집계만)
    for name in splits:
        res = res_all.get(name, {"status": "no_rows"})
        res["note"] = "규칙은 스쿼트(mendeley·rehab)만 채점한다. 다른 운동·소스는 '없음'. AUC는 점수가 없어 None"
        _write(out_dir / f"{name}.json", res)
    done = {"candidate": 0, "name": "rules", "status": "ok" if res_all else "no_rows",
            "splits": {k: len(v) for k, v in rows_of.items()}}
    _write(out_dir / "done.json", done)
    v = res_all.get("val", {}).get("squat", {}).get("any_error", {}) if "val" in res_all else {}
    if v:
        print(f"[00_rules] val 스쿼트 재현율 {v.get('recall')} / 정상 헛경보율 {v.get('clean_flagged_rate')}", flush=True)
    else:
        print("[00_rules] 끝(val 스쿼트 행 없음)" if "val" in splits else "[00_rules] 끝", flush=True)
    return done


# ---------------------------------------------------------------- 1단계
def rank_stage1(root: Path, cands: dict, seeds=None) -> dict:
    """1단계 순위. **val.json만 읽는다.** 설정마다 val 운동 평균 AUC의 시드 평균, 후보마다 가장 좋은 설정
    (동점이면 앞 설정), 후보는 그 값으로 내림차순(동점이면 번호순). 규칙(0번)은 순위에 넣지 않는다."""
    root = Path(root)
    ranking, skipped = [], []
    for cid, cdef in sorted(cands.items()):
        if cdef.kind == "rules":
            continue
        cdir = root / cdef.dirname
        if not cdir.is_dir():
            continue
        confs, statuses = [], set()
        for ci in range(len(cdef.grid)):
            seed_dirs = ([cdir / f"c{ci}" / f"seed{s}" for s in seeds] if seeds is not None
                         else sorted((cdir / f"c{ci}").glob("seed*")))
            vals, f1s, used = [], [], []
            for sd in seed_dirs:
                p = sd / "val.json"
                if not p.is_file():
                    continue
                v = _read(p)
                statuses.add(v.get("status"))
                if v.get("status") == "ok" and v.get("mean_any_auc") is not None:
                    vals.append(float(v["mean_any_auc"]))
                    used.append(sd.name)
                    if v.get("kind_f1_mean") is not None:
                        f1s.append(float(v["kind_f1_mean"]))
            if vals:
                confs.append({"config_index": ci, "conf": cdef.grid[ci], "val_mean": float(np.mean(vals)),
                              "val_std": float(np.std(vals)), "n_seeds": len(vals), "seeds_used": used,
                              "val_kind_f1_mean": float(np.mean(f1s)) if f1s else None})
        if confs:
            best = max(confs, key=lambda c: (c["val_mean"], -c["config_index"]))
            ranking.append({"id": cid, "name": cdef.name, "input": cdef.input, "family": cdef.family(),
                            "status": "ok", **best,
                            "configs": [{k: c[k] for k in ("config_index", "val_mean", "val_std", "n_seeds")}
                                        for c in confs]})
        else:
            skipped.append({"id": cid, "name": cdef.name, "status": ",".join(sorted(str(s) for s in statuses))
                            or "not_run"})
    ranking.sort(key=lambda e: (-e["val_mean"], e["id"]))
    for k, e in enumerate(ranking, start=1):
        e["rank"] = k
    return {"metric": "val 운동별 anyError AUC의 운동 평균(같은 가중치), 시드 평균", "ranking": ranking,
            "skipped": skipped}


def run_stage1(cfg: dict, cands: dict, ids, runs: Path, data: dict, clip_root: Path | None = None) -> dict:
    root = Path(runs) / "stage1"
    vdata = None
    for cid in ids:
        cdef = cands[cid]
        if cdef.kind == "rules":
            run_rules_eval({"val": data["val"], "test": data["test"]}, root / cdef.dirname)
            continue
        d = data
        if cdef.input == "video":
            ok, cov = video_ready(cfg, data, clip_root)
            if not ok:
                print(f"[{cdef.dirname}] 영상 클립이 부족해 건너뜀: {cov}", flush=True)
                _write(root / cdef.dirname / "skipped_clips.json", {"status": "skipped_clips_incomplete", **cov})
                continue
            vdata = vdata if vdata is not None else video_data(data, clip_root)
            d = vdata
        for ci, conf in enumerate(cdef.grid):
            for seed in cfg["seeds"]:
                run_one(cdef, conf, seed, d, root / cdef.dirname / f"c{ci}" / f"seed{seed}", cfg, {"test": d["test"]},
                        tag=f"{cdef.dirname} c{ci} seed{seed}")
    rank = rank_stage1(root, cands, cfg["seeds"])
    _write(root / "stage1_rank.json", rank)
    for e in rank["ranking"]:
        print(f"순위 {e['rank']}: {e['id']:02d} {e['name']} c{e['config_index']} val {e['val_mean']:.4f}"
              f" ± {e['val_std']:.4f} (시드 {e['n_seeds']})", flush=True)
    for e in rank["skipped"]:
        print(f"순위 없음: {e['id']:02d} {e['name']} ({e['status']})", flush=True)
    return rank


# ---------------------------------------------------------------- AttentiveSkel 결정(브리프 Step 7)
def decide_attn(numbers: dict) -> bool:
    """두 후보 모두에서 포함 쪽 val 평균이 제외 쪽보다 낮으면 False(제외), 아니면 True(포함)."""
    harmful = all(n["include"]["mean"] is not None and n["exclude"]["mean"] is not None
                  and n["include"]["mean"] < n["exclude"]["mean"] for n in numbers.values())
    return not (harmful and numbers)


def run_attn_decision(cfg: dict, cands: dict, runs: Path, reps) -> dict:
    acfg = cfg.get("attn_decision", {})
    exs = list(acfg.get("exercises", ["squat", "deadlift"]))
    seed = cfg["seeds"][0]
    datas = {"include": prepare_data(reps, cfg, attn_include=True), "exclude": prepare_data(reps, cfg, attn_include=False)}
    numbers = {}
    for cid in acfg.get("candidates", [2, 4]):
        cdef = cands[int(cid)]
        numbers[cdef.id] = {}
        for tag, d in datas.items():
            out = Path(runs) / "attn" / cdef.dirname / tag
            run_one(cdef, cdef.grid[0], seed, d, out, cfg, {}, tag=f"attn {cdef.dirname} {tag}")
            v = _read(out / "val.json")
            by = {ex: ((v.get("score") or {}).get("exercises", {}).get(ex) or {}).get("any_auc") for ex in exs}
            got = [x for x in by.values() if x is not None]
            numbers[cdef.id][tag] = {"by_exercise": by, "mean": float(np.mean(got)) if got else None}
    include = decide_attn(numbers)
    res = {"include": include, "exercises": exs, "seed": seed, "numbers": numbers,
           "rule": "두 후보 모두에서 AttentiveSkel 포함 쪽 val(스쿼트·데드리프트 anyError AUC 평균)이 낮으면 제외, 아니면 포함"}
    _write(Path(runs) / "attn_decision.json", res)
    for cid, n in numbers.items():
        print(f"attn {cid:02d}: 포함 val {n['include']['mean']} / 제외 val {n['exclude']['mean']}", flush=True)
    print(f"AttentiveSkel 결정: {'포함' if include else '제외'}", flush=True)
    return res


def attn_include(runs: Path, smoke: bool) -> bool:
    p = Path(runs) / "attn_decision.json"
    if p.is_file():
        return bool(_read(p)["include"])
    if smoke:
        return True
    raise FileNotFoundError(f"AttentiveSkel 결정이 없음: {p} — 먼저 --stage attn_decision 을 돌릴 것")


# ---------------------------------------------------------------- 2단계
def pick_stage2(rank: dict, cands: dict, n_joint: int = 4, n_video: int = 2) -> dict:
    """1단계 val 순위에서 관절(joint·feature·heatmap) 상위 n_joint, 영상 상위 n_video. 규칙·건너뛴 후보는 뺀다.
    16번(합치기)은 관절 1위와 영상 1위가 모두 있을 때만."""
    ok = sorted([e for e in rank.get("ranking", []) if e.get("status", "ok") == "ok" and e["id"] in cands
                 and cands[e["id"]].kind != "rules"], key=lambda e: (-e["val_mean"], e["id"]))
    joint = [e["id"] for e in ok if cands[e["id"]].family() == "joint"][:n_joint]
    video = [e["id"] for e in ok if cands[e["id"]].family() == "video"][:n_video]
    ens = {"joint": joint[0], "video": video[0]} if joint and video else None
    return {"joint": joint, "video": video, "ensemble": ens}


def loso_folds(data: dict, exercises) -> list[str]:
    """소스가 2개 이상인 운동(채점 가능한 행 기준)의 소스들."""
    folds = set()
    for ex in exercises:
        srcs = set()
        for k in ("train", "val", "test"):
            meta = data[k][2]
            srcs |= {meta[i]["source"] for i in st._rows(data[k], ex) if meta[i].get("scorable", True)}
        if len(srcs) >= 2:
            folds |= srcs
    return sorted(folds)


def _best_conf(rank: dict, cid: int) -> tuple[int, dict]:
    e = next(e for e in rank["ranking"] if e["id"] == cid)
    return int(e["config_index"]), e["conf"]


def ensemble_fold(cfg: dict, cands: dict, runs: Path, pick: dict, fold: str, d: dict) -> None:
    """16번: 관절 1위 + 영상 1위의 확률 평균(영상 클립이 있는 공통 행). 임계값은 같은 규칙으로 val(공통 행)에서."""
    j, v = cands[pick["ensemble"]["joint"]], cands[pick["ensemble"]["video"]]
    root = Path(runs) / "stage2"
    lt = d["loso_test"]
    for seed in cfg["seeds"]:
        out = root / ENSEMBLE.dirname / f"fold_{fold}" / f"seed{seed}"
        if (out / "done.json").is_file():
            continue
        dirs = [root / c.dirname / f"fold_{fold}" / f"seed{seed}" for c in (j, v)]
        if not all((x / "done.json").is_file() and (x / "probs_val.npz").is_file() for x in dirs):
            continue
        avg = {}
        for name, split in (("val", d["val"]), ("loso_test", lt)):
            pj, pv = load_probs(dirs[0] / f"probs_{name}.npz"), load_probs(dirs[1] / f"probs_{name}.npz")
            keys = _row_keys(split[2])
            common = {}
            for ex in set(pj) & set(pv):
                mj = {k: p for k, p in zip(pj[ex][1], pj[ex][0]) if k}
                mv = {k: p for k, p in zip(pv[ex][1], pv[ex][0]) if k}
                for k in set(mj) & set(mv):
                    common[k] = (mj[k] + mv[k]) / 2.0
            rows = [i for i, k in enumerate(keys) if k and k in common]
            sub = subset((None, split[1], split[2]), rows)
            sk = keys[rows]
            probs = {}
            for ex in ALL_HEAD_LABELS:
                r = st._rows(sub, ex)
                if len(r):
                    probs[ex] = np.stack([common[sk[i]] for i in r])
            avg[name] = (sub, probs)
        vsub, vprobs = avg["val"]
        th = {}
        cfgm = {**st.DEFAULT_CFG_MS}
        for ex, p in vprobs.items():
            r = st._rows(vsub, ex)
            ok = np.asarray([vsub[2][i].get("scorable", True) for i in r], bool)
            names = ALL_HEAD_LABELS[ex]
            if not ok.any():
                th[ex] = {c: tr.THRESHOLD for c in names}
                continue
            th[ex] = tr.tune_thresholds(vsub[1][ex][r][ok], p[ok], names, [vsub[2][i] for i in r[ok]],
                                        guard=st._guard(cfgm))
        rec = {"candidate": 16, "name": "ensemble", "members": pick["ensemble"], "seed": seed, "status": "ok"}
        vs = st.score(vprobs, vsub, th)
        rec["val_score"] = vs["mean_any_auc"]
        _write(out / "val.json", {**rec, "mean_any_auc": vs["mean_any_auc"], "thresholds": th, "score": vs})
        lsub, lprobs = avg["loso_test"]
        sc = st.score(lprobs, lsub, th)
        sc["kind_f1_mean"] = kind_f1_mean(sc)
        _write(out / "loso_test.json", {**rec, "split": "loso_test", **sc})
        _write(out / "done.json", {**rec, "n_rows": {k: len(a[0][2]) for k, a in avg.items()}})
        print(_val_line(f"16_ensemble fold {fold} seed{seed}", rec), flush=True)


def summarize_stage2(runs: Path, ids_dirs: list[str]) -> dict:
    """2단계 요약(파일에만): 후보·소스·시드마다 loso_test 운동별 anyError AUC, (운동, 소스) 쌍 평균의 시드 평균."""
    root = Path(runs) / "stage2"
    out = {}
    for name in ids_dirs:
        cdir = root / name
        if not cdir.is_dir():
            continue
        per_seed: dict[str, list[float]] = {}
        per_seed_video: dict[str, list[float]] = {}
        folds = {}
        for fd in sorted(cdir.glob("fold_*")):
            folds[fd.name[5:]] = {}
            for sd in sorted(fd.glob("seed*")):
                for fname, acc in (("loso_test.json", per_seed), ("loso_test_video.json", per_seed_video)):
                    p = sd / fname
                    if not p.is_file():
                        continue
                    sc = _read(p)
                    aucs = {ex: d.get("any_auc") for ex, d in (sc.get("exercises") or {}).items()}
                    folds[fd.name[5:]].setdefault(sd.name, {})[fname[:-5]] = aucs
                    acc.setdefault(sd.name, []).extend(a for a in aucs.values() if a is not None)
        def agg(acc):
            means = [float(np.mean(v)) for v in acc.values() if v]
            return {"mean": float(np.mean(means)) if means else None, "std": float(np.std(means)) if means else None,
                    "by_seed": {k: float(np.mean(v)) for k, v in acc.items() if v}}
        out[name] = {"loso": agg(per_seed), "loso_video_subset": agg(per_seed_video), "folds": folds}
    rules = {}
    for fd in sorted((root / "00_rules").glob("fold_*")):
        p = fd / "loso_test.json"
        if p.is_file():
            r = _read(p)
            ae = (r.get("squat") or {}).get("any_error") or {}
            rules[fd.name[5:]] = {"status": r.get("status"), "n": ae.get("n"), "recall": ae.get("recall"),
                                  "normal_false_alarm_rate": ae.get("clean_flagged_rate")}
    out.pop("00_rules", None)
    return {"metric": "소스 빼기 채점의 (운동, 소스) 쌍별 anyError AUC 평균, 시드 평균. 영상 후보와 16번의 loso는 "
                      "영상 클립이 있는 행이라 관절 후보의 loso_video_subset과 같은 행이다",
            "candidates": out, "rules_squat": rules}


def run_stage2(cfg: dict, cands: dict, runs: Path, reps, include_attn: bool, ids=None,
               clip_root: Path | None = None) -> dict:
    runs = Path(runs)
    rank = _read(runs / "stage1" / "stage1_rank.json")
    s2 = cfg.get("stage2", {})
    pick = pick_stage2(rank, cands, int(s2.get("n_joint", 4)), int(s2.get("n_video", 2)))
    _write(runs / "stage2" / "stage2_pick.json", {**pick, "from": "stage1_rank.json(val만)"})
    loso_ex = list(s2.get("loso_exercises", ["squat", "lunge", "pushup", "curl"]))
    if cfg.get("_exercises"):
        loso_ex = [e for e in loso_ex if e in cfg["_exercises"]]
    selected = [c for c in pick["joint"] + pick["video"] if ids is None or c in ids]
    print(f"2단계 후보: 관절 {pick['joint']}, 영상 {pick['video']}, 합치기 {pick['ensemble']}", flush=True)
    base = prepare_data(reps, cfg, attn_include=include_attn)
    folds = cfg.get("_folds") or loso_folds(base, loso_ex)
    del base
    for s in folds:
        d = prepare_data(reps, cfg, sources_out={s}, attn_include=include_attn)
        lt = restrict_exercises(d["loso_test"], loso_ex)
        d = {**d, "loso_test": lt}
        vd = None
        for cid in selected:
            cdef = cands[cid]
            ci, conf = _best_conf(rank, cid)
            if cdef.input == "video":
                if s not in VIDEO_TRAIN_SOURCES:
                    continue
                ok, cov = video_ready(cfg, d, clip_root)
                if not ok:
                    print(f"[{cdef.dirname} fold {s}] 영상 클립이 부족해 건너뜀: {cov}", flush=True)
                    continue
                vd = vd if vd is not None else video_data(d, clip_root)
                dd, evals = vd, {"loso_test": vd["loso_test"]}
            else:
                dd, evals = d, {"loso_test": lt}
                if s in VIDEO_TRAIN_SOURCES:
                    evals["loso_test_video"] = subset(lt, clip_rows(lt, clip_root))
            for seed in cfg["seeds"]:
                run_one(cdef, conf, seed, dd, runs / "stage2" / cdef.dirname / f"fold_{s}" / f"seed{seed}", cfg,
                        evals, keep_probs=True, tag=f"{cdef.dirname} fold {s} seed{seed}")
        if s in RULE_SOURCES and "squat" in loso_ex:
            run_rules_eval({"loso_test": lt}, runs / "stage2" / "00_rules" / f"fold_{s}")
        if pick["ensemble"] and s in VIDEO_TRAIN_SOURCES:
            ensemble_fold(cfg, cands, runs, {**pick}, s, {**d, "loso_test": vd["loso_test"] if vd else
                                                          video_split(lt, clip_root)})
        del d, vd
        gc.collect()
    names = [cands[c].dirname for c in selected] + ["00_rules", ENSEMBLE.dirname]
    summ = summarize_stage2(runs, names)
    _write(runs / "stage2" / "stage2_summary.json", summ)
    print("2단계 요약을 stage2_summary.json에 썼다(점수는 파일에만)", flush=True)
    return summ


# ---------------------------------------------------------------- 스모크 메모리 측정(19개 머리)
def measure_heads_memory(cands: dict, ids, out: Path) -> dict:
    """9·10·11번을 19개 운동 머리 전부로 만들어 운동마다 학습 한 스텝 → 최대 할당 메모리(컨트롤러 결정 5)."""
    res = {}
    heads = {ex: len(c) for ex, c in ALL_HEAD_LABELS.items()}
    for cid in [c for c in ids if c in (9, 10, 11)]:
        cdef = cands[cid]
        for ci, conf in enumerate(cdef.grid):
            tcfg, _ = train_cfg(cdef, conf, {"train": {}})
            bs = int(tcfg.get("batch_size", 16))
            amp = bool(tcfg.get("amp"))
            gc.collect()
            torch.cuda.empty_cache()
            torch.cuda.reset_peak_memory_stats()
            key = f"{cdef.dirname}/c{ci}"
            try:
                m = cdef.build(heads, conf).cuda()
            except FileNotFoundError as e:
                res[key] = {"status": "skipped_no_weights", "reason": str(e).splitlines()[0]}
                continue
            groups = m.param_groups(float(conf.get("lr", 1e-3)))
            opt = torch.optim.AdamW(groups)
            sc = torch.amp.GradScaler("cuda", enabled=amp)
            m.train()
            try:
                for ex in heads:
                    x = torch.randn(bs, 64, 17, 3, device="cuda")
                    opt.zero_grad(set_to_none=True)
                    with torch.autocast("cuda", torch.float16, enabled=amp):
                        loss = m(x, ex).float().mean()
                    sc.scale(loss).backward()
                    sc.step(opt)
                    sc.update()
                res[key] = {"status": "ok", "batch_size": bs, "amp": amp, "freeze": cd.conf_freeze(cdef, conf),
                            "head_hidden": conf.get("head_hidden"),
                            "peak_allocated_gib": round(torch.cuda.max_memory_allocated() / 2**30, 2)}
            except torch.OutOfMemoryError:
                res[key] = {"status": "oom", "batch_size": bs, "amp": amp}
            del m, opt
            gc.collect()
            torch.cuda.empty_cache()
            print(f"메모리 {key}: {res[key]}", flush=True)
    _write(out, res)
    return res


# ---------------------------------------------------------------- 실행
def _print_plan(stage: str, cfg: dict, cands: dict, ids, runs: Path) -> None:
    print(f"단계 {stage}, 시드 {cfg['seeds']}, 결과 폴더 {runs}" + (" [smoke]" if cfg.get("_smoke") else ""))
    n = 0
    for cid in ids:
        c = cands[cid]
        if c.kind == "rules":
            print(f"  {c.dirname}: 규칙(학습 없음, mendeley·rehab 스쿼트만)")
            continue
        k = len(c.grid) * len(cfg["seeds"])
        n += k
        print(f"  {c.dirname}: 입력 {c.input}, 설정 {len(c.grid)}개 x 시드 {len(cfg['seeds'])} = {k}회")
    print(f"  학습 합계 {n}회")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="모델 선정 1·2단계 실행기")
    ap.add_argument("--stage", required=True, choices=STAGES)
    ap.add_argument("--candidates", default=None, help="쉼표로 구분한 후보 번호(기본: 전부)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--config", default=None)
    ap.add_argument("--runs", default=None, help="결과 폴더(기본: 설정의 runs_dir, 스모크는 runs/ms_smoke)")
    a = ap.parse_args(argv)
    cfg = load_config(Path(a.config) if a.config else None)
    cands = full_cands = cd.load_candidates(cfg)
    if a.smoke:
        cfg, cands = apply_smoke(cfg, cands)
    runs = resolve_runs(cfg, a.smoke, a.runs)
    ids = sorted(cands) if a.candidates is None else [int(x) for x in a.candidates.split(",") if x.strip()]
    unknown = [i for i in ids if i not in cands]
    if unknown:
        raise ValueError(f"모르는 후보 번호: {unknown}")
    if a.stage in LATER_STAGES:
        print(f"{a.stage} 단계는 다음 Task(20~22)에서 만든다")
        return 2
    if a.dry_run:
        _print_plan(a.stage, cfg, cands, ids, runs)
        return 0
    runs.mkdir(parents=True, exist_ok=True)
    if torch.cuda.is_available():
        cfg["_vram_cap"] = ra.set_vram_cap(cfg)  # R17
        print(f"VRAM 상한 {cfg['_vram_cap']['cap_gib']}GiB (남은 {cfg['_vram_cap']['free_gib']}GiB - 여유 "
              f"{cfg['_vram_cap']['margin_gib']}GiB)", flush=True)
    reps = data_ms.load_all_ms()[0]
    if a.stage == "attn_decision":
        run_attn_decision(cfg, cands, runs, reps)
        return 0
    inc = attn_include(runs, bool(cfg.get("_smoke")))
    print(f"AttentiveSkel {'포함' if inc else '제외'}(attn_decision)", flush=True)
    if a.stage == "stage1":
        if cfg.get("_smoke") and torch.cuda.is_available():
            measure_heads_memory(full_cands, ids, runs / "mem_probe_19heads.json")  # 스모크도 모든 설정을 잰다
        data = prepare_data(reps, cfg, attn_include=inc)
        run_stage1(cfg, cands, ids, runs, data)
        return 0
    run_stage2(cfg, cands, runs, reps, inc, None if a.candidates is None else ids)
    return 0


if __name__ == "__main__":
    sys.exit(main())
