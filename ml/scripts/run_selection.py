"""모델 선정 비교 실행기(설계 6.2~6.7절, Task 19~21): AttentiveSkel 결정 → 1단계 → 2단계 → 제대로 학습 → 최종 관문.

실행(ml 폴더에서): python scripts/run_selection.py --stage {attn_decision,stage1,stage2,aux,full_pick,full_train,final}
                    [--candidates 1,2,...] [--dry-run] [--smoke] [--allow-incomplete]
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
- aux(설계 6.4, Task 20): 2단계 후보(stage2_pick.json)의 흔들림 판정 바뀜 비율·추출 실패율·ONNX 처리 시간, 관절 후보의 참고 평가(사진).
  1단계는 keep_checkpoints=false라 model.pt가 없으므로 **1단계 최고 설정·첫 시드로 다시 학습**한다(순위와 같은 train·val).
  입력은 `--aux-prepare`가 만든 계획과 extract_pose.py 결과(data/interim/pose_aux). → runs/ms/aux_eval/{<후보>/aux_result.json, aux_summary.json,
  reference.json, exercise_map.json, failure.json}. 순위·선정에는 쓰지 않는다.
- full_pick(설계 6.7 (2), Task 21): 2단계 상위 3개(loso 평균) + 과소평가 후보 최대 2개((a) 1단계 best_epoch >=
  max_epochs - patience, (b) 1단계 val >= 상위 3개 중 1단계 val 최저 - 0.05, (c) val 높은 순, 관절·영상 구분 없음).
  1단계는 val만 읽는다. 2단계 미완료면 멈춘다(--allow-incomplete만 예외). → runs/ms/full_pick.json(후보별 뽑힌 이유).
- full_train(설계 6.7 (3)): full_pick 후보만 profile full(설정 4개 x 시드 3개, epoch 공통 규칙)로 1단계와 같은 run_one
  → runs/ms/full/select, full_rank.json(val + 부트스트랩 구간). 그다음 고른 설정·best_epoch로 train+val+test 다시 학습
  (임계값은 같은 시드의 val 값) → runs/ms/full/refit/<후보>/seed<k>/{model.pt|fit.pkl, refit.json, done.json}.
- final(설계 6.5·6.7 (4)): full_train이 끝난 후보 전부와 규칙을 final(운동별·소스별·Mendeley 시점별)·test_own·
  test_own2로 **한 번만** 채점. 추천은 채점 전에 full val(6.6 부트스트랩 동률 → 처리 시간)로 정한다.
  runs/ms/final/LOCK이 있으면 거부(사람이 지워야 함). S23 처리 시간은 final/s23_latency.json이 없으면 "미측정".
- report: 다음 Task(22)에서 만든다.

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
import shutil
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
from wom_ml.sources import ALL_HEAD_LABELS, ANY  # noqa: E402

CONFIG = cd.CONFIG
STAGES = ("attn_decision", "stage1", "stage2", "aux", "full_pick", "full_train", "final", "report")
RULE_SOURCES = ("mendeley", "rehab")          # rules_v2가 입력을 만들 수 있는 학습 데이터 소스(스쿼트)
VIDEO_TRAIN_SOURCES = tuple(s for s in clips.VIDEO_SOURCES if s not in ("own", "own2"))
EVAL_KEYS_FORBIDDEN = ("final", "test_own", "test_own2")
FINAL_OWN_VIDEO_SOURCES = ("own2",)   # 최종 관문 전용: 영상 후보를 채점할 본인 녹화(own은 원본 영상이 없다, 설계 6.7 보충)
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


def load_config(path: Path | None = None, profile: str | None = None) -> dict:
    """yaml을 읽고 프로필(기본은 yaml의 profile, 빠른 선별 — 사용자 결정 2026-11-27)을 적용한다.
    profile을 주면 yaml 값 대신 그 프로필(full_pick은 screening, full_train·final은 full을 강제한다)."""
    cfg = yaml.safe_load(Path(path or CONFIG).read_text(encoding="utf8"))
    if profile is not None:
        cfg["profile"] = profile
    if "profiles" in cfg:
        cfg = cd.apply_profile(cfg)
    validate(cfg)
    return cfg


def resolve_runs(cfg: dict, smoke: bool, override: str | None = None) -> Path:
    if override:
        return Path(override).resolve()   # node 규칙 실행이 다른 작업 폴더에서 돌아 상대 경로가 어긋나지 않게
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
    cands = {k: dataclasses.replace(c, grid=c.grid[:1], grid_ids=tuple(c.grid_ids[:1])) for k, c in cands.items()}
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


def clip_rows(split, root: Path | None = None, sources=VIDEO_TRAIN_SOURCES) -> list[int]:
    """영상 클립이 있는 행. 기본은 학습용 영상 소스(본인 녹화 제외)이고, 최종 관문만 sources=FINAL_OWN_VIDEO_SOURCES로
    본인 녹화 2(own2)의 클립 행을 쓴다. 클립이 아직 없으면 그 행은 빠진다."""
    src = frozenset(sources)
    return [i for i, m in enumerate(split[2])
            if m.get("source") in src and clips.clip_path(m, root).exists()]


def video_split(split, root: Path | None = None, sources=VIDEO_TRAIN_SOURCES):
    rows = clip_rows(split, root, sources)
    X, Y, meta = subset((None, split[1], split[2]), rows)
    return (LazyClips(meta, root), Y, meta)


def video_data(data: dict, root: Path | None = None) -> dict:
    return {k: video_split(v, root) for k, v in data.items()}


def clip_coverage(data: dict, root: Path | None = None) -> dict:
    """영상 소스(본인 녹화 제외)마다 행 중 클립이 있는 비율. 클립 생성이 끝나기 전에 영상 후보가 일부 데이터로
    조용히 학습되지 않게 실행기가 검사한다(설정 min_clip_coverage). → {소스: {rows, with_clip, coverage}}."""
    out: dict[str, dict] = {}
    for split in data.values():
        meta = split[2]
        have = set(clip_rows(split, root))
        for i, m in enumerate(meta):
            src = m.get("source")
            if src not in VIDEO_TRAIN_SOURCES:
                continue
            d = out.setdefault(src, {"rows": 0, "with_clip": 0})
            d["rows"] += 1
            d["with_clip"] += int(i in have)
    for d in out.values():
        d["coverage"] = d["with_clip"] / d["rows"] if d["rows"] else 0.0
    return out


def video_ready(cfg: dict, data: dict, root: Path | None = None) -> tuple[bool, dict]:
    """소스마다 커버리지 >= min_clip_coverage(행이 없는 소스는 따로 따지지 않음)이고 클립이 하나라도 있어야 준비됨."""
    by = clip_coverage(data, root)
    need = 0.0 if cfg.get("_smoke") else float(cfg.get("min_clip_coverage", 0.95))
    low = sorted(s for s, d in by.items() if d["rows"] and d["coverage"] < need)
    total = sum(d["with_clip"] for d in by.values())
    ok = not low and total > 0
    return ok, {"by_source": by, "required": need, "below": low, "rows_with_clip": total,
                "rows_video_sources": sum(d["rows"] for d in by.values())}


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
    """공통 train → 후보 train → 프로필 epoch 규칙(학습 방식 묶음별) → 설정의 학습 키 → (스모크) 강제값.
    → (fit_multi cfg, OOM 대체 배치)."""
    rule = (cfg.get("_epoch_rule") or {}).get(cd.epoch_category(cdef, conf)) or {}
    t = {**cfg.get("train", {}), **cdef.train, **rule, **cd.train_kwargs(conf), **cfg.get("_force_train", {})}
    fb = t.pop("oom_fallback_batch", None)
    return t, fb


def split_sha16() -> str:
    """고정 분할 파일(paths.SPLIT_MS_JSON) 내용의 sha256 앞 16자. 없으면 "missing"."""
    p = Path(paths.SPLIT_MS_JSON)
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16] if p.is_file() else "missing"


def run_hash(cdef, conf: dict, cfg: dict) -> str:
    """실행 정체 해시: 후보·설정·실효 학습 설정·AttentiveSkel 결정·balance_sources·프로필·data_seed·스모크.
    이어받기 때 이 값이 다르면 설정이 바뀐 것이라 섞지 않고 멈춘다(리뷰 Important 1)."""
    tcfg, fb = train_cfg(cdef, conf, cfg) if getattr(cdef, "kind", None) != "rules" else ({}, None)
    tcfg = {k: v for k, v in tcfg.items() if k not in ("device", "param_groups") and not callable(v)}
    doc = {"candidate": cdef.id, "name": cdef.name, "conf": conf, "train": tcfg, "oom_fallback_batch": fb,
           "attn_include": cfg.get("_attn_include"), "balance_sources": bool(cfg.get("balance_sources")),
           "profile": cfg.get("profile"), "data_seed": cfg.get("data_seed", 0), "smoke": bool(cfg.get("_smoke")),
           "limits": cfg.get("_limits"), "exercises": cfg.get("_exercises"),
           "split_sha": split_sha16(),                                   # 고정 분할 파일 내용(재검토 B)
           "clip_root": str(Path(cfg.get("_clip_root") or paths.DATA_INTERIM / "clips").resolve())}
    return hashlib.sha256(json.dumps(doc, sort_keys=True, default=_np_default).encode("utf8")).hexdigest()[:16]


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
        return {"status": "ok", "predict": predict, "thresholds": res["thresholds"], "info": info,
                "export_model": None, "freeze": None, "feature_res": res}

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
        return {"status": "ok", "predict": predict, "thresholds": info["thresholds"], "info": _fit_info(info),
                "export_model": model.model, "freeze": "probe"}   # 몸통 + 학습된 머리 = 전체 모델

    pool = [first]

    def make():
        return pool.pop() if pool else build()
    if freeze == "full" and hasattr(first, "param_groups"):
        lr = float(tcfg.get("lr", st.DEFAULT_CFG_MS["lr"]))
        tcfg = {**tcfg, "param_groups": lambda m: m.param_groups(lr)}
    model, info = st.fit_multi_oom(make, tdata, tcfg, seed, out, sw, fb)
    return {"status": "ok", "predict": lambda split: _predict_model(model, split, info["exercises"], tcfg),
            "thresholds": info["thresholds"], "info": _fit_info(info), "export_model": model, "freeze": freeze}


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
    h = run_hash(cdef, conf, cfg)
    if (out / "done.json").is_file():
        d = _read(out / "done.json")
        if d.get("run_hash") != h:
            raise ValueError(f"[{tag}] 이미 끝난 실행의 설정 해시({d.get('run_hash')})가 지금 설정({h})과 다름 — "
                             f"설정이 바뀌었으면 그 폴더({out})를 지우고 다시 돌릴 것")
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
           "smoke": bool(cfg.get("_smoke")), "run_hash": h, "profile": cfg.get("profile"),
           "attn_include": cfg.get("_attn_include"), "balance_sources": bool(cfg.get("balance_sources"))}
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
    done = {k: rec.get(k) for k in ("candidate", "name", "seed", "status", "seconds", "vram", "val_score",
                                    "run_hash", "profile", "attn_include", "balance_sources")}
    done.update(conf=conf, epochs_run=info.get("epochs_run"), best_epoch=info.get("best_epoch"),
                batch_size=info.get("batch_size"), oom_retries=info.get("oom_retries"),
                vram_cap=cfg.get("_vram_cap"))
    if rec["status"] == "ok":
        _write(out / "done.json", done)
        (out / "skipped.json").unlink(missing_ok=True)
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


def run_rules_eval(splits: dict, out_dir: Path, rows_out: dict | None = None, force: bool = False) -> dict:
    """0번 규칙을 분할마다 채점해 <out_dir>/<분할>.json에 쓴다(집계만). 학습 없음.
    rows_out(dict)을 주면 분할마다 반복별 [(규칙 키, 정답 라벨, 규칙 출력)]을 메모리로만 돌려준다(파일에 쓰지 않음) —
    최종 관문이 후보가 채점된 같은 행으로 규칙 점수를 다시 집계할 때 쓴다. force면 done.json이 있어도 다시 채점한다."""
    import zipfile

    from wom_ml import rules_v2 as rv

    out_dir = Path(out_dir)
    if (out_dir / "done.json").is_file() and not force:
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
            if rows_out is not None:
                rows_out[name] = [(tuple(k), lab, o) for (k, lab), o in zip(items, outs)]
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
PERMANENT_SKIPS = ("skipped_no_weights", "skipped_no_dep")   # 다시 돌려도 바뀌지 않는 건너뜀


def _skip_reason(cdir: Path, run_dir: Path) -> tuple[str, bool] | None:
    """건너뛴 실행의 (이유, 영구 여부). 가중치·의존성 없음만 영구(skipped)이고, 클립 부족·데이터 없음은 일시적이라
    미완료(missing)로 센다(재검토 A: 클립이 덜 만들어진 영상 후보 없이 2단계가 진행되지 않게)."""
    if (run_dir / "skipped.json").is_file():
        d = _read(run_dir / "skipped.json")
        v = _read(run_dir / "val.json") if (run_dir / "val.json").is_file() else {}
        return f"{d.get('status')}: {v.get('reason') or ''}".strip(": "), d.get("status") in PERMANENT_SKIPS
    if (cdir / "skipped_clips.json").is_file():
        d = _read(cdir / "skipped_clips.json")
        return f"{d.get('status')}: 클립 부족 소스 {d.get('below')}", False
    return None


def rank_stage1(root: Path, cands: dict, seeds=None, cfg: dict | None = None) -> dict:
    """1단계 순위. **done.json(ok)이 있는 실행의 val.json만 읽는다**(test는 순위에 쓰지 않는다).
    설정마다 val 운동 평균 AUC의 시드 평균, 후보마다 가장 좋은 설정(동점이면 앞 설정), 후보는 그 값으로 내림차순.
    검증: val.json의 conf가 지금 설정과 같고 val.json·done.json의 run_hash가 같아야 한다. cfg를 주면 지금 설정으로
    계산한 해시와도 같아야 한다(다르면 ValueError — 바뀐 설정의 결과를 섞지 않는다).
    완료 표시: 후보마다 missing(아직 안 끝난 설정·시드)·skipped(가중치·클립 없음 등, 이유와 함께).
    규칙(0번)은 순위에 넣지 않는다. 영상 후보는 val의 영상 클립 있는 부분집합이라 관절 후보와 값을 직접 비교하지 않는다."""
    root = Path(root)
    ranking, skipped, incomplete = [], [], []
    for cid, cdef in sorted(cands.items()):
        if cdef.kind == "rules":
            continue
        cdir = root / cdef.dirname
        confs, missing, skips = [], [], []
        for k, gid in enumerate(cdef.conf_ids()):
            conf = cdef.grid[k]
            seed_list = seeds if seeds is not None else sorted(
                int(p.name[4:]) for p in (cdir / f"c{gid}").glob("seed*"))
            vals, f1s, used, epochs = [], [], [], []
            for sd_seed in seed_list:
                sd = cdir / f"c{gid}" / f"seed{sd_seed}"
                done_p, val_p = sd / "done.json", sd / "val.json"
                if not (done_p.is_file() and _read(done_p).get("status") == "ok"):
                    why = _skip_reason(cdir, sd)
                    item = {"config_index": gid, "seed": sd_seed, **({"reason": why[0]} if why else {})}
                    (skips if why and why[1] else missing).append(item)
                    continue
                done, v = _read(done_p), _read(val_p)
                if v.get("conf") != conf:
                    raise ValueError(f"{sd}: val.json 설정 {v.get('conf')}이 지금 설정 {conf}와 다름")
                if v.get("run_hash") != done.get("run_hash"):
                    raise ValueError(f"{sd}: val.json과 done.json의 실행 해시가 다름")
                if cfg is not None and done.get("run_hash") != run_hash(cdef, conf, cfg):
                    raise ValueError(f"{sd}: 끝난 실행의 해시가 지금 설정의 해시와 다름 — 설정이 바뀜(폴더를 지우고 다시)")
                vals.append(float(v["mean_any_auc"]))
                used.append(sd.name)
                epochs.append(done.get("best_epoch"))   # 설계 6.7 (2)(a) 상한 걸림 판정(특징 모델은 None)
                if v.get("kind_f1_mean") is not None:
                    f1s.append(float(v["kind_f1_mean"]))
            if vals:
                confs.append({"config_index": gid, "conf": conf, "val_mean": float(np.mean(vals)),
                              "val_std": float(np.std(vals)), "n_seeds": len(vals), "seeds_used": used,
                              "best_epochs": epochs,
                              "val_kind_f1_mean": float(np.mean(f1s)) if f1s else None})
        extra = {"complete": not missing, "missing": missing, "skipped_runs": skips}
        if not missing and not skips and not confs:
            extra["complete"] = False
        if confs:
            best = max(confs, key=lambda c: (c["val_mean"], -c["config_index"]))
            e = {"id": cid, "name": cdef.name, "input": cdef.input, "family": cdef.family(), "status": "ok",
                 **best, "configs": [{k: c[k] for k in ("config_index", "val_mean", "val_std", "n_seeds")}
                                     for c in confs], **extra}
            if cdef.family() == "video":
                e["comparable_with_joint"] = False
                e["note"] = "영상 후보의 val은 영상 클립이 있는 행(부분집합)이라 관절 후보 값과 직접 비교하지 않는다"
            ranking.append(e)
        elif skips and not missing:
            skipped.append({"id": cid, "name": cdef.name, "status": "skipped",
                            "reasons": sorted({s["reason"] for s in skips}), **extra})
        if missing:
            incomplete.append({"id": cid, "name": cdef.name, "missing": missing})
    ranking.sort(key=lambda e: (-e["val_mean"], e["id"]))
    for k, e in enumerate(ranking, start=1):
        e["rank"] = k
    return {"metric": "val 운동별 anyError AUC의 운동 평균(같은 가중치), 시드 평균. 관절과 영상은 묶음 안에서만 비교",
            "profile": None if cfg is None else cfg.get("profile"),
            "ranking": ranking, "skipped": skipped, "incomplete": incomplete, "complete": not incomplete}


def run_stage1(cfg: dict, cands: dict, ids, runs: Path, data: dict, clip_root: Path | None = None) -> dict:
    root = Path(runs) / "stage1"
    if clip_root is not None:
        cfg = {**cfg, "_clip_root": clip_root}   # 실행 해시에 클립 루트가 들어간다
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
                print(f"[{cdef.dirname}] 영상 클립이 부족해 건너뜀: 부족한 소스 {cov['below']}", flush=True)
                _write(root / cdef.dirname / "skipped_clips.json", {"status": "skipped_clips_incomplete", **cov})
                continue
            (root / cdef.dirname / "skipped_clips.json").unlink(missing_ok=True)
            vdata = vdata if vdata is not None else video_data(data, clip_root)
            d = vdata
        for k, gid in enumerate(cdef.conf_ids()):
            for seed in cfg["seeds"]:
                run_one(cdef, cdef.grid[k], seed, d, root / cdef.dirname / f"c{gid}" / f"seed{seed}", cfg,
                        {"test": d["test"]}, tag=f"{cdef.dirname} c{gid} seed{seed}")
    rank = rank_stage1(root, cands, cfg["seeds"], cfg)
    _write(root / "stage1_rank.json", rank)
    for e in rank["ranking"]:
        print(f"순위 {e['rank']}: {e['id']:02d} {e['name']} [{e['family']}] c{e['config_index']} val {e['val_mean']:.4f}"
              f" ± {e['val_std']:.4f} (시드 {e['n_seeds']})", flush=True)
    for e in rank["skipped"]:
        print(f"순위 없음: {e['id']:02d} {e['name']} ({'; '.join(e['reasons'])})", flush=True)
    for e in rank["incomplete"]:
        print(f"미완료: {e['id']:02d} {e['name']} {len(e['missing'])}회 남음", flush=True)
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
            run_one(cdef, cdef.grid[0], seed, d, out, {**cfg, "_attn_include": tag == "include"}, {},
                    tag=f"attn {cdef.dirname} {tag}")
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


def _best_conf(rank: dict, cid: int, cdef=None) -> tuple[int, dict]:
    """순위의 가장 좋은 설정(원래 설정 번호, 설정). cdef를 주면 지금 설정 표에 그 번호·값이 그대로 있는지 검사."""
    e = next(e for e in rank["ranking"] if e["id"] == cid)
    gid, conf = int(e["config_index"]), e["conf"]
    if cdef is not None:
        ids = cdef.conf_ids()
        if gid not in ids or cdef.grid[ids.index(gid)] != conf:
            raise ValueError(f"후보 {cid}: 순위의 설정 c{gid} {conf}가 지금 설정 표와 다름")
    return gid, conf


def stage1_complete_check(rank: dict, allow_incomplete: bool) -> None:
    """2단계 시작 전 검사(리뷰 Important 2): 규칙이 아닌 모든 후보 x 설정 x 시드가 ok(또는 이유 있는 skipped)여야 한다.
    빠진 것이 있으면 ValueError. --allow-incomplete일 때만 진행하고 순위 파일에 표시한다."""
    if rank.get("incomplete") and not allow_incomplete:
        raise ValueError("1단계가 끝나지 않음: " + ", ".join(f"{e['id']:02d} {e['name']} {len(e['missing'])}회"
                                                     for e in rank["incomplete"])
                         + " — 다 돌리거나 --allow-incomplete로 명시할 것")


def ensemble_fold(cfg: dict, cands: dict, runs: Path, pick: dict, fold: str, d: dict) -> None:
    """16번: 관절 1위 + 영상 1위의 확률 평균(영상 클립이 있는 공통 행). 임계값은 같은 규칙으로 val(공통 행)에서."""
    j, v = cands[pick["ensemble"]["joint"]], cands[pick["ensemble"]["video"]]
    root = Path(runs) / "stage2"
    lt = d["loso_test"]
    for seed in cfg["seeds"]:
        out = root / ENSEMBLE.dirname / f"fold_{fold}" / f"seed{seed}"
        dirs = [root / c.dirname / f"fold_{fold}" / f"seed{seed}" for c in (j, v)]
        ready = all((x / "done.json").is_file() and (x / "probs_val.npz").is_file() for x in dirs)
        members = {c.dirname: (_read(x / "done.json").get("run_hash") if (x / "done.json").is_file() else None)
                   for c, x in zip((j, v), dirs)}
        if (out / "done.json").is_file():
            old = _read(out / "done.json").get("member_hashes")
            if old != members:
                raise ValueError(f"16번 {out}: 구성 후보 실행 해시 {old}가 지금 {members}와 다름 — 폴더를 지우고 다시")
            continue
        if not ready:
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
        rec = {"candidate": 16, "name": "ensemble", "members": pick["ensemble"], "seed": seed, "status": "ok",
               "member_hashes": members}
        vs = st.score(vprobs, vsub, th)
        rec["val_score"] = vs["mean_any_auc"]
        _write(out / "val.json", {**rec, "mean_any_auc": vs["mean_any_auc"], "thresholds": th, "score": vs})
        lsub, lprobs = avg["loso_test"]
        sc = st.score(lprobs, lsub, th)
        sc["kind_f1_mean"] = kind_f1_mean(sc)
        _write(out / "loso_test.json", {**rec, "split": "loso_test", **sc})
        _write(out / "done.json", {**rec, "n_rows": {k: len(a[0][2]) for k, a in avg.items()}})
        print(_val_line(f"16_ensemble fold {fold} seed{seed}", rec), flush=True)


def _common_rows(cdir: Path, family: str | None) -> dict:
    """공통 행(영상 클립이 있는 행) fold별 주 지표(운동 평균 anyError AUC): 관절은 loso_test_video.json, 영상·16번은
    loso_test.json(이미 클립 행). fold마다 시드 평균, 그 fold 평균의 평균(설계 6.7 보충, 2단계 상위 3개 정렬용)."""
    if family is None:
        return {"folds": [], "by_fold": {}, "mean": None, "source": None}
    fname = "loso_test_video.json" if family == "joint" else "loso_test.json"
    by_fold = {}
    for fd in sorted(Path(cdir).glob("fold_*")):
        seeds = {}
        for sd in sorted(fd.glob("seed*")):
            p = sd / fname
            if p.is_file():
                v = _read(p).get("mean_any_auc")
                if v is not None:
                    seeds[sd.name] = float(v)
        if seeds:
            by_fold[fd.name[5:]] = {"mean": float(np.mean(list(seeds.values()))), "by_seed": seeds}
    return {"folds": sorted(by_fold), "by_fold": by_fold, "source": fname,
            "mean": float(np.mean([d["mean"] for d in by_fold.values()])) if by_fold else None}


def summarize_stage2(runs: Path, ids_dirs: list[str], families: dict | None = None) -> dict:
    """2단계 요약(파일에만): 후보·소스·시드마다 loso_test 운동별 anyError AUC, (운동, 소스) 쌍 평균의 시드 평균.
    families({폴더 이름: joint|video|ensemble})를 주면 공통 행 fold 평균(common_rows)도 쓴다. 파일에서 다시 계산하므로
    이미 끝난 실행도 2단계를 다시 돌리면(끝난 것은 건너뜀) 요약만 새로 쓴다."""
    root = Path(runs) / "stage2"
    out = {}
    families = families or {}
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
        out[name] = {"loso": agg(per_seed), "loso_video_subset": agg(per_seed_video), "folds": folds,
                     "common_rows": _common_rows(cdir, families.get(name))}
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
               clip_root: Path | None = None, allow_incomplete: bool = False) -> dict:
    runs = Path(runs)
    if clip_root is not None:
        cfg = {**cfg, "_clip_root": clip_root}
    rank = rank_stage1(runs / "stage1", cands, cfg["seeds"], cfg)   # 파일 대신 지금 다시 계산·검증
    rank["allow_incomplete_used"] = bool(rank["incomplete"]) and allow_incomplete
    stage1_complete_check(rank, allow_incomplete)
    _write(runs / "stage1" / "stage1_rank.json", rank)
    s2 = cfg.get("stage2", {})
    pick = pick_stage2(rank, cands, int(s2.get("n_joint", 4)), int(s2.get("n_video", 2)))
    loso_ex = list(s2.get("loso_exercises", ["squat", "lunge", "pushup", "curl"]))
    if cfg.get("_exercises"):
        loso_ex = [e for e in loso_ex if e in cfg["_exercises"]]
    selected = [c for c in pick["joint"] + pick["video"] if ids is None or c in ids]
    print(f"2단계 후보: 관절 {pick['joint']}, 영상 {pick['video']}, 합치기 {pick['ensemble']}", flush=True)
    base = prepare_data(reps, cfg, attn_include=include_attn)
    folds = cfg.get("_folds") or loso_folds(base, loso_ex)
    del base
    # folds는 full_pick의 2단계 완료 검사가 쓴다(관절 후보는 모든 fold, 영상 후보는 영상 소스 fold)
    _write(runs / "stage2" / "stage2_pick.json", {**pick, "from": "stage1_rank.json(val만)", "folds": list(folds),
                                                   "stage1_complete": rank["complete"],
                                                   "stage1_incomplete": rank["incomplete"],
                                                   "stage1_skipped": rank["skipped"]})
    for s in folds:
        d = prepare_data(reps, cfg, sources_out={s}, attn_include=include_attn)
        lt = restrict_exercises(d["loso_test"], loso_ex)
        d = {**d, "loso_test": lt}
        vd = None
        for cid in selected:
            cdef = cands[cid]
            ci, conf = _best_conf(rank, cid, cdef)
            if cdef.input == "video":
                if s not in VIDEO_TRAIN_SOURCES:
                    continue
                ok, cov = video_ready(cfg, d, clip_root)   # 소스마다(빠진 소스 s는 loso_test 행으로) 검사
                if not ok:
                    print(f"[{cdef.dirname} fold {s}] 영상 클립이 부족해 건너뜀: 부족한 소스 {cov['below']}", flush=True)
                    _write(runs / "stage2" / cdef.dirname / f"fold_{s}" / "skipped_clips.json",
                           {"status": "skipped_clips_incomplete", **cov})
                    continue
                (runs / "stage2" / cdef.dirname / f"fold_{s}" / "skipped_clips.json").unlink(missing_ok=True)
                vd = vd if vd is not None else video_data(d, clip_root)
                dd, evals = vd, {"loso_test": vd["loso_test"]}
            else:
                dd, evals = d, {"loso_test": lt}
                if s in VIDEO_TRAIN_SOURCES:   # 같은 행 비교는 그 fold의 loso 행 커버리지가 충분할 때만
                    ok_l, cov_l = video_ready(cfg, {"loso_test": lt}, clip_root)
                    if ok_l:
                        evals["loso_test_video"] = subset(lt, clip_rows(lt, clip_root))
                    else:
                        print(f"[{cdef.dirname} fold {s}] loso 행 클립 부족 — 같은 행 비교 생략", flush=True)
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
    fam = {**{cands[c].dirname: cands[c].family() for c in selected}, ENSEMBLE.dirname: "ensemble"}
    summ = summarize_stage2(runs, names, fam)
    _write(runs / "stage2" / "stage2_summary.json", summ)
    print("2단계 요약을 stage2_summary.json에 썼다(점수는 파일에만)", flush=True)
    return summ



# ---------------------------------------------------------------- 보조 평가(aux, Task 20)
AUX_POSE = paths.DATA_INTERIM / "pose_aux"
AUX_CLIPS = paths.DATA_INTERIM / "clips_aux"
KAGGLE = paths.DATA_RAW / "kaggle"
AUX_SEGMENTS = "segments"
FLIP_KINDS_JOINT = ("flip", "crop5", "skip1")
FLIP_KINDS_VIDEO = ("flip", "crop5", "bright20", "skip1")
LATENCY_NOTE = ("CPU 1스레드, 반복 1회(배치 1), 모델 forward만. 관절 모델은 RTMPose·반복 자르기 제외(후보 사이에 같다), "
                "영상 모델은 프레임 읽기·사람 상자 자르기·RTMPose 제외(uint8->실수 정규화는 forward 안이면 포함), "
                "PoseC3D 열 지도는 모델 안이면 포함. 후보 1·2(특징+LR/LightGBM)는 ONNX가 아니라 파이썬 predict(각도 특징 계산 포함).")


def aux_prepare(out: Path | None = None, per_exercise: int = 1, per_class: int = 300) -> dict:
    """추출 계획(plan.json)과 참고 사진 목록을 쓴다(GPU 없음). 컨트롤러가 이어서 extract_pose로 추출한다."""
    from wom_ml import aux_data as ad
    out = Path(out or AUX_POSE)
    (out / AUX_SEGMENTS).mkdir(parents=True, exist_ok=True)
    plan = ad.make_plan(paths.DATA_RAW / "mmfit" / "mm-fit.zip", paths.DATA_RAW / "mmfit" / "videos",
                        KAGGLE / "hasyimabdillah__workoutfitness-video", per_exercise)
    _write(out / "plan.json", plan)
    _write(out / "exercise_map.json", ad.exercise_map())
    refs = {}
    for name in ad.REFERENCE_SETS:
        items = ad.reference_images(KAGGLE, name, per_class)
        _write(out / "ref" / name / "ref_list.json", items)
        refs[name] = len(items)
    return {"plan": len(plan), "refs": refs, "out": str(out)}


class _ExWrap(nn.Module):
    """forward(x) = sigmoid(model(x, 운동)): ONNX로 내보내려면 입력이 텐서 하나여야 한다."""

    def __init__(self, model: nn.Module, ex: str):
        super().__init__()
        self.model, self.ex = model, ex

    def forward(self, x):
        return torch.sigmoid(self.model(x, self.ex))


def _latency(r: dict, example, ex: str, n: int) -> dict:
    from wom_ml import robustness as rb
    if r.get("export_model") is None:    # 특징 + LR/LightGBM: 파이썬 predict 시간
        import pickle
        split = (example, {ex: np.zeros((1, len(ALL_HEAD_LABELS[ex])), np.int8)}, [{}])
        ms = []
        for i in range(n + 3):
            t = time.perf_counter()
            r["predict"](split)
            if i >= 3:
                ms.append((time.perf_counter() - t) * 1000)
        size = len(pickle.dumps(r["feature_res"]["model"])) / 2**20
        return {"backend": "python_predict", "threads": 1, "n": n, "ms_p50": float(np.percentile(ms, 50)),
                "ms_p90": float(np.percentile(ms, 90)), "size_mb": size}
    import copy
    m = _ExWrap(copy.deepcopy(r["export_model"]).cpu(), ex)   # 채점용 모델은 장치에 그대로 둔다
    x = torch.as_tensor(np.asarray(example)[:1]).cpu()
    try:
        res = rb.onnx_latency(m, x, threads=1, n=n)   # onnx 내보내기는 스레드 수와 무관, 측정은 ort가 1스레드
    except RuntimeError as e:   # onnxruntime 없음 등: 측정 실패를 기록하고 torch로 대신 잰다
        res = {"backend": "export_failed", "error": str(e)}
    if res["backend"] != "onnxruntime":
        res = {**rb.torch_latency(m, x, threads=1, n=n), "onnx_error": res.get("error")}
    return res


def _ref_hash(ref_dir: Path) -> str:
    """참고 사진 목록·관절 파일 내용 해시(이어받기 해시용). 파일이 바뀌면 참고 평가를 다시 한다."""
    h = hashlib.sha256()
    for f in sorted(Path(ref_dir).glob("*/ref_*.json")):
        h.update(f.relative_to(ref_dir).as_posix().encode() + f.read_bytes())
    return h.hexdigest()[:12]


def _reference_inputs(ref_dir: Path) -> dict:
    """참고 사진 관절(ref_pose.json)과 목록 -> {데이터셋: (X, y, 사람 못 찾음 수, 목록 수)}."""
    from wom_ml import aux_data as ad
    out = {}
    for name in ad.REFERENCE_SETS:
        lp, pp = ref_dir / name / "ref_list.json", ref_dir / name / "ref_pose.json"
        if not (lp.is_file() and pp.is_file()):
            continue
        items, poses = _read(lp), _read(pp)
        xs, ys, none = [], [], 0
        for it in items:
            v = poses.get(it["rel"])
            x = ad.photo_sequence(v["k"], v["s"]) if v and "k" in v else None
            if x is None:
                none += 1
                continue
            xs.append(x)
            ys.append(it["label"])
        if xs:
            out[name] = (np.stack(xs), np.asarray(ys), none, len(items))
    return out


def run_aux(cfg: dict, cands: dict, runs: Path, reps, include_attn: bool, ids=None, clip_root: Path | None = None,
            aux_pose: Path | None = None, n: int = 2000, latency_n: int = 50) -> dict:
    from wom_ml import aux_data as ad
    from wom_ml import robustness as rb
    runs = Path(runs)
    aux_pose = Path(aux_pose or AUX_POSE)
    aroot = runs / "aux_eval"   # Windows 예약 이름(aux 등)은 폴더·파일로 못 쓴다
    pick_p = runs / "stage2" / "stage2_pick.json"
    if not pick_p.is_file():
        raise ValueError(f"{pick_p}가 없음 - 2단계(--stage stage2)를 먼저 끝낼 것")
    if clip_root is not None:
        cfg = {**cfg, "_clip_root": clip_root}
    pick = _read(pick_p)
    rank = rank_stage1(runs / "stage1", cands, cfg["seeds"], cfg)
    selected = [c for c in pick["joint"] + pick["video"] if ids is None or c in ids]
    plan_p = aux_pose / "plan.json"
    if not plan_p.is_file():
        raise ValueError(f"{plan_p}가 없음 - python scripts/run_selection.py --stage aux --aux-prepare 로 계획을 만들고 추출할 것")
    plan = _read(plan_p)
    seg_dir = aux_pose / AUX_SEGMENTS
    un = ad.load_unlabeled(seg_dir, plan)
    if not un["X"]:
        raise ValueError(f"추출된 포즈 JSON이 없음({seg_dir}) - extract_pose.py --segments {plan_p} 로 먼저 추출할 것")
    fr = rb.failure_rate(un["summary"], un["excluded"])
    by_source = {s: rb.failure_rate({k: v for k, v in un["summary"].items() if k.startswith(s + "__")},
                                    [e for e in un["excluded"] if e["file"].startswith(s + "__")])
                 for s in ("mmfit", "hasyim")}
    _write(aroot / "failure.json", {**fr, "excluded": un["excluded"], "by_source": by_source,
                                    "note": "영상(구간) 단위. 정답 없는 데이터에서 추출·반복 자르기가 실패한 비율"})
    n_reps = {e: len(x) for e, x in un["X"].items()}
    _write(aroot / "exercise_map.json", {**ad.exercise_map(), "n_reps": n_reps,
                                         "rule": "대응 없는 운동은 흔들림 평가에서 뺀다(가까운 머리에 억지로 넣지 않음)"})
    refs = _reference_inputs(aux_pose / "ref")
    heads = ALL_HEAD_LABELS
    base = prepare_data(reps, cfg, attn_include=include_attn)
    vdata, vinputs = None, None
    out: dict = {"candidates": {}, "failure": fr, "n_reps": n_reps}
    ref_p = aroot / "reference.json"
    reference = _read(ref_p) if ref_p.is_file() else {
        "note": "참고 평가(순위 제외): 사진 한 장을 64프레임으로 반복해 관절 모델만 채점. 학습에 쓰지 않은 외부 사진.",
        "threshold": "val에서 정한 anyError 임계값", "candidates": {}}
    for cid in selected:
        cdef = cands[cid]
        _, conf = _best_conf(rank, cid, cdef)
        seed = int(cfg["seeds"][0])
        h = hashlib.sha256(json.dumps({"run": run_hash(cdef, conf, cfg), "n": n, "latency_n": latency_n, "reps": n_reps,
                                       "plan": hashlib.sha256(plan_p.read_bytes()).hexdigest()[:12],
                                       "ref": _ref_hash(aux_pose / "ref")},
                                      sort_keys=True).encode()).hexdigest()[:16]
        cp = aroot / cdef.dirname / "aux_result.json"
        if cp.is_file() and _read(cp).get("aux_hash") == h:
            print(f"[{cdef.dirname}] aux 이미 끝남 - 건너뜀", flush=True)
            out["candidates"][cdef.dirname] = _read(cp)
            continue
        video = cdef.input == "video"
        if video:
            ok, cov = video_ready(cfg, base, clip_root)
            if not ok:
                print(f"[{cdef.dirname}] 영상 클립이 부족해 건너뜀: {cov['below']}", flush=True)
                continue
            vdata = vdata if vdata is not None else video_data(base, clip_root)
            if vinputs is None:
                print("보조 평가 영상 클립 만드는 중(CPU)...", flush=True)
                print(ad.build_aux_clips(plan, un, seg_dir, AUX_CLIPS), flush=True)
                vinputs = ad.video_inputs(un, AUX_CLIPS)
        d = vdata if video else base
        odir = aroot / cdef.dirname
        odir.mkdir(parents=True, exist_ok=True)
        r = train_candidate(cdef, conf, seed, {"train": d["train"], "val": d["val"]}, odir, cfg)
        (odir / "model.pt").unlink(missing_ok=True)
        if r["status"] != "ok":
            print(f"[{cdef.dirname}] 학습 건너뜀: {r['status']}", flush=True)
            continue
        dm = rb.DecisionModel(r["predict"], r["thresholds"], list(r["thresholds"]), heads)
        kinds = FLIP_KINDS_VIDEO if video else FLIP_KINDS_JOINT
        src = (vinputs or {}) if video else un["X"]
        if video and r.get("freeze") == "probe":
            flips, detail = None, "영상 probe는 배치 입력 경로가 없어 흔들림을 재지 않음"
        else:
            detail = rb.flip_rate_detail(dm, src, kinds, n=n, seed=0)
            flips = {k: sum(v["changed"] for v in per.values()) / max(1, sum(v["n"] for v in per.values()))
                     for k, per in detail.items()}
        ex0 = "squat" if "squat" in dm.exercises and "squat" in src else next((e for e in dm.exercises if e in src), None)
        if ex0 is not None:
            example = np.asarray(src[ex0][np.array([0])])
        else:
            ex0 = dm.exercises[0]
            example = np.zeros((1, 16, 3, 224, 224), np.uint8) if video else np.zeros((1, 64, 17, 3), np.float32)
        lat = _latency(r, example, ex0, latency_n)
        rec = {"candidate": cid, "name": cdef.name, "conf": conf, "seed": seed, "aux_hash": h,
               "flip_rate": flips, "flip_detail": detail, "flip_n": n, "latency": {**lat, "exercise_head": ex0, "note": LATENCY_NOTE},
               "n_reps": {e: len(x) for e, x in src.items()}}
        if not video and refs and "squat" in dm.exercises:
            sc, allp, ally = {}, [], []
            thr = float(r["thresholds"]["squat"]["anyError"])
            j = heads["squat"].index("anyError")
            for name, (Xr, yr, none, tot) in refs.items():
                split = (Xr, {"squat": np.zeros((len(Xr), len(heads["squat"])), np.int8)}, [{} for _ in range(len(Xr))])
                pr = np.asarray(r["predict"](split)["squat"])[:, j]
                sc[name] = {**rb.reference_scores(yr, pr, thr), "n_no_person": none, "n_listed": tot}
                allp.append(pr)
                ally.append(yr)
            sc["all"] = rb.reference_scores(np.concatenate(ally), np.concatenate(allp), thr)
            reference["candidates"][cdef.dirname] = sc
            _write(ref_p, reference)
        _write(cp, rec)
        out["candidates"][cdef.dirname] = rec
        shown = None if flips is None else {k: round(v, 3) for k, v in flips.items()}
        print(f"[{cdef.dirname}] aux 끝: 처리 시간 p50 {lat.get('ms_p50')}ms ({lat.get('backend')}), 흔들림 {shown}", flush=True)
        r.clear()
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    ens = pick.get("ensemble")
    if ens:   # 16번은 두 후보를 다 돌리므로 처리 시간·크기는 합
        a = out["candidates"].get(cands[ens["joint"]].dirname, {}).get("latency", {})
        b = out["candidates"].get(cands[ens["video"]].dirname, {}).get("latency", {})
        if a.get("ms_p50") is not None and b.get("ms_p50") is not None:
            out["ensemble_16"] = {"ms_p50": a["ms_p50"] + b["ms_p50"], "ms_p90": a["ms_p90"] + b["ms_p90"],
                                  "size_mb": a["size_mb"] + b["size_mb"], "note": "두 후보를 차례로 돌린 합(상한)"}
    _write(aroot / "aux_summary.json", out)
    print("보조 평가를 aux_summary.json·reference.json에 썼다(순위 제외)", flush=True)
    return out


# ---------------------------------------------------------------- 제대로 학습 후보 고르기(설계 6.7 (2), Task 21)
FULL_PICK_DEFAULT = {"top": 3, "gap": 0.05, "max_underestimated": 2}   # yaml full_pick이 덮어쓴다(같은 값으로 등록)
OWN_SPLITS = ("test_own", "test_own2")
RULE_COMPARE_SPLITS = ("final_rule_rows", "test_own", "test_own2")
REFIT_ROWS_FACTOR = 100 / 70   # train+val+test / train(사람 70·15·15%) — 예상 시간용


def stage1_cap(cdef, conf: dict, cfg: dict) -> int | None:
    """(a) 상한 걸림 기준 = 1단계 실효 max_epochs - patience. epoch 개념이 없는 특징·규칙은 None."""
    if cdef.kind in ("feature", "rules"):
        return None
    t, _ = train_cfg(cdef, conf, cfg)
    return int(t.get("max_epochs", st.DEFAULT_CFG_MS["max_epochs"])) - int(t.get("patience", st.DEFAULT_CFG_MS["patience"]))


STAGE2_RULE_NOTES = {
    "common_rows": "공통 행(영상 클립이 있는 행)에서 fold별 주 지표를 평균한 값으로 관절·영상을 함께 정렬(설계 6.7 보충)",
    "fallback_joint2_video1": "공통 행 값이 없는 후보가 있어 관절 상위 2 + 영상 상위 1(각 묶음 안 자기 loso 평균)로 대신함",
    "joint_only": "2단계에 영상 후보가 없어 관절끼리 자기 loso 평균으로 정렬(공통 행 비교가 필요 없음)"}


def stage2_top_order(summary: dict, pick: dict, cands: dict, top_n: int = 3):
    """2단계 상위 top_n(설계 6.7 보충). 공통 행 fold = 2단계 fold 중 영상 소스. 모든 2단계 후보(16번 제외)가 그 fold
    전부에 공통 행 값을 가지면 공통 행 평균으로 함께 정렬, 하나라도 없으면 관절 상위 2 + 영상 상위 1(자기 loso 평균).
    영상 후보가 없으면 관절끼리 loso 평균. -> (순서, 규칙, 근거 값, 공통 행 없는 후보, 공통 행 fold)"""
    joint = [int(c) for c in pick.get("joint", [])]
    video = [int(c) for c in pick.get("video", [])]
    summ = summary.get("candidates") or {}
    folds = pick.get("folds")
    common_folds = sorted(f for f in folds if f in VIDEO_TRAIN_SOURCES) if folds is not None else None
    values, missing = {}, []
    for cid in joint + video:
        d = summ.get(cands[cid].dirname) or {}
        bf = (d.get("common_rows") or {}).get("by_fold") or {}
        need = common_folds if common_folds is not None else sorted(bf)
        have = bool(need) and all((bf.get(f) or {}).get("mean") is not None for f in need)
        cm = float(np.mean([bf[f]["mean"] for f in need])) if have else None
        values[str(cid)] = {"family": cands[cid].family(), "loso_mean": (d.get("loso") or {}).get("mean"),
                            "common_rows_mean": cm,
                            "common_rows_by_fold": {f: (bf.get(f) or {}).get("mean") for f in (need or [])}}
        if cm is None:
            missing.append(cid)

    def by_loso(ids):
        ok = [c for c in ids if values[str(c)]["loso_mean"] is not None]
        return sorted(ok, key=lambda c: (-float(values[str(c)]["loso_mean"]), c))
    if not video:
        return by_loso(joint)[:top_n], "joint_only", values, missing, common_folds
    if not missing:
        order = sorted(joint + video, key=lambda c: (-values[str(c)]["common_rows_mean"], c))[:top_n]
        return order, "common_rows", values, missing, common_folds
    n_v = 1 if top_n >= 1 else 0
    return by_loso(joint)[:top_n - n_v] + by_loso(video)[:n_v], "fallback_joint2_video1", values, missing, common_folds


def select_full(rank: dict, summary: dict, pick: dict, cands: dict, cfg: dict) -> dict:
    """설계 6.7 (2) 사전 등록 규칙. rank = 1단계 순위(val만), summary = 2단계 요약(loso 평균), pick = 2단계 고르기.
    - 2단계 상위 top개: stage2_top_order(공통 행 fold 평균으로 관절·영상 함께, 없으면 관절 2 + 영상 1). 16번 제외.
    - 과소평가 후보: 상위에 없는 1단계 순위 후보 중 (a) 고른 설정의 best_epoch >= max_epochs - patience(어느 시드든)
      이고 (b) 1단계 val >= (상위 top개 중 1단계 val 최저 - gap)인 것을 1단계 val 높은 순으로 최대 max_underestimated개.
      관절·영상 구분 없음. test·loso 점수는 (a)(b)에 쓰지 않는다."""
    fp = {**FULL_PICK_DEFAULT, **(cfg.get("full_pick") or {})}
    top_n, gap, max_u = int(fp["top"]), float(fp["gap"]), int(fp["max_underestimated"])
    r1 = {int(e["id"]): e for e in rank.get("ranking", []) if e.get("status", "ok") == "ok"}
    order, rule, values, missing_common, common_folds = stage2_top_order(summary, pick, cands, top_n)
    top = []
    for k, cid in enumerate(order, start=1):
        if cid not in r1:
            raise ValueError(f"2단계 후보 {cid}가 1단계 순위에 없음")
        v = values[str(cid)]
        if rule == "common_rows":
            why = f"2단계 공통 행(영상 클립 있는 행) fold 평균 {k}위(상위 {top_n}개)"
        elif rule == "fallback_joint2_video1":
            why = f"2단계 대체 규칙(관절 상위 2 + 영상 상위 1, 묶음 안 자기 loso 평균) — {cands[cid].family()} 묶음"
        else:
            why = f"2단계 소스 빼기 평균 {k}위(영상 후보 없음, 관절끼리, 상위 {top_n}개)"
        top.append({"id": cid, "name": cands[cid].name, "family": cands[cid].family(),
                    "stage2_loso_mean": v["loso_mean"], "common_rows_mean": v["common_rows_mean"],
                    "stage1_val": float(r1[cid]["val_mean"]), "config_index": r1[cid]["config_index"], "reason": why})
    top_ids = {e["id"] for e in top}
    thr = (min(e["stage1_val"] for e in top) - gap) if top else None
    considered = []
    for cid, e in sorted(r1.items(), key=lambda kv: (-float(kv[1]["val_mean"]), kv[0])):
        if cid in top_ids or cid not in cands or cands[cid].kind == "rules":
            continue
        cap = stage1_cap(cands[cid], e.get("conf") or {}, cfg)
        be = [int(b) for b in (e.get("best_epochs") or []) if b is not None]
        a = cap is not None and any(b >= cap for b in be)
        b = thr is not None and (thr + gap) - float(e["val_mean"]) < gap - 1e-9   # 차이 < 0.05(0.05 이상 낮지 않음)
        considered.append({"id": cid, "name": cands[cid].name, "family": cands[cid].family(),
                           "stage1_val": float(e["val_mean"]), "config_index": e.get("config_index"),
                           "best_epochs": e.get("best_epochs"), "cap": cap, "a_cap_hit": a, "b_small_gap": b,
                           "picked": False})
    under = []
    for c in considered:
        if c["a_cap_hit"] and c["b_small_gap"] and len(under) < max_u:
            c["picked"] = True
            under.append({**c, "reason": f"(a) best_epoch {c['best_epochs']} >= 상한 기준 {c['cap']}, "
                                         f"(b) 1단계 val > {thr:.4f}(차이 < {gap}), (c) 조건 만족 후보 중 1단계 val {len(under) + 1}위"})
    for c in considered:
        if not c["picked"]:
            c["why_not"] = ("(a) epoch 개념 없음(특징 모델)" if c["cap"] is None else
                            "(a) 상한에 걸리지 않음(조기 종료로 멈춤)" if not c["a_cap_hit"] else
                            "(b) 격차가 큼" if not c["b_small_gap"] else f"(c) 최대 {max_u}개를 넘음")
    return {"rule": "설계 6.7 (2): 2단계 상위 top + 과소평가 후보 최대 max_underestimated개((a) 상한 걸림 + (b) 격차 작음, "
                    "1단계 val 높은 순, 관절·영상 구분 없음). 1단계는 val만 읽는다(test·final은 보지 않음)",
            "params": {"top": top_n, "gap": gap, "max_underestimated": max_u},
            "stage2_rule": rule, "stage2_rule_note": STAGE2_RULE_NOTES[rule], "stage2_values": values,
            "common_rows_folds": common_folds, "common_rows_missing": missing_common,
            "stage2_top": top, "threshold_b": thr, "underestimated": under, "considered": considered,
            "picked": [e["id"] for e in top] + [e["id"] for e in under],
            "excluded_note": "16번(합치기)은 따로 학습하는 후보가 아니라 제외"}


def stage2_missing(runs: Path, cands: dict, cfg: dict, pick: dict, rank: dict) -> list[dict]:
    """2단계 완료 검사: 관절 후보는 모든 fold, 영상 후보는 영상 소스 fold에서 시드마다 done.json(ok)이 있어야 한다.
    끝난 실행의 해시가 지금 설정(1단계 최고 설정)과 다르면 ValueError."""
    folds = pick.get("folds")
    if folds is None:
        raise ValueError("stage2_pick.json에 folds가 없음 — 지금 코드로 --stage stage2를 다시 돌릴 것(끝난 실행은 건너뜀)")
    miss = []
    for cid in list(pick.get("joint", [])) + list(pick.get("video", [])):
        cdef = cands[int(cid)]
        _, conf = _best_conf(rank, int(cid), cdef)
        h = run_hash(cdef, conf, cfg)
        for f in [f for f in folds if cdef.input != "video" or f in VIDEO_TRAIN_SOURCES]:
            for seed in cfg["seeds"]:
                p = Path(runs) / "stage2" / cdef.dirname / f"fold_{f}" / f"seed{seed}" / "done.json"
                d = _read(p) if p.is_file() else {}
                if d.get("status") != "ok":
                    miss.append({"id": int(cid), "fold": f, "seed": seed})
                elif d.get("run_hash") != h:
                    raise ValueError(f"{p}: 2단계 실행 해시가 지금 설정과 다름 — 설정이 바뀜")
    return miss


def run_full_pick(cfg: dict, cands: dict, runs: Path, allow_incomplete: bool = False) -> dict:
    """--stage full_pick: 1단계 순위(val만, 해시 검사) + 2단계 결과 → runs/full_pick.json. 2단계 미완료면 멈춘다."""
    runs = Path(runs)
    rank = rank_stage1(runs / "stage1", cands, cfg["seeds"], cfg)
    pick_p = runs / "stage2" / "stage2_pick.json"
    if not pick_p.is_file():
        raise ValueError(f"{pick_p}가 없음 — 2단계(--stage stage2)를 먼저 끝낼 것")
    pick = _read(pick_p)
    missing = stage2_missing(runs, cands, cfg, pick, rank)
    if missing and not allow_incomplete:
        raise ValueError(f"2단계가 끝나지 않음: {len(missing)}회 남음(예: {missing[:3]}) — 다 돌리거나 --allow-incomplete")
    ids2 = [int(c) for c in list(pick.get("joint", [])) + list(pick.get("video", []))]
    names = [cands[c].dirname for c in ids2]
    res = select_full(rank, summarize_stage2(runs, names, {cands[c].dirname: cands[c].family() for c in ids2}),
                      pick, cands, cfg)
    res.update(stage1_complete=rank["complete"], stage2_missing=missing,
               allow_incomplete_used=bool(missing) and allow_incomplete,
               inputs={"stage1": "stage1/*/val.json·done.json(val만)", "stage2": "stage2/*/fold_*/seed*/loso_test.json"})
    _write(runs / "full_pick.json", res)
    for e in res["stage2_top"] + res["underestimated"]:
        print(f"제대로 학습 후보: {e['id']:02d} {e['name']} — {e['reason']}", flush=True)
    return res


# ---------------------------------------------------------------- 제대로 학습(설계 6.7 (3))
def _val_per_ex(p: Path, val, keep: dict | None = None) -> dict:
    """probs_val.npz 한 개 → {운동: (y anyError, p anyError, 사람 그룹)}(채점 가능 행만). keep({운동: 행 키 집합})을 주면
    그 키(save_probs의 행 정체)가 있는 행만 남긴다 — 관절·영상 공통 val 행 비교용(설계 6.7 보충)."""
    meta = val[2]
    per = {}
    for ex, (pr, k) in load_probs(p).items():
        if keep is not None and ex not in keep:
            continue
        rows = st._rows(val, ex)
        if len(pr) != len(rows):
            raise ValueError(f"{p}: {ex} 확률 행 수 {len(pr)} != val 행 수 {len(rows)}")
        ok = st._scorable(meta, rows)
        if keep is not None:
            ok &= np.isin(np.asarray(k, dtype=str), np.asarray(sorted(keep[ex]), dtype=str))
        j = ALL_HEAD_LABELS[ex].index(ANY)
        if ok.any():
            per[ex] = (np.asarray(val[1][ex])[rows[ok], j], np.asarray(pr)[ok, j],
                       st.person_groups([meta[i] for i in rows[ok]]))
    return per


def val_ci(cdir: Path, seeds, val, keep: dict | None = None) -> list:
    """고른 설정의 시드마다 val 주 지표(운동 평균 anyError AUC)의 사람 단위 부트스트랩 95% 구간 → 시드 평균 [하한, 상한].
    keep을 주면 그 행 키(공통 val 행)만으로 구한다."""
    los, his = [], []
    for s in seeds:
        p = Path(cdir) / f"seed{s}" / "probs_val.npz"
        if not p.is_file():
            continue
        per = _val_per_ex(p, val, keep)
        if not per:
            continue
        lo, hi = st.bootstrap_mean_auc_ci(per)
        if lo is not None:
            los.append(lo)
            his.append(hi)
    return [float(np.mean(los)), float(np.mean(his))] if los else [None, None]


def _val_mean_on(cdir: Path, seeds, val, keep: dict) -> tuple:
    """공통 행(keep)에서 운동별 anyError AUC의 운동 평균 → 시드 평균, 운동별 행 수(첫 시드)."""
    means, n = [], {}
    for s in seeds:
        p = Path(cdir) / f"seed{s}" / "probs_val.npz"
        if not p.is_file():
            continue
        per = _val_per_ex(p, val, keep)
        m, _, _ = st.mean_over_exercises({ex: st._auc_fast(y, pr) for ex, (y, pr, _g) in per.items()})
        if not n:
            n = {ex: int(len(y)) for ex, (y, _p, _g) in per.items()}
        if m is not None:
            means.append(m)
    return (float(np.mean(means)) if means else None), n


COMMON_VAL_RULE = ("관절·영상 후보를 함께 비교할 때는 관절 후보 확률을 영상 클립이 있는 공통 val 행(모든 후보의 probs_val.npz 행 키의 "
                   "교집합)으로 잘라 낸 공통 val 점수와 그 부트스트랩 95% 구간으로 비교·동률 판정한다(설계 6.7 (4) 보충)")


def common_val(sel_root: Path, ranking: list, cands: dict, seeds, data: dict, vdata) -> dict:
    """full 고르기 결과(ranking, 고르기 완료 후보)에 관절·영상이 섞여 있으면 공통 val 행에서 점수·구간을 붙인다.
    공통 행 = 운동마다 모든 후보 probs_val.npz 행 키(빈 키 = 영상 소스가 아닌 행 제외)의 교집합. 한 후보라도 그 운동이
    없으면 그 운동은 공통 행에서 뺀다. → {"needed", "available", "keys_n", ...}, 각 entry에 common_val_mean·ci·n."""
    entries = [e for e in ranking if e.get("complete")]
    fams = {cands[int(e["id"])].family() for e in entries}
    if "video" not in fams or len(fams) < 2:
        return {"needed": False, "note": "고르기가 끝난 후보가 한 묶음(관절 또는 영상)뿐이라 공통 val 비교가 필요 없음"}
    keysets = {}
    for e in entries:
        cdir = Path(sel_root) / cands[int(e["id"])].dirname / f"c{e['config_index']}"
        per_ex = {}
        for s in seeds:
            p = cdir / f"seed{s}" / "probs_val.npz"
            if p.is_file():
                for ex, (_pr, k) in load_probs(p).items():
                    per_ex.setdefault(ex, set()).update(x for x in np.asarray(k, dtype=str).tolist() if x)
                break   # 시드마다 행이 같다(같은 val)
        for ex, ks in per_ex.items():
            keysets.setdefault(ex, []).append(ks)
    keep = {}
    for ex, sets in keysets.items():
        if len(sets) == len(entries):
            inter = set.intersection(*sets)
            if inter:
                keep[ex] = inter
    if not keep:
        for e in entries:
            e.update(common_val_mean=None, common_val_ci=[None, None], common_val_n={})
        return {"needed": True, "available": False, "rule": COMMON_VAL_RULE,
                "note": "관절·영상 후보의 공통 val 행이 없음 → 관절 1위와 영상 1위를 각각 추천하고 둘 다 보고한다"}
    ns = {}
    for e in entries:
        cdef = cands[int(e["id"])]
        val = (vdata if cdef.input == "video" else data)["val"]
        cdir = Path(sel_root) / cdef.dirname / f"c{e['config_index']}"
        m, n = _val_mean_on(cdir, seeds, val, keep)
        e.update(common_val_mean=m, common_val_ci=val_ci(cdir, seeds, val, keep), common_val_n=n)
        ns[int(e["id"])] = n
    same_n = len({json.dumps(v, sort_keys=True) for v in ns.values()}) == 1
    return {"needed": True, "available": True, "rule": COMMON_VAL_RULE,
            "keys_n": {ex: len(v) for ex, v in sorted(keep.items())}, "rows_n_by_candidate": ns,
            "rows_n_equal": same_n,
            **({} if same_n else {"warning": "후보마다 공통 행 수가 다름(행 키 중복 등) — 같은 행 비교가 아닐 수 있음"})}


def prepare_refit_data(reps, cfg: dict, attn_include: bool = True) -> dict:
    """최종 관문용 다시 학습 데이터: build_data_ms(refit=True) = train+val+test(final·본인 녹화 제외), 키는 train만."""
    d = data_ms.build_data_ms(data_seed=int(cfg.get("data_seed", 0)), refit=True, reps=reps)
    if set(d) != {"train"}:
        raise ValueError(f"refit 데이터 키가 train만이 아님: {sorted(d)}")
    bad = sorted({str(m.get("split")) for m in d["train"][2]} - {"train", "val", "test"})
    if bad:
        raise ValueError(f"refit 데이터에 평가 전용 분할 {bad}의 사람이 있음")
    if not attn_include:
        d["train"] = drop_source(d["train"], "attentiveskel")
    d = {k: _f32(v) for k, v in d.items()}
    if cfg.get("_exercises"):
        d = {k: restrict_exercises(v, cfg["_exercises"]) for k, v in d.items()}
    if cfg.get("_limits"):
        d = {k: limit_rows(v, cfg["_limits"]["train"]) for k, v in d.items()}
    return d


def refit_candidate(cdef, conf: dict, seed: int, train, epochs: int | None, exercises: list[str], out: Path,
                    cfg: dict) -> dict:
    """val 없이 고정 epoch(특징 모델은 고정 설정)으로 다시 학습하고 out에 저장(model.pt 또는 fit.pkl)."""
    tcfg, fb = train_cfg(cdef, conf, cfg)
    sw = st.balance_source_weights_multi(train, exercises) if cfg.get("balance_sources") else None
    if cdef.kind == "feature":
        from wom_ml import features as fe
        kind = "lr" if cdef.id == 1 else "lgbm"
        one = {"C": float(conf["C"])} if kind == "lr" else cd.model_kwargs(conf)
        fcfg = {k: tcfg[k] for k in ("split_json", "allow_unfrozen_split") if k in tcfg}
        fcfg.update(chosen={ex: dict(one) for ex in exercises}, allow_test_people=True, exercises=list(exercises))
        res = fe.fit_feature_model(kind, {"train": train}, fcfg, seed, sample_weight=sw)
        if res.get("status") != "ok":
            return {"status": res.get("status", "failed")}
        fe.save(res, out)
        return {"status": "ok", "info": {"n_train": res.get("n_train"), "seconds": res.get("seconds"),
                                         "guard": res.get("guard")}}
    if not epochs or int(epochs) < 1:
        raise ValueError(f"{cdef.dirname}: 다시 학습할 epoch 수가 없음({epochs}) — 고른 설정 실행의 best_epoch를 확인")
    tcfg = {**tcfg, "epochs": int(epochs), "allow_test_people": True, "exercises": list(exercises)}
    heads = {ex: len(ALL_HEAD_LABELS[ex]) for ex in exercises}
    device = torch.device(tcfg.get("device", st.DEFAULT_CFG_MS["device"]))
    freeze = cd.conf_freeze(cdef, conf)

    def build():
        return cdef.build(heads, conf)
    tr.set_seed(seed)
    first = build()
    pool = [first]
    if freeze == "probe":
        ebs = int(tcfg.get("eval_batch_size", 256))
        fdata = {"train": (probe_features(first, train[0], device, ebs), train[1], train[2])}
        _, info = st.fit_multi_oom(lambda: HeadOnly(pool.pop() if pool else build()), fdata, tcfg, seed, out, sw, fb)
    else:
        if freeze == "full" and hasattr(first, "param_groups"):
            lr = float(tcfg.get("lr", st.DEFAULT_CFG_MS["lr"]))
            tcfg = {**tcfg, "param_groups": lambda m: m.param_groups(lr)}
        _, info = st.fit_multi_oom(lambda: pool.pop() if pool else build(), {"train": train}, tcfg, seed, out, sw, fb)
    return {"status": "ok", "info": {k: info.get(k) for k in ("epochs_run", "stopped_by", "n_train", "batch_size",
                                                              "oom_retries", "seconds", "guard", "amp")}}


def refit_one(cdef, conf: dict, seed: int, rdata: dict, out: Path, cfg: dict, sel_dir: Path) -> dict:
    """고른 설정·시드의 full 실행(sel_dir)의 best_epoch·val 임계값으로 train+val+test 다시 학습. 이어하기 해시 규칙은
    1단계와 같다(같으면 건너뛰고, 고른 실행·설정이 바뀌면 ValueError)."""
    out, sel_dir = Path(out), Path(sel_dir)
    sdone, sval = _read(sel_dir / "done.json"), _read(sel_dir / "val.json")
    if sdone.get("status") != "ok":
        raise ValueError(f"{sel_dir}: 고른 설정 실행이 끝나지 않음")
    h_sel = run_hash(cdef, conf, cfg)
    if sdone.get("run_hash") != h_sel or sval.get("run_hash") != h_sel:
        raise ValueError(f"{sel_dir}: 고른 설정 실행의 해시가 지금 설정과 다름")
    epochs = sdone.get("best_epoch")
    th = sval["thresholds"]
    exercises = sorted(th)
    h = hashlib.sha256(json.dumps({"select_hash": h_sel, "epochs": epochs, "thresholds": th, "seed": seed,
                                   "data": "refit train+val+test"}, sort_keys=True,
                                  default=_np_default).encode("utf8")).hexdigest()[:16]
    tag = f"refit {cdef.dirname} seed{seed}"
    if (out / "done.json").is_file():
        d = _read(out / "done.json")
        if d.get("refit_hash") != h:
            raise ValueError(f"[{tag}] 이미 끝난 다시 학습의 해시({d.get('refit_hash')})가 지금({h})과 다름 — "
                             f"고른 실행이 바뀌었으면 그 폴더({out})를 지우고 다시")
        print(f"[{tag}] 이미 끝남(done.json) — 건너뜀", flush=True)
        return {**d, "skipped_done": True}
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    r = refit_candidate(cdef, conf, seed, rdata["train"], epochs, exercises, out, cfg)
    rec = {"candidate": cdef.id, "name": cdef.name, "conf": conf, "seed": seed, "status": r["status"],
           "refit_hash": h, "select_run_hash": h_sel, "select_dir": str(sel_dir), "epochs": epochs,
           "exercises": exercises, "seconds": round(time.time() - t0, 1)}
    if r["status"] != "ok":
        _write(out / "skipped.json", rec)
        return rec
    _write(out / "refit.json", {**rec, "thresholds": th, "threshold_source": "고른 설정 실행의 val(같은 시드)",
                                "info": r.get("info")})
    _write(out / "done.json", rec)
    print(f"[{tag}] 다시 학습 끝(epoch {epochs}, {rec['seconds']}초)", flush=True)
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    return rec


def run_full_train(cfg: dict, cands: dict, runs: Path, reps, include_attn: bool, ids=None,
                   clip_root: Path | None = None, allow_incomplete: bool = False) -> dict:
    """--stage full_train(설계 6.7 (3)): full_pick 후보만 profile full로 1단계와 같은 함수(run_one: train 학습, val로
    설정·epoch·임계값)를 돌려 full_rank.json(val만 + 부트스트랩 구간)을 쓰고, 고르기가 끝난 후보는 고른 설정·epoch로
    train+val+test 다시 학습한다(임계값은 val 값). → runs/full/{select, refit, full_rank.json}.
    allow_incomplete는 받기만 한다: 고르기가 덜 끝난 후보는 언제나 다시 학습하지 않고, final이 그것을 검사한다."""
    runs = Path(runs)
    if cfg.get("profile") != "full":
        raise ValueError(f"full_train은 profile full로만 돈다(지금 {cfg.get('profile')})")
    fp_p = runs / "full_pick.json"
    if not fp_p.is_file():
        raise ValueError(f"{fp_p}가 없음 — --stage full_pick을 먼저 돌릴 것")
    fp = _read(fp_p)
    picked = [int(c) for c in fp["picked"]]                          # 순위·picked는 언제나 full_pick 전체
    train_ids = [c for c in picked if ids is None or c in ids]       # --candidates는 이번에 학습할 범위만
    fp_warn = full_pick_flags(fp)
    if fp_warn:
        print(f"경고: full_pick.json이 미완료 상태로 만들어짐({'; '.join(fp_warn)}) — full_train은 진행하지만 final은 거부한다",
              flush=True)
    cfg = {**cfg, "_attn_include": include_attn}
    if clip_root is not None:
        cfg["_clip_root"] = clip_root
    root = runs / "full"
    sub = {c: cands[c] for c in picked}
    data = prepare_data(reps, cfg, attn_include=include_attn)
    vdata = None
    for cid in train_ids:
        cdef = cands[cid]
        d = data
        if cdef.input == "video":
            ok, cov = video_ready(cfg, data, clip_root)
            if not ok:
                print(f"[full {cdef.dirname}] 영상 클립이 부족해 건너뜀: 부족한 소스 {cov['below']}", flush=True)
                _write(root / "select" / cdef.dirname / "skipped_clips.json", {"status": "skipped_clips_incomplete", **cov})
                continue
            (root / "select" / cdef.dirname / "skipped_clips.json").unlink(missing_ok=True)
            vdata = vdata if vdata is not None else video_data(data, clip_root)
            d = vdata
        for k, gid in enumerate(cdef.conf_ids()):
            for seed in cfg["seeds"]:
                run_one(cdef, cdef.grid[k], seed, d, root / "select" / cdef.dirname / f"c{gid}" / f"seed{seed}", cfg,
                        {"test": d["test"]}, keep_probs=True, tag=f"full {cdef.dirname} c{gid} seed{seed}")
    rank = rank_stage1(root / "select", sub, cfg["seeds"], cfg)
    for e in rank["ranking"]:
        cdef = cands[e["id"]]
        if cdef.input == "video" and vdata is None:
            ok, cov = video_ready(cfg, data, clip_root)
            if ok:
                vdata = video_data(data, clip_root)
            else:   # 클립이 부족하면 구간을 낼 수 없다 → 미완료로 둔다(다시 학습·final 안 함)
                e.update(complete=False, val_ci=[None, None], note_incomplete=f"영상 클립 부족: {cov['below']}")
                rank["incomplete"].append({"id": e["id"], "name": e["name"], "missing": [{"reason": "영상 클립 부족"}]})
                rank["complete"] = False
                continue
        val = (vdata if cdef.input == "video" else data)["val"]
        e["val_ci"] = val_ci(root / "select" / cdef.dirname / f"c{e['config_index']}", cfg["seeds"], val)
    rank["common_val"] = common_val(root / "select", rank["ranking"], cands, cfg["seeds"], data, vdata)
    if fp_warn:
        rank["full_pick_warning"] = fp_warn
    rank.update(picked=picked, trained_this_run=train_ids, attn_include=include_attn,
                clip_root=None if clip_root is None else str(clip_root), stage="full", ci_note="val 주 지표의 사람 단위 부트스트랩 95% 구간(시드마다 구해 평균)",
                note="최종 추천은 이 val 점수로 고른다(final은 고르는 데 쓰지 않는다, 설계 6.7 (4))")
    _write(root / "full_rank.json", rank)
    for e in rank["ranking"]:
        print(f"full 순위 {e['rank']}: {e['id']:02d} {e['name']} c{e['config_index']} val {e['val_mean']:.4f} "
              f"± {e['val_std']:.4f} (시드 {e['n_seeds']})", flush=True)
    if rank["incomplete"]:
        print(f"full 미완료: {[e['id'] for e in rank['incomplete']]} — 끝난 후보만 다시 학습한다", flush=True)
    del data, vdata
    gc.collect()
    rdata, rvideo = prepare_refit_data(reps, cfg, include_attn), None
    for e in rank["ranking"]:
        cdef = cands[e["id"]]
        if not e.get("complete") or e["id"] not in train_ids:
            continue
        dd = rdata
        if cdef.input == "video":
            ok, cov = video_ready(cfg, rdata, clip_root)
            if not ok:
                print(f"[refit {cdef.dirname}] 영상 클립이 부족해 건너뜀: {cov['below']}", flush=True)
                continue
            rvideo = rvideo if rvideo is not None else video_data(rdata, clip_root)
            dd = rvideo
        gid = int(e["config_index"])
        for seed in cfg["seeds"]:
            refit_one(cdef, e["conf"], seed, dd, root / "refit" / cdef.dirname / f"seed{seed}", cfg,
                      root / "select" / cdef.dirname / f"c{gid}" / f"seed{seed}")
    # 동률 규칙용 처리 시간: refit이 끝난 고른 설정 모델(첫 시드)로 CPU 1스레드 ONNX(더미 입력, final 데이터 없음)
    for e in rank["ranking"]:
        if e.get("complete"):
            measure_refit_latency(cands[e["id"]], e["conf"], root, cfg)
    return rank


def full_pick_flags(fp: dict) -> list:
    """full_pick.json의 미완료 표시(앞 단계가 다 끝나지 않은 채 --allow-incomplete로 만든 경우)."""
    out = []
    if fp.get("allow_incomplete_used"):
        out.append("2단계 미완료 상태에서 --allow-incomplete로 고름(allow_incomplete_used)")
    if fp.get("stage1_complete") is False:
        out.append("1단계가 다 끝나지 않은 순위로 고름(stage1_complete=false)")
    return out


def refit_latency(cdef, conf: dict, rdir: Path, cfg: dict, n: int = 50) -> dict:
    """다시 학습한(refit) 모델을 불러 더미 입력(무작위, final·본인 데이터 아님)으로 CPU 1스레드 처리 시간을 잰다.
    재는 방식은 보조 평가와 같은 _latency(ONNX, 안 되면 torch 대체; 특징 모델은 파이썬 predict)."""
    rf = _read(Path(rdir) / "refit.json")
    exercises = list(rf["exercises"])
    ex = "squat" if "squat" in exercises else exercises[0]
    rng = np.random.default_rng(0)
    if cdef.input == "video":
        example = rng.integers(0, 256, size=(1, clips.CLIP_FRAMES, 3, clips.CLIP_SIZE, clips.CLIP_SIZE), dtype=np.uint8)
    else:
        example = rng.normal(size=(1, 64, 17, 3)).astype(np.float32)
        example[..., 2] = 1.0   # conf 칸
    if cdef.kind == "feature":
        from wom_ml import features as fe
        res = fe.load(rdir)
        r = {"export_model": None, "feature_res": res, "predict": lambda split: fe.predict_probs(res, split, [ex])}
    else:
        heads = {e: len(ALL_HEAD_LABELS[e]) for e in exercises}
        m = cdef.build(heads, conf)
        holder = HeadOnly(m) if cd.conf_freeze(cdef, conf) == "probe" else m
        holder.load_state_dict(torch.load(Path(rdir) / "model.pt", map_location="cpu"))
        r = {"export_model": m.cpu().eval()}
    lat = _latency(r, example, ex, n)
    return {**lat, "exercise_head": ex, "note": LATENCY_NOTE, "input": "더미 입력(무작위, 배치 1). final·본인 데이터 아님"}


def measure_refit_latency(cdef, conf: dict, root: Path, cfg: dict):
    """root/latency/<후보>.json: 첫 시드 refit 모델의 처리 시간. 그 refit의 refit_hash가 같으면 건너뛴다."""
    seed = cfg["seeds"][0]
    rdir = Path(root) / "refit" / cdef.dirname / f"seed{seed}"
    done = _read(rdir / "done.json") if (rdir / "done.json").is_file() else {}
    if done.get("status") != "ok":
        return None
    p = Path(root) / "latency" / f"{cdef.dirname}.json"
    if p.is_file() and _read(p).get("refit_hash") == done.get("refit_hash"):
        return _read(p)
    lat = refit_latency(cdef, conf, rdir, cfg, int(cfg.get("latency_n", 50)))
    rec = {"candidate": cdef.id, "name": cdef.name, "conf": conf, "seed": seed, "refit_hash": done.get("refit_hash"),
           "latency": lat, "note": "full에서 고른 설정으로 다시 학습한 모델(refit)로 잰 값(설계 6.7 (4) 보충)"}
    _write(p, rec)
    print(f"[latency {cdef.dirname}] p50 {lat.get('ms_p50')}ms ({lat.get('backend')})", flush=True)
    gc.collect()
    return rec


# ---------------------------------------------------------------- 최종 관문(설계 6.5·6.7 (4), 한 번만)
def _tie_pick(es: list, latency: dict, mkey: str, cikey: str) -> dict:
    """es 안에서 mkey 1위와 cikey 구간이 겹치면 동률, 그중 처리 시간이 가장 짧은 것(없으면 1위와 그 사실)."""
    es = sorted(es, key=lambda e: (-float(e[mkey]), int(e["id"])))
    top = es[0]
    lo1, hi1 = (list(top.get(cikey) or []) + [None, None])[:2]
    tie = [top]
    if lo1 is not None and hi1 is not None:
        for e in es[1:]:
            lo, hi = (list(e.get(cikey) or []) + [None, None])[:2]
            if lo is not None and hi is not None and hi >= lo1 and lo <= hi1:
                tie.append(e)
    ids = [int(e["id"]) for e in tie]
    miss = [i for i in ids if latency.get(i) is None]
    if len(tie) == 1:
        rec, note = int(top["id"]), "1위와 구간이 겹치는 후보 없음 — 1위"
    elif miss:
        rec, note = int(top["id"]), f"동률 후보 {miss}의 처리 시간이 없어 동률 규칙(처리 시간)을 적용하지 못함 — 1위"
    else:
        rec = int(min(tie, key=lambda e: (float(latency[int(e["id"])]), -float(e[mkey]), int(e["id"])))["id"])
        note = "1위와 구간이 겹치는 동률 후보 중 처리 시간이 가장 짧은 후보"
    return {"recommended": rec, "top": int(top["id"]), "tie_group": ids, "latency_missing": miss, "note": note}


def choose_recommendation(entries: list, latency: dict, common: dict | None = None) -> dict:
    """설계 6.6 "2단계 이후 선정"을 full val 점수에 적용(6.7 (4)): 1위와 부트스트랩 95% 구간이 겹치는 후보는 동률,
    그중 처리 시간(ms)이 가장 짧은 것. final 점수는 받지 않는다.
    관절·영상 후보가 섞이면(6.7 (4) 보충, 판단 22) 묶음 안 순위·동률은 묶음 자신의 full val로 정해 묶음 대표를 고르고,
    묶음 대표끼리 비교·동률 판정만 공통 val 행 점수(common_val_mean·ci)로 한다. 대표 중 공통 val이 없으면
    관절 대표와 영상 대표를 각각 추천한다(recommended=None, recommended_by_family에 둘 다)."""
    es = sorted(entries, key=lambda e: (-float(e["val_mean"]), int(e["id"])))
    if not es:
        raise ValueError("추천할 후보가 없음")
    fams = {e.get("family") or "joint" for e in es}
    mixed = "video" in fams and len(fams) > 1
    cands_out = [{"id": int(e["id"]), "name": e.get("name"), "family": e.get("family"),
                  "val_mean": e["val_mean"], "val_ci": e.get("val_ci"),
                  "common_val_mean": e.get("common_val_mean"), "common_val_ci": e.get("common_val_ci"),
                  "latency_ms_p50": latency.get(int(e["id"]))} for e in es]
    base = {"candidates": cands_out, "common_val": common,
            "rule": "full val 주 지표 1위와 부트스트랩 95% 구간이 겹치면 동률 → 처리 시간 짧은 쪽(설계 6.6·6.7 (4)). "
                    "관절·영상이 섞이면 묶음 안 순위·동률은 자기 full val, 묶음 대표끼리 비교·동률은 공통 val 행 점수(6.7 (4) 보충)"}
    if not mixed:
        t = _tie_pick(es, latency, "val_mean", "val_ci")
        return {**base, "mode": "single_family", "recommended": t["recommended"], "recommended_ids": [t["recommended"]],
                "recommended_by_family": None, "top_by_val": t["top"], "tie_group": t["tie_group"],
                "latency_missing": t["latency_missing"], "note": "full val: " + t["note"]}
    reps, ftops, fties, fmiss = {}, {}, {}, []
    for fam in ("joint", "video"):
        grp = [e for e in es if (e.get("family") or "joint") == fam]
        if grp:
            t = _tie_pick(grp, latency, "val_mean", "val_ci")
            reps[fam], ftops[fam], fties[fam] = t["recommended"], t["top"], t["tie_group"]
            fmiss += [i for i in t["latency_missing"] if i not in fmiss]
    rep_es = [e for e in es if int(e["id"]) in reps.values()]
    if all(e.get("common_val_mean") is not None for e in rep_es) and (common or {}).get("available", True):
        t = _tie_pick(rep_es, latency, "common_val_mean", "common_val_ci")
        miss2 = fmiss + [i for i in t["latency_missing"] if i not in fmiss]
        return {**base, "mode": "common_val", "recommended": t["recommended"], "recommended_ids": [t["recommended"]],
                "recommended_by_family": None, "by_family": reps, "top_by_family": ftops, "family_tie_groups": fties,
                "top_by_val": t["top"], "tie_group": t["tie_group"], "latency_missing": miss2,
                "note": "묶음 안 순위·동률은 묶음 자신의 full val(처리 시간 규칙 포함), 묶음 대표끼리 비교·동률은 공통 val 행 점수: "
                        + t["note"]}
    by, tie, miss, tops = {}, [], [], {}
    for fam in ("joint", "video"):
        grp = [e for e in es if (e.get("family") or "joint") == fam]
        if grp:
            t = _tie_pick(grp, latency, "val_mean", "val_ci")
            by[fam], tops[fam] = t["recommended"], t["top"]
            tie += t["tie_group"]
            miss += t["latency_missing"]
    return {**base, "mode": "per_family", "recommended": None, "recommended_ids": [by[f] for f in ("joint", "video") if f in by],
            "recommended_by_family": by, "top_by_val": None, "top_by_family": tops, "tie_group": tie,
            "latency_missing": miss,
            "note": "관절·영상 공통 val 행이 없어 묶음마다 따로 고름(관절 1위·영상 1위를 각각 추천, 둘 다 보고)"}


def compare_with_rules(model_any: dict | None, rule_any: dict | None) -> dict:
    """스쿼트 규칙 비교(설계 6.6): 모델 재현율 > 규칙 재현율 이고 모델 정상 헛경보율 <= 규칙이면 "규칙보다 낫다"."""
    def fa(d):
        return d.get("normal_false_alarm_rate", d.get("clean_flagged_rate"))
    vals = None if not model_any or not rule_any else (model_any.get("recall"), fa(model_any),
                                                       rule_any.get("recall"), fa(rule_any))
    if vals is None or any(v is None for v in vals):
        return {"better": None, "note": "비교할 값 없음"}
    rm, fm, rr, fr = (float(v) for v in vals)
    return {"better": bool(rm > rr and fm <= fr), "model_recall": rm, "model_normal_false_alarm_rate": fm,
            "rules_recall": rr, "rules_normal_false_alarm_rate": fr,
            "rule": "재현율이 더 높고 정상 헛경보율이 규칙 이하"}


def compare_rule_rows(cdef, agg: dict, split, rule_res: dict | None, items: list | None) -> dict:
    """후보 한 분할의 규칙 비교. 규칙 점수는 그 후보가 채점된 같은 행으로 다시 집계한 값을 쓴다(설계 6.7 보충).
    반복별 규칙 출력이 없을 때: 관절 후보는 규칙 전체 반복 값(행 대조 안 됨 표시), 영상 후보는 비교하지 않는다."""
    model_sq = (agg.get("by_exercise") or {}).get("squat")
    same = rules_same_rows(items, split[2]) if split is not None and items else None
    if same is not None:
        r = compare_with_rules(model_sq, same["any_error"])
        r.update(rule_rows="same_rows", n_rule_reps=same["n_rule_reps"], n_model_keys=same["n_model_keys"])
        return r
    if cdef.input == "video":
        return {"better": None, "rule_rows": "none",
                "note": "후보가 채점된 같은 행의 규칙 결과가 없어 비교하지 않음(영상 후보는 행이 달라 전체 값으로 비교하지 않는다)"}
    r = compare_with_rules(model_sq, ((rule_res or {}).get("squat") or {}).get("any_error"))
    r.update(rule_rows="all_rule_reps", rule_rows_note="반복별 규칙 출력이 없어 규칙 전체 반복 값으로 비교(행 대조 안 됨)")
    return r


def final_latency(runs: Path, cands: dict, ids, seed) -> dict:
    """동률 규칙용 PC 처리 시간: full_train이 refit 모델로 잰 값(runs/full/latency). 그 값의 refit_hash가 지금
    refit(첫 시드)과 다르거나 없으면 None과 이유를 적는다(빠른 선별 aux 값으로 대신하지 않는다)."""
    out = {}
    for cid in ids:
        dirn = cands[cid].dirname
        p = Path(runs) / "full" / "latency" / f"{dirn}.json"
        rd = Path(runs) / "full" / "refit" / dirn / f"seed{seed}" / "done.json"
        rh = _read(rd).get("refit_hash") if rd.is_file() else None
        if not p.is_file():
            out[int(cid)] = {"ms_p50": None, "note": "full refit 모델의 처리 시간 미측정(full_train을 지금 코드로 다시 돌리면 잰다)"}
            continue
        d = _read(p)
        lat = d.get("latency") or {}
        if d.get("refit_hash") != rh:
            out[int(cid)] = {"ms_p50": None, "note": "처리 시간 파일의 refit_hash가 지금 refit과 다름(다시 재야 함)"}
            continue
        out[int(cid)] = {"ms_p50": lat.get("ms_p50"), "ms_p90": lat.get("ms_p90"), "size_mb": lat.get("size_mb"),
                         "backend": lat.get("backend"), "note": "full에서 고른 설정의 refit 모델(첫 시드), 더미 입력, CPU 1스레드"}
    return out


def final_eval_data(reps, cfg: dict) -> dict:
    """최종 관문 채점 데이터만: final(공개 정답 사람), test_own, test_own2. 학습 키는 쓰지 않는다.
    스모크는 final·본인 녹화를 요청하지 않는다: "final" 자리에 test 분할을 넣고 본인 녹화는 None(채점 안 함)."""
    if cfg.get("_smoke"):
        d = data_ms.build_data_ms(data_seed=int(cfg.get("data_seed", 0)), include_final=False, reps=reps)
        ev = {"final": _f32(d["test"]), "test_own": None, "test_own2": None}
        del d
        if cfg.get("_exercises"):
            ev["final"] = restrict_exercises(ev["final"], cfg["_exercises"])
        if cfg.get("_limits"):
            ev["final"] = limit_rows(ev["final"], cfg["_limits"]["eval"])
        return ev
    d = data_ms.build_data_ms(data_seed=int(cfg.get("data_seed", 0)), include_final=True, reps=reps)
    ev = {k: _f32(d[k]) for k in ("final",) + OWN_SPLITS}
    del d
    for k, split in ev.items():
        bad = sorted({str(m.get("split")) for m in split[2]} - {k})
        if bad:
            raise ValueError(f"{k}에 다른 분할 {bad}의 행이 있음")
    if cfg.get("_exercises"):
        ev = {k: restrict_exercises(v, cfg["_exercises"]) for k, v in ev.items()}
    if cfg.get("_limits"):
        ev = {k: limit_rows(v, cfg["_limits"]["eval"]) for k, v in ev.items()}
    return ev


NO_VIDEO_OWN = ("no_video", "영상 없음(본인 녹화 1은 원본 영상이 없어 영상 모델은 채점하지 않는다)")
SMOKE_OWN = ("skipped", "스모크: 본인 녹화는 채점하지 않음")
NO_CLIPS = ("no_clips", "영상 클립이 있는 행이 없음(클립 생성 여부를 확인할 것)")


def final_splits_for(cdef, ev: dict, clip_root: Path | None = None) -> dict:
    """후보가 채점할 분할: final, final_rule_rows(규칙과 같은 mendeley·rehab 스쿼트 행), test_own, test_own2.
    영상 후보는 클립이 있는 행만: final은 학습용 영상 소스의 클립 행, test_own2는 본인 녹화 2(own2)의 클립 행
    (설계 6.7 보충). test_own은 원본 영상이 없어 None("영상 없음"). 본인 녹화가 None(스모크)이면 그대로 None."""
    fr = ev["final"]
    rr = subset(fr, rule_rows(fr[2]))
    if cdef.input == "video":
        o2 = ev.get("test_own2")
        return {"final": video_split(fr, clip_root), "final_rule_rows": video_split(rr, clip_root),
                "test_own": None,
                "test_own2": None if o2 is None else video_split(o2, clip_root, FINAL_OWN_VIDEO_SOURCES)}
    return {"final": fr, "final_rule_rows": rr, "test_own": ev.get("test_own"), "test_own2": ev.get("test_own2")}


def final_none_status(cdef, name: str, smoke: bool) -> tuple:
    """채점할 분할이 None일 때의 상태: 스모크의 본인 녹화는 skipped, 영상 후보의 test_own은 "영상 없음"."""
    if smoke and name in OWN_SPLITS:
        return SMOKE_OWN
    if cdef.input == "video" and name == "test_own":
        return NO_VIDEO_OWN
    return ("no_rows", "채점할 행 없음")


def load_refit_predict(cdef, conf: dict, rdir: Path, cfg: dict, cache_dir: Path | None = None):
    """다시 학습한 모델(refit)을 불러 predict(split) -> {운동: 확률}을 돌려준다."""
    rf = _read(Path(rdir) / "refit.json")
    exercises = list(rf["exercises"])
    tcfg, _ = train_cfg(cdef, conf, cfg)
    if cdef.kind == "feature":
        from wom_ml import features as fe
        res = fe.load(rdir)

        def predict(split):
            exs = [ex for ex in res["exercises"] if len(st._rows(split, ex))]
            return fe.predict_probs(res, split, exs) if exs else {}
        return predict
    heads = {ex: len(ALL_HEAD_LABELS[ex]) for ex in exercises}
    device = torch.device(tcfg.get("device", st.DEFAULT_CFG_MS["device"]))
    m = cdef.build(heads, conf)
    probe = cd.conf_freeze(cdef, conf) == "probe"
    if probe:
        m = HeadOnly(m)
    m.load_state_dict(torch.load(Path(rdir) / "model.pt", map_location="cpu"))
    m.to(device).eval()
    ebs = int(tcfg.get("eval_batch_size", st.DEFAULT_CFG_MS["eval_batch_size"]))
    if probe:
        def predict(split):
            F = probe_features(m.model, split[0], device, ebs, cache_dir)
            return _predict_model(m, (F, split[1], split[2]), exercises, tcfg)
        return predict
    return lambda split: _predict_model(m, split, exercises, tcfg)


def _score_split(predict, split, th: dict, none_status: tuple = NO_VIDEO_OWN) -> dict:
    if split is None:
        return {"status": none_status[0], "note": none_status[1]}
    if isinstance(split[0], LazyClips) and len(split[2]) == 0:
        return {"status": NO_CLIPS[0], "note": NO_CLIPS[1]}
    if n_scorable(split) == 0:
        return {"status": "no_rows"}
    probs = predict(split)
    if not probs:
        return {"status": "no_rows"}
    sc = st.score(probs, split, th)
    sc["kind_f1_mean"] = kind_f1_mean(sc)
    sc["status"] = "ok"
    sc["exercises_without_head"] = sorted(ex for ex in ALL_HEAD_LABELS
                                          if ex not in probs and len(st._rows(split, ex)))
    return sc


def _mean_or_none(vals):
    v = [float(x) for x in vals if x is not None]
    return float(np.mean(v)) if v else None


def _agg_seeds(scores: list[dict]) -> dict:
    """시드별 채점 → 시드 평균: 운동 평균 AUC(±표준편차), 운동별(AUC·재현율·정상 헛경보율), 소스별, Mendeley 시점별."""
    ok = [s for s in scores if s.get("status") == "ok"]
    if not ok:
        first = scores[0] if scores else {}
        return {"status": first.get("status", "no_rows"), "note": first.get("note")}

    def ex_of(s, ex):
        return s["exercises"].get(ex) or {}

    def grp(s, ex, key, name):
        return ((ex_of(s, ex).get(key) or {}).get(name)) or {}
    m = [s.get("mean_any_auc") for s in ok]
    exs = sorted({ex for s in ok for ex in s["exercises"]})
    keys = ("any_auc", "recall", "normal_false_alarm_rate")
    by_ex = {ex: {**{k: _mean_or_none([ex_of(s, ex).get(k) for s in ok]) for k in keys},
                  "n": max(int(ex_of(s, ex).get("n") or 0) for s in ok)} for ex in exs}
    by_src, views = {}, {}
    for ex in exs:
        srcs = sorted({src for s in ok for src in (ex_of(s, ex).get("by_source") or {})})
        by_src[ex] = {src: {k: _mean_or_none([grp(s, ex, "by_source", src).get(k) for s in ok])
                            for k in ("auc", "recall", "normal_false_alarm_rate")} for src in srcs}
        vs = sorted({v for s in ok for v in (ex_of(s, ex).get("by_view") or {}) if v.startswith("mendeley/")})
        if vs:
            views[ex] = {v: _mean_or_none([grp(s, ex, "by_view", v).get("auc") for s in ok]) for v in vs}
    mv = [x for x in m if x is not None]
    return {"status": "ok", "n_seeds": len(ok), "mean_any_auc": _mean_or_none(m),
            "mean_any_auc_seed_std": float(np.std(mv)) if mv else None,
            "kind_f1_mean": _mean_or_none([s.get("kind_f1_mean") for s in ok]), "by_exercise": by_ex,
            "by_source": by_src, "mendeley_by_view": views,
            "exercises_without_head": sorted({ex for s in ok for ex in s.get("exercises_without_head", [])})}


def run_final_rules(ev: dict, out_dir: Path) -> dict:
    """0번 규칙: final의 mendeley·rehab 스쿼트 행(run_rules_eval)과 test_own·test_own2(rules_v2 본인 녹화 입력). 집계만."""
    from wom_ml import rules_v2 as rv

    out_dir = Path(out_dir)
    rows: dict = {}
    run_rules_eval({"final_rule_rows": ev["final"]}, out_dir / "public", rows_out=rows, force=True)
    res = {"final_rule_rows": _read(out_dir / "public" / "final_rule_rows.json")}
    inputs = {}
    for name, fn, d in (("test_own", rv.own_inputs, paths.PRIVATE_OWN),
                        ("test_own2", rv.own2_inputs, paths.PRIVATE_DEPTH3D)):
        if ev.get(name) is None:
            res[name] = {"status": "skipped", "note": "스모크: 본인 녹화는 채점하지 않음"}
            continue
        try:
            inputs[name] = fn(d)
        except (FileNotFoundError, OSError) as e:
            res[name] = {"status": "no_data", "reason": str(e).splitlines()[0]}
    if inputs:
        od = out_dir / "own"
        od.mkdir(parents=True, exist_ok=True)
        inp, outp = od / "input.json", od / "output.json"
        inp.write_text(json.dumps(rv.combined_input(inputs)), encoding="utf8")
        try:
            ra._load_rules_baseline().run_node(inp, outp, bundle=od / "run_rules.cjs")
            output = _read(outp)
            got = rv.collect(inputs, output)
        finally:
            inp.unlink(missing_ok=True)   # 좌표가 든 입력은 남기지 않는다
            outp.unlink(missing_ok=True)
        pred = {}
        for st_ in output["sets"]:
            sp, f = st_["file"].split("|", 1)
            for r in st_["reps"]:
                pred[(sp, f, r["index"])] = r
        for name, (_, items) in inputs.items():
            rows[name] = [(tuple(k), lab, pred[(name, *k)]) for k, lab in items]
        for name, met in got.items():
            res[name] = {"status": "ok", "squat": met, "n_reps_rules": len(inputs[name][1])}
            _write(od / f"{name}.json", res[name])
    res["_rows"] = rows   # 메모리 전용(반복별 규칙 출력). run_final이 꺼내 쓰고 파일에는 쓰지 않는다
    return res


def _rule_key(m: dict):
    """후보 채점 행 → 규칙 반복 키(run_rules_eval·rules_v2 입력과 같은 형식). 규칙이 없는 소스는 None."""
    src = m.get("source")
    if src == "mendeley":
        return (str(m["file"]), int(m["rep"]))
    if src == "rehab":
        from wom_ml import rules_v2 as rv
        return (rv.rehab_set_name(m), int(m["rep"]))
    if src in ("own", "own2"):
        return (str(m["file"]), int(m["index"]))
    return None


def rules_same_rows(items: list, meta: list[dict]) -> dict | None:
    """규칙 반복별 출력(items) 중 후보가 채점한 스쿼트 행(meta, 채점 가능만)과 키가 같은 반복만 다시 집계(설계 6.7 보충:
    규칙과의 비교는 같은 행끼리). 겹치는 반복이 없으면 None."""
    from wom_ml import rules_v2 as rv
    want = set()
    for m in meta:
        if m.get("exercise") == "squat" and m.get("scorable", True):
            k = _rule_key(m)
            if k is not None:
                want.add(k)
    sel = [(lab, out) for k, lab, out in items if tuple(k) in want]
    if not sel:
        return None
    met = rv.split_metrics([a for a, _ in sel], [b for _, b in sel])
    return {"any_error": met["any_error"], "n_rule_reps": len(sel), "n_model_keys": len(want)}


def run_final(cfg: dict, cands: dict, runs: Path, reps, clip_root: Path | None = None,
              allow_incomplete: bool = False) -> dict:
    """--stage final(설계 6.5·6.7 (4)): full_train이 끝난 후보 전부와 규칙을 final·test_own·test_own2로 **한 번만** 채점.
    추천은 채점 전에 full val로 정해 recommendation.json에 쓴다(final 점수는 고르는 데 쓰지 않는다).
    runs/final/LOCK이 있으면 거부(사람이 지워야 함). LOCK은 채점을 시작하기 전에 쓰므로 중간에 실패해도 남는다.
    --allow-incomplete는 쓸 수 없다. 후보는 full_pick.json의 picked 전부여야 하고, refit.json의 고르기 해시·설정이
    지금 full_rank·설정과 같아야 한다. 스모크(cfg _smoke)는 final 대신 test 분할로만 채점하고 "final 아님"을 적는다."""
    if allow_incomplete:
        raise ValueError("최종 관문은 모든 후보가 끝난 뒤 한 번만 채점한다 — --allow-incomplete는 final에서 쓸 수 없음")
    smoke = bool(cfg.get("_smoke"))
    runs = Path(runs)
    froot = runs / "final"
    lock = froot / "LOCK"
    if lock.exists():
        raise ValueError(f"최종 관문은 이미 채점했다({lock}) — 한 번만 채점한다. 다시 하려면 사람이 LOCK을 직접 지울 것")
    rank_p = runs / "full" / "full_rank.json"
    if not rank_p.is_file():
        raise ValueError(f"full_train이 끝나지 않음: {rank_p}가 없음")
    rank = _read(rank_p)
    fp_p = runs / "full_pick.json"
    if not fp_p.is_file():
        raise ValueError(f"{fp_p}가 없음 — full_pick·full_train을 먼저")
    fp = _read(fp_p)
    fp_warn = full_pick_flags(fp)
    if fp_warn:
        raise ValueError(f"full_pick.json이 미완료 상태로 만들어졌다({'; '.join(fp_warn)}) — 1·2단계를 다 끝내고 "
                         "full_pick부터 다시 돌린 뒤 최종 관문을 연다")
    picked = [int(c) for c in fp["picked"]]                          # full_rank의 picked가 아니라 full_pick 전체와 대조
    extra = sorted(set(int(c) for c in rank.get("picked") or []) - set(picked))
    if extra:
        raise ValueError(f"full_rank.json에 full_pick에 없는 후보 {extra}가 있음")
    ready, missing = [], []
    for e in rank["ranking"]:
        dirs = [runs / "full" / "refit" / cands[e["id"]].dirname / f"seed{s}" for s in cfg["seeds"]]
        ok = bool(e.get("complete")) and all((d / "done.json").is_file() and _read(d / "done.json").get("status") == "ok"
                                             for d in dirs)
        (ready if ok else missing).append(int(e["id"]))
    missing += [c for c in picked if c not in ready and c not in missing]
    if missing:
        raise ValueError(f"full_train이 끝나지 않은 후보: {sorted(missing)} — 최종 관문은 모든 후보가 끝난 뒤 한 번만")
    entries = [{**e, "family": cands[e["id"]].family()} for e in rank["ranking"] if int(e["id"]) in ready]
    # 다시 학습 결과가 지금 full_rank·설정과 같은지(고르기 해시·설정) 검사 — 다르면 채점하지 않고 멈춘다
    att = rank.get("attn_include")
    if "_attn_include" in cfg and att is not None and bool(cfg["_attn_include"]) != bool(att):
        raise ValueError(f"AttentiveSkel 결정이 full_train 때({att})와 지금({cfg['_attn_include']}) 다름")
    hcfg = {**cfg, "_attn_include": att if att is not None else cfg.get("_attn_include")}
    if clip_root is not None:
        hcfg["_clip_root"] = clip_root
    for e in entries:
        cdef = cands[int(e["id"])]
        if e["conf"] not in cdef.grid:
            raise ValueError(f"후보 {e['id']}: full_rank의 설정 {e['conf']}가 지금 설정 표에 없음")
        h = run_hash(cdef, e["conf"], hcfg)
        for sd in cfg["seeds"]:
            rf = _read(runs / "full" / "refit" / cdef.dirname / f"seed{sd}" / "refit.json")
            if rf.get("conf") != e["conf"]:
                raise ValueError(f"후보 {e['id']} seed{sd}: refit 설정 {rf.get('conf')}가 full_rank 설정 {e['conf']}와 다름")
            if rf.get("select_run_hash") != h:
                raise ValueError(f"후보 {e['id']} seed{sd}: refit의 고르기 해시가 지금 설정 해시와 다름")
    latency = final_latency(runs, cands, ready, cfg["seeds"][0])
    rec = choose_recommendation(entries, {k: v["ms_p50"] for k, v in latency.items() if v.get("ms_p50") is not None},
                                rank.get("common_val"))
    rec.update(decided_before_final_scoring=True, source="full/full_rank.json(full의 val)", pc_latency=latency,
               smoke=smoke)
    froot.mkdir(parents=True, exist_ok=True)
    _write(froot / "recommendation.json", rec)
    lock_note = ("smoke: final 아님(test 분할로 채점). " if smoke else "") + \
        "최종 관문은 한 번만. 다시 채점하려면 사람이 이 파일을 지워야 한다"
    _write(lock, {"status": "started", "time": time.strftime("%Y-%m-%d %H:%M:%S"), "candidates": ready, "note": lock_note})
    ev = final_eval_data(reps, cfg)
    cache = froot / "_feat_cache"
    rules = run_final_rules(ev, froot / "00_rules")
    rule_items = rules.pop("_rows", None) or {}
    per_cand, comp = {}, {}
    for cid in ready:
        cdef = cands[cid]
        e = next(x for x in entries if int(x["id"]) == cid)
        splits = final_splits_for(cdef, ev, clip_root)
        got = {name: [] for name in splits}
        for seed in cfg["seeds"]:
            rdir = runs / "full" / "refit" / cdef.dirname / f"seed{seed}"
            th = _read(rdir / "refit.json")["thresholds"]
            predict = load_refit_predict(cdef, e["conf"], rdir, cfg, cache)
            for name, sp in splits.items():
                sc = _score_split(predict, sp, th, final_none_status(cdef, name, smoke))
                _write(froot / cdef.dirname / f"seed{seed}" / f"{name}.json", sc)
                got[name].append(sc)
            del predict
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        agg = {name: _agg_seeds(v) for name, v in got.items()}
        per_cand[cdef.dirname] = {"id": cid, "name": cdef.name, "family": cdef.family(),
                                  "config_index": e["config_index"], "conf": e["conf"], **agg}
        comp[cdef.dirname] = {name: compare_rule_rows(cdef, agg[name], splits.get(name), rules.get(name),
                                                      rule_items.get(name)) for name in RULE_COMPARE_SPLITS}
    shutil.rmtree(cache, ignore_errors=True)
    s23_p = froot / "s23_latency.json"
    s23 = _read(s23_p) if s23_p.is_file() else {
        "status": "미측정", "note": "S23 처리 시간은 폰 연결이 필요해 final 단계에서 재지 않는다(나중에 이 파일로 채운다)"}
    summ = {"note": ("smoke: final 아님(test 분할로 채점, 본인 녹화 채점 안 함). " if smoke else "") +
                    "최종 관문 채점(한 번만). 추천은 full val로 채점 전에 정했다(recommendation.json). final 점수는 확인용",
            "smoke": smoke,
            "recommendation": rec, "candidates": per_cand, "rules": rules, "rules_comparison": comp,
            "pc_latency": latency, "s23_latency": s23, "seeds": cfg["seeds"],
            "splits": {"final": "공개 정답 데이터 final 사람(모든 운동)",
                       "final_rule_rows": "final 중 규칙이 채점하는 mendeley·rehab 스쿼트 행(규칙 비교용)",
                       "test_own": "본인 녹화 1", "test_own2": "본인 녹화 2"},
            "caveats": ["본인 녹화 두 개는 1·2차에서 결과를 봤고 규칙 임계값 결정에 영향을 줬다(완전히 새 시험이 아님, 설계 6.5)",
                        "영상 후보는 클립이 있는 행만 채점한다(관절 후보와 행이 다름). 본인 녹화 2(test_own2)는 영상 클립이 "
                        "있는 행으로 채점하고, 본인 녹화 1(test_own)은 원본 영상이 없어 \"영상 없음\"",
                        "규칙의 본인 녹화 반복 집합은 rules_v2 입력(모델 평가 반복보다 조금 많을 수 있음)",
                        "16번(합치기)은 제대로 학습 후보가 아니라 최종 관문에서 빠진다"]}
    _write(froot / "final_summary.json", summ)
    _write(lock, {"status": "done", "time": time.strftime("%Y-%m-%d %H:%M:%S"), "candidates": ready, "note": lock_note})
    print(f"최종 관문 채점 끝: 후보 {ready}, 추천 {rec['recommended_ids']}(full val 기준). 결과는 final/final_summary.json",
          flush=True)
    return summ


def measured_epoch_s(stage1_root: Path, cands: dict) -> dict:
    """1단계 실측 1 epoch 시간(done.json seconds / epochs_run, 점수는 읽지 않음). 특징 모델은 실행 1회 전체."""
    out = {}
    for cid, c in cands.items():
        if c.kind == "rules":
            continue
        secs = []
        for p in (Path(stage1_root) / c.dirname).glob("c*/seed*/done.json"):
            d = _read(p)
            if d.get("status") != "ok" or not d.get("seconds"):
                continue
            secs.append(float(d["seconds"]) / (1 if c.kind == "feature" else max(1, int(d.get("epochs_run") or 1))))
        if secs:
            out[cid] = float(np.mean(secs))
    return out


def _conf_epoch_s(c, gid: int, conf: dict, cfg: dict, meas: dict) -> tuple[float | None, str]:
    """설정 하나의 1 epoch 시간: 1단계 실측(screening 설정과 학습 방식이 같을 때) → yaml timing(그 설정 번호) →
    같은 학습 방식의 다른 설정 번호. probe는 머리 epoch(yaml probe_head_epoch_s)."""
    tm = cfg.get("timing") or {}
    cat = cd.epoch_category(c, conf)
    if cat == "probe":
        return float(tm.get("probe_head_epoch_s", 10)), "probe 머리"
    m = meas.get(c.id)
    if m is not None and m[1] == cat:
        return m[0], "1단계 실측"
    es = tm.get("epoch_s") or {}
    if f"{c.id}/{gid}" in es:
        return float(es[f"{c.id}/{gid}"]), "yaml timing"
    for k, g in enumerate(c.conf_ids()):
        if f"{c.id}/{g}" in es and cd.epoch_category(c, c.grid[k]) == cat:
            return float(es[f"{c.id}/{g}"]), "yaml timing(같은 방식)"
    return None, "없음"


def _print_full_plan(cfg: dict, cands: dict, runs: Path) -> None:
    """full_train 예상 시간(설정마다 학습 방식에 맞는 epoch 시간 x full epoch 규칙). 고르기 = 설정 4 x 시드 3(보통 =
    상한 x early_stop_fraction, 최대 = 상한), probe는 몸통 특징 추출 1회를 더한다. 다시 학습 = 시드 3 x
    (보통 epoch - patience) x 행 비율(100/70), 설정은 4개 평균으로 어림."""
    fp = Path(runs) / "full_pick.json"
    ids = [int(c) for c in _read(fp)["picked"]] if fp.is_file() else [c for c in sorted(cands) if cands[c].kind != "rules"]
    scr = load_config(profile="screening")
    scands = cd.load_candidates(scr)
    meas = {cid: (v, cd.epoch_category(scands[cid], scands[cid].grid[0]))
            for cid, v in measured_epoch_s(Path(runs) / "stage1", scands).items()}
    tm = cfg.get("timing") or {}
    frac = float(tm.get("early_stop_fraction", 0.7))
    ns = len(cfg["seeds"])
    print(f"full_train 계획: 후보 {ids}{'' if fp.is_file() else '(full_pick 없음 — 모든 후보 예상)'}, 시드 {cfg['seeds']}")
    tot = tot_max = 0.0
    for cid in ids:
        c = cands[cid]
        sel = sel_max = ref = 0.0
        srcs, extract = set(), 0.0
        for k, gid in enumerate(c.conf_ids()):
            conf = c.grid[k]
            es, src = _conf_epoch_s(c, gid, conf, cfg, meas)
            srcs.add(src)
            if es is None:
                continue
            if c.kind == "feature":
                run = es if cid not in meas else meas[cid][0]
                sel, sel_max, ref = sel + run * ns, sel_max + run * ns, ref + run * REFIT_ROWS_FACTOR * ns / len(c.grid)
                continue
            t, _ = train_cfg(c, conf, cfg)
            E, P = int(t["max_epochs"]), int(t["patience"])
            sel += es * E * frac * ns
            sel_max += es * E * ns
            ref += es * REFIT_ROWS_FACTOR * max(1.0, E * frac - P) * ns / len(c.grid)
            if cd.epoch_category(c, conf) == "probe" and not extract:
                extract = float((tm.get("epoch_s") or {}).get(f"{cid}/{gid}", 0.0))   # 특징 추출 1회(캐시)
        sel, sel_max = sel + extract, sel_max + extract
        tot += sel + ref
        tot_max += sel_max + ref
        print(f"  {c.dirname}: 설정 {len(c.grid)} x 시드 {ns}, 고르기 {_h(sel)}(최대 {_h(sel_max)}), 다시 학습 {_h(ref)}"
              f" [epoch 시간: {', '.join(sorted(srcs))}]")
    print(f"  합계 예상 {_h(tot)} (최대 {_h(tot_max)})")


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
def estimate_run_s(cdef, gid: int, conf: dict, cfg: dict) -> tuple[float, float] | None:
    """실측 1 epoch 시간(yaml timing.epoch_s, '후보/설정 번호')으로 실행 1회의 (보통, 최대) 초.
    보통 = 상한 epoch x early_stop_fraction, 최대 = 상한 epoch. probe는 특징 추출 1회 + 머리 epoch."""
    tm = cfg.get("timing") or {}
    es = (tm.get("epoch_s") or {}).get(f"{cdef.id}/{gid}")
    if es is None:
        return None
    es = float(es)
    if cdef.kind == "feature":
        return es, es
    tcfg, _ = train_cfg(cdef, conf, cfg)
    E = int(tcfg.get("max_epochs", st.DEFAULT_CFG_MS["max_epochs"]))
    frac = float(tm.get("early_stop_fraction", 0.7))
    if cd.epoch_category(cdef, conf) == "probe":
        head = float(tm.get("probe_head_epoch_s", 10))
        return es + head * E * frac, es + head * E
    return es * E * frac, es * E


def _h(sec: float) -> str:
    return f"{sec / 3600:.1f}h"


def _print_plan(stage: str, cfg: dict, cands: dict, ids, runs: Path) -> None:
    """계획 + 실측 epoch 시간 기반 단계별 예상 시간(1단계 목표 약 10h, 2단계 약 24h)."""
    print(f"단계 {stage}, 프로필 {cfg.get('profile')}, 시드 {cfg['seeds']}, 결과 폴더 {runs}"
          + (" [smoke]" if cfg.get("_smoke") else ""))
    nseed = len(cfg["seeds"])
    tot_t = tot_m = 0.0
    n = 0
    per_cand: dict[int, tuple[float, float]] = {}
    for cid in ids:
        c = cands[cid]
        if c.kind == "rules":
            print(f"  {c.dirname}: 규칙(학습 없음, mendeley·rehab 스쿼트만)")
            continue
        ct = cm = 0.0
        unknown = False
        for k, gid in enumerate(c.conf_ids()):
            est = estimate_run_s(c, gid, c.grid[k], cfg)
            if est is None:
                unknown = True
                continue
            ct += est[0] * nseed
            cm += est[1] * nseed
        per_cand[cid] = (ct / max(nseed, 1), cm / max(nseed, 1))
        k = len(c.grid) * nseed
        n += k
        tot_t += ct
        tot_m += cm
        tcfg, _ = train_cfg(c, c.grid[0], cfg)
        ep = "" if c.kind == "feature" else f", epoch 상한 {tcfg.get('max_epochs')}/참을성 {tcfg.get('patience')}"
        print(f"  {c.dirname}: 입력 {c.input}, 설정 c{c.conf_ids()} x 시드 {nseed} = {k}회{ep}, "
              f"예상 {_h(ct)} (최대 {_h(cm)})" + (" [실측 없음 포함]" if unknown else ""))
    print(f"  1단계 학습 {n}회, 예상 {_h(tot_t)} (최대 {_h(tot_m)})")
    # 2단계: 순위가 있으면 그 고르기로, 없으면 가장 비싼/싼 경우
    tm = cfg.get("timing") or {}
    fj, fv = int(tm.get("folds_joint", 7)), int(tm.get("folds_video", 3))
    ff = float(tm.get("loso_fold_fraction", 0.9))
    s2 = cfg.get("stage2", {})
    nj, nv = int(s2.get("n_joint", 4)), int(s2.get("n_video", 2))
    cost = {cid: (v[0] * ff * nseed * (fv if cands[cid].family() == "video" else fj),
                  v[1] * ff * nseed * (fv if cands[cid].family() == "video" else fj)) for cid, v in per_cand.items()}
    joint = sorted((c for c in cost if cands[c].family() == "joint"), key=lambda c: cost[c][0])
    video = sorted((c for c in cost if cands[c].family() == "video"), key=lambda c: cost[c][0])
    rank_p = Path(runs) / "stage1" / "stage1_rank.json"
    if rank_p.is_file():
        pick = pick_stage2(_read(rank_p), cands, nj, nv)
        chosen = [c for c in pick["joint"] + pick["video"] if c in cost]
        t = sum(cost[c][0] for c in chosen)
        m = sum(cost[c][1] for c in chosen)
        print(f"  2단계(순위 기준 {chosen}): fold 관절 {fj}개·영상 {fv}개, 예상 {_h(t)} (최대 {_h(m)})")
    for label, js, vs in (("가장 비싼 경우", joint[-nj:], video[-nv:]), ("가장 싼 경우", joint[:nj], video[:nv])):
        chosen = js + vs
        t = sum(cost[c][0] for c in chosen)
        m = sum(cost[c][1] for c in chosen)
        print(f"  2단계 {label} {chosen}: 예상 {_h(t)} (최대 {_h(m)})")
    for cid in sorted(cost, key=lambda c: -cost[c][0]):
        print(f"    2단계 후보 {cands[cid].dirname}: {_h(cost[cid][0])} (최대 {_h(cost[cid][1])})")


REPORT_MD = ML.parent / "docs" / "model-selection-results.md"
REPORT_PDF = ML.parent / "reports" / "모델 선정 비교 결과.pdf"


def report_defaults(runs: Path, smoke: bool) -> tuple[Path, Path]:
    """보고서 기본 출력. 스모크는 커밋 대상(docs/model-selection-results.md)을 덮지 않게 스모크 결과 폴더 아래 report/."""
    if smoke:
        d = Path(runs) / "report"
        return d / REPORT_MD.name, d / REPORT_PDF.name
    return REPORT_MD, REPORT_PDF


def run_report(runs: Path, out_md=None, out_pdf=None, no_pdf: bool = False, smoke: bool = False) -> int:
    """--stage report(Task 22): 결과 파일로 보고서(md)를 만들고 PDF(Chrome 헤드리스)로 바꾼다. 단계가 안 끝난 절은 "아직 실행 전".
    smoke면 기본 출력이 스모크 결과 폴더 아래(report_defaults)다."""
    from wom_ml import report_ms
    def_md, def_pdf = report_defaults(runs, smoke)
    md = Path(out_md) if out_md else def_md
    md.parent.mkdir(parents=True, exist_ok=True)
    md.write_text(report_ms.build_report(runs), encoding="utf-8")
    print(f"보고서(md): {md}", flush=True)
    if not no_pdf:
        import md2pdf
        pdf = md2pdf.md_to_pdf(md, Path(out_pdf) if out_pdf else def_pdf)
        print(f"보고서(pdf): {pdf} ({pdf.stat().st_size} bytes)", flush=True)
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="모델 선정 실행기(1·2단계, 보조 평가, 제대로 학습, 최종 관문)")
    ap.add_argument("--stage", required=True, choices=STAGES)
    ap.add_argument("--candidates", default=None, help="쉼표로 구분한 후보 번호(기본: 전부)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--config", default=None)
    ap.add_argument("--runs", default=None, help="결과 폴더(기본: 설정의 runs_dir, 스모크는 runs/ms_smoke)")
    ap.add_argument("--aux-pose-dir", default=None, help="aux 입력(plan.json, segments/, ref/) 폴더(기본 data/interim/pose_aux)")
    ap.add_argument("--aux-prepare", action="store_true", help="aux 입력 계획·참고 사진 목록만 만든다(GPU 없음)")
    ap.add_argument("--out-md", default=None, help="report: 마크다운 출력(기본 docs/model-selection-results.md, 커밋 대상. "
                                                   "--smoke면 스모크 결과 폴더/report/)")
    ap.add_argument("--out-pdf", default=None, help="report: PDF 출력(기본 reports/모델 선정 비교 결과.pdf, 커밋 안 함. "
                                                    "--smoke면 스모크 결과 폴더/report/)")
    ap.add_argument("--no-pdf", action="store_true", help="report: PDF를 만들지 않는다")
    ap.add_argument("--allow-incomplete", action="store_true",
                    help="앞 단계가 다 끝나지 않아도 진행(결과 파일에 표시). 기본은 멈춘다")
    a = ap.parse_args(argv)
    cpath = Path(a.config) if a.config else None
    # full_pick은 빠른 선별 결과를 검사하므로 screening, full_train·final은 제대로 학습(full) 프로필을 강제한다.
    prof = {"full_pick": "screening", "full_train": "full", "final": "full"}.get(a.stage)
    cfg = load_config(cpath, profile=prof)
    cands = full_cands = cd.load_candidates(cfg)
    if a.smoke:
        cfg, cands = apply_smoke(cfg, cands)
    # 결과 폴더: full_train·final도 빠른 선별 폴더(runs/ms) 아래 full/·final/에 쓴다(full_pick.json을 읽는다)
    base_cfg = load_config(cpath, profile="screening") if prof == "full" else cfg
    runs = resolve_runs(base_cfg, a.smoke, a.runs)
    if a.stage == "final" and not a.smoke and runs.resolve() != resolve_runs(base_cfg, False, None).resolve():
        raise ValueError(f"final은 기본 결과 폴더({resolve_runs(base_cfg, False, None)})에서만 돈다(지금 {runs}) — "
                         "실데이터 최종 관문은 정식 경로 한 곳에서 한 번만")
    ids = sorted(cands) if a.candidates is None else [int(x) for x in a.candidates.split(",") if x.strip()]
    unknown = [i for i in ids if i not in cands]
    if unknown:
        raise ValueError(f"모르는 후보 번호: {unknown}")
    if a.stage == "report":   # GPU·데이터 없음: 결과 파일만 읽는다(final은 LOCK이 done일 때만)
        return run_report(runs, a.out_md, a.out_pdf, a.no_pdf, smoke=a.smoke)
    if a.aux_prepare:
        print(json.dumps(aux_prepare(), ensure_ascii=False), flush=True)
        return 0
    if a.dry_run:
        if a.stage == "full_train":
            _print_full_plan(cfg, cands, runs)
        else:
            _print_plan(a.stage, cfg, cands, ids, runs)
        return 0
    if a.stage == "full_pick":   # GPU·데이터 없음: 결과 파일만 읽는다
        cfg["_attn_include"] = attn_include(runs, bool(cfg.get("_smoke")))
        run_full_pick(cfg, cands, runs, a.allow_incomplete)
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
    cfg["_attn_include"] = inc   # 실행 해시에 들어간다
    print(f"AttentiveSkel {'포함' if inc else '제외'}(attn_decision)", flush=True)
    if a.stage == "stage1":
        if cfg.get("_smoke") and torch.cuda.is_available():
            measure_heads_memory(full_cands, ids, runs / "mem_probe_19heads.json")  # 스모크도 모든 설정을 잰다
        data = prepare_data(reps, cfg, attn_include=inc)
        run_stage1(cfg, cands, ids, runs, data)
        return 0
    if a.stage == "aux":
        run_aux(cfg, cands, runs, reps, inc, None if a.candidates is None else ids,
                aux_pose=Path(a.aux_pose_dir) if a.aux_pose_dir else None)
        return 0
    if a.stage == "full_train":
        run_full_train(cfg, cands, runs, reps, inc, None if a.candidates is None else ids,
                       allow_incomplete=a.allow_incomplete)
        return 0
    if a.stage == "final":
        run_final(cfg, cands, runs, reps, allow_incomplete=a.allow_incomplete)
        return 0
    run_stage2(cfg, cands, runs, reps, inc, None if a.candidates is None else ids,
               allow_incomplete=a.allow_incomplete)
    return 0


if __name__ == "__main__":
    sys.exit(main())
