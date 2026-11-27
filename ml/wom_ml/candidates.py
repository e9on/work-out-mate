"""모델 선정 후보 등록(설계 5절, Task 19). 실행기(scripts/run_selection.py)가 이 표를 돌며 학습·채점한다.

CANDIDATES: {번호: CandidateDef}. 번호·이름·입력은 설계 5절 표와 같다(16번 합치기는 실행기 2단계가 확률 평균으로 만든다).
- input: "joint"(관절 (N,64,17,3)), "feature"(관절 → 각도 특징, 후보 1·2), "heatmap"(관절 → 모델 안 열 지도, 12),
  "video"(클립 (N,16,3,224,224) uint8, 13~15).
- kind: 실행기가 학습 방법을 고르는 값.
  - "rules": 0번 규칙(rules_v2 재사용). 학습 없음, 스쿼트만, 순위 후보가 아니라 비교 기준선.
  - "feature": features.fit_feature_model(kind=lr|lgbm). 설정 하나 = 그 설정 하나만 든 그리드(운동마다 같은 설정).
  - "nn": select_train.fit_multi로 끝까지 학습.
  - "pretrained": 사전학습 몸통(9~11, 13~15). 설정의 freeze가 "probe"면 몸통 특징을 한 번만 계산해 머리만 학습하고,
    "full"이면 fit_multi로 전체 학습. 가중치가 없으면 build가 NoWeightsError/FileNotFoundError → 실행기가 skipped_no_weights.
- build(heads, conf) -> nn.Module: conf에서 학습 키(TRAIN_KEYS)를 뺀 나머지가 모델 인자다.
- grid: 설정 후보 목록(최대 8개, 설계 6.2). 값은 configs/model_selection.yaml에서 읽는다(커밋한 뒤 실행).
- train: 그 후보의 학습 기본값(배치·AMP·grad_accum·평가 배치·OOM 대체 배치). yaml의 후보별 train이 덮어쓴다.
"""
from __future__ import annotations

import dataclasses
from pathlib import Path
from typing import Callable, Literal

import yaml

from wom_ml import paths

CONFIG = paths.ML_ROOT / "configs" / "model_selection.yaml"
MAX_GRID = 8  # 설계 6.2: 후보마다 설정 후보 최대 8개
# conf에서 모델 인자가 아니라 학습 설정으로 가는 키
TRAIN_KEYS = frozenset({"lr", "weight_decay", "batch_size", "grad_accum", "amp", "eval_batch_size",
                        "oom_fallback_batch", "max_epochs", "patience"})
Input = Literal["joint", "feature", "video", "heatmap"]


@dataclasses.dataclass(frozen=True)
class CandidateDef:
    id: int
    name: str
    input: Input
    build: Callable | None
    grid: list[dict]
    kind: str = "nn"
    train: dict = dataclasses.field(default_factory=dict)
    grid_ids: tuple = ()   # grid 각 항목의 원래(full) 설정 번호. 결과 폴더 c<번호>에 쓴다(프로필이 달라도 섞이지 않게)

    def conf_ids(self) -> list[int]:
        return list(self.grid_ids) if self.grid_ids else list(range(len(self.grid)))

    @property
    def dirname(self) -> str:
        return f"{self.id:02d}_{self.name}"

    def family(self) -> str:
        """2단계 고르기용 묶음: 관절(joint·feature·heatmap) / 영상 / 규칙."""
        if self.kind == "rules":
            return "rules"
        return "video" if self.input == "video" else "joint"


def model_kwargs(conf: dict) -> dict:
    return {k: v for k, v in conf.items() if k not in TRAIN_KEYS}


def train_kwargs(conf: dict) -> dict:
    return {k: v for k, v in conf.items() if k in TRAIN_KEYS}


# ---------------------------------------------------------------- build 함수(무거운 import는 안에서)
def _gru(heads, conf):
    from wom_ml.models.small import SmallGRU
    return SmallGRU(heads, **model_kwargs(conf))


def _tcn(heads, conf):
    from wom_ml.models.seq import TCN
    return TCN(heads, **model_kwargs(conf))


def _transformer(heads, conf):
    from wom_ml.models.seq import TinyTransformer
    return TinyTransformer(heads, **model_kwargs(conf))


def _stgcn(heads, conf):
    from wom_ml.models.gcn import STGCN
    return STGCN(heads, **model_kwargs(conf))


def _ctrgcn(heads, conf):
    from wom_ml.models.gcn import CTRGCN
    return CTRGCN(heads, **model_kwargs(conf))


def _effgcn(heads, conf):
    from wom_ml.models.gcn import EfficientGCN
    return EfficientGCN(heads, **model_kwargs(conf))


def _mb(freeze: str):
    def build(heads, conf):
        from wom_ml.models import motionbert as mb
        kw = model_kwargs(conf)
        kw.pop("freeze", None)
        return mb.MotionBertClassifier(heads, mb.DEFAULT_WEIGHTS, freeze, head="joint_mlp", **kw)
    return build


def _agformer(heads, conf):
    from wom_ml.models import pretrained_skel as ps
    kw = model_kwargs(conf)
    return ps.AGFormerClassifier(heads, ps.DEFAULT_WEIGHTS, freeze=kw.pop("freeze", "probe"), **kw)


def _posec3d(heads, conf):
    from wom_ml.models.posec3d import PoseC3D
    return PoseC3D(heads, **model_kwargs(conf))


def _video(arch: str):
    def build(heads, conf):
        from wom_ml.models import video as vd
        kw = model_kwargs(conf)
        return vd.VideoClassifier(heads, arch, vd.ARCHS[arch]["default_weights"], freeze=kw.pop("freeze", "probe"), **kw)
    return build


def _video_train(arch: str) -> dict:
    """영상 학습 기본값: video.train_defaults(arch)의 batch/grad_accum + AMP(설계 5절 15번 '배치를 줄여')."""
    from wom_ml.models.video import ARCHS
    a = ARCHS[arch]
    return {"batch_size": a["batch_size"], "grad_accum": a["grad_accum"], "amp": True, "eval_batch_size": 16,
            "oom_fallback_batch": max(1, a["batch_size"] // 2)}


_JOINT_TRAIN = {"batch_size": 64, "eval_batch_size": 256, "oom_fallback_batch": 32}
# 사전학습 관절 몸통 full: v2 R17(full 배치 ≤ 16), OOM이면 8.
_PRETRAINED_TRAIN = {"batch_size": 16, "eval_batch_size": 128, "oom_fallback_batch": 8}
# PoseC3D: Task 17 측정(AMP 배치 32 = 5.9GB) → AMP, 배치 32, OOM이면 16.
_POSEC3D_TRAIN = {"batch_size": 32, "eval_batch_size": 32, "amp": True, "oom_fallback_batch": 16}


def _base_table() -> list[CandidateDef]:
    J, V = dict(_JOINT_TRAIN), _video_train
    return [
        CandidateDef(0, "rules", "joint", None, [], "rules"),
        CandidateDef(1, "feat_lr", "feature", None, [], "feature"),
        CandidateDef(2, "feat_lgbm", "feature", None, [], "feature"),
        CandidateDef(3, "gru", "joint", _gru, [], "nn", J),
        CandidateDef(4, "tcn", "joint", _tcn, [], "nn", J),
        CandidateDef(5, "transformer", "joint", _transformer, [], "nn", J),
        CandidateDef(6, "stgcn", "joint", _stgcn, [], "nn", J),
        CandidateDef(7, "ctrgcn", "joint", _ctrgcn, [], "nn", J),
        CandidateDef(8, "efficientgcn_b0", "joint", _effgcn, [], "nn", J),
        CandidateDef(9, "motionbert_probe", "joint", _mb("probe"), [], "pretrained", dict(_PRETRAINED_TRAIN)),
        CandidateDef(10, "motionbert_full", "joint", _mb("full"), [], "pretrained", dict(_PRETRAINED_TRAIN)),
        CandidateDef(11, "motionagformer", "joint", _agformer, [], "pretrained", dict(_PRETRAINED_TRAIN)),
        CandidateDef(12, "posec3d", "heatmap", _posec3d, [], "nn", dict(_POSEC3D_TRAIN)),
        CandidateDef(13, "tsm_mbv2", "video", _video("tsm_mbv2"), [], "pretrained", V("tsm_mbv2")),
        CandidateDef(14, "x3d_s", "video", _video("x3d_s"), [], "pretrained", V("x3d_s")),
        CandidateDef(15, "videomae_s", "video", _video("videomae_s"), [], "pretrained", V("videomae_s")),
    ]


def conf_freeze(cdef: CandidateDef, conf: dict) -> str | None:
    """설정의 몸통 고정 방식. 9번은 언제나 probe, 10번은 언제나 full, 나머지 pretrained는 conf["freeze"](기본 probe)."""
    if cdef.kind != "pretrained":
        return None
    if cdef.id == 9:
        return "probe"
    if cdef.id == 10:
        return "full"
    return conf.get("freeze", "probe")


def validate_grids(cands: dict[int, CandidateDef]) -> None:
    for c in cands.values():
        if len(c.grid) > MAX_GRID:
            raise ValueError(f"후보 {c.id} {c.name}의 설정 후보가 {len(c.grid)}개 > 최대 {MAX_GRID}개(설계 6.2)")
        if c.kind != "rules" and not c.grid:
            raise ValueError(f"후보 {c.id} {c.name}의 설정 후보가 없음")
        for g in c.grid:
            if not isinstance(g, dict):
                raise ValueError(f"후보 {c.id} 설정은 dict여야 함: {g!r}")


PROFILE_KEYS = ("runs_dir", "seeds", "stage2")


def apply_profile(cfg: dict) -> dict:
    """cfg["profile"](기본 screening)의 값을 덮어쓴다: runs_dir·seeds·stage2, 후보별 설정 하나(pick) 또는 여러 개(select),
    epoch 규칙. 빠른 선별(screening) — 사용자 결정 2026-11-27. full은 제대로 학습(설계 6.7 (3)): 후보마다 설정 4개(select),
    시드 3개, epoch 공통 규칙."""
    if cfg.get("_profile_applied"):
        return cfg
    name = cfg.get("profile", "screening")
    profs = cfg.get("profiles") or {}
    if name not in profs:
        raise ValueError(f"모르는 프로필: {name} (있는 것: {sorted(profs)})")
    pr = profs[name] or {}
    out = {**cfg, "_profile_applied": True, "profile": name}
    for k in PROFILE_KEYS:
        if k in pr:
            out[k] = {**cfg.get(k, {}), **pr[k]} if isinstance(pr[k], dict) else pr[k]
    out["_pick"] = {int(k): int(v) for k, v in (pr.get("pick") or {}).items()}
    out["_select"] = {int(k): [int(i) for i in v] for k, v in (pr.get("select") or {}).items()}
    out["_epoch_rule"] = pr.get("epochs") or {}
    return out


def epoch_category(cdef: "CandidateDef", conf: dict) -> str | None:
    """epoch 규칙 묶음: scratch(처음부터 학습), probe(사전학습 고정), full(사전학습·영상 전체). 특징·규칙은 None."""
    if cdef.kind == "nn":
        return "scratch"
    if cdef.kind == "pretrained":
        return conf_freeze(cdef, conf)
    return None


def load_candidates(cfg: dict | None = None, path: Path | None = None) -> dict[int, CandidateDef]:
    """yaml(cfg 또는 path, 기본 configs/model_selection.yaml)의 후보별 grid·train을 표에 채운다.
    grid 검사(최대 8개)는 원래 grid로 하고, 프로필 pick이 있으면 그 설정 하나만 남긴다(grid_ids에 원래 번호)."""
    if cfg is None:
        cfg = yaml.safe_load(Path(path or CONFIG).read_text(encoding="utf8"))
        if "profiles" in cfg:
            cfg = apply_profile(cfg)
    ccfg = {int(k): v or {} for k, v in (cfg.get("candidates") or {}).items()}
    out = {}
    for c in _base_table():
        cc = ccfg.get(c.id, {})
        grid = [dict(g or {}) for g in cc.get("grid", [])]
        out[c.id] = dataclasses.replace(c, grid=grid, train={**c.train, **(cc.get("train") or {})})
    unknown = set(ccfg) - set(out)
    if unknown:
        raise ValueError(f"설정에 모르는 후보 번호: {sorted(unknown)}")
    validate_grids(out)
    pick = cfg.get("_pick") or {}
    select = cfg.get("_select") or {}
    if select:   # 설계 6.7 (3): 모든 후보가 같은 개수, 번호 중복 없음
        need = sorted(c for c, d in out.items() if d.kind != "rules")
        if sorted(select) != need:
            raise ValueError(f"select에 빠지거나 모르는 후보: {sorted(set(need) ^ set(select))}")
        if len({len(v) for v in select.values()}) != 1:
            raise ValueError(f"select의 설정 개수가 후보마다 다름: { {c: len(v) for c, v in select.items()} }")
    for cid, c in list(out.items()):
        if c.kind == "rules":
            continue
        if cid in select:
            ix = select[cid]
            if len(set(ix)) != len(ix) or not all(0 <= i < len(c.grid) for i in ix):
                raise ValueError(f"후보 {cid}의 select {ix}가 grid 범위 밖이거나 중복")
            out[cid] = dataclasses.replace(c, grid=[c.grid[i] for i in ix], grid_ids=tuple(ix))
        elif cid in pick:
            i = pick[cid]
            if not 0 <= i < len(c.grid):
                raise ValueError(f"후보 {cid}의 pick {i}가 grid 범위 밖")
            out[cid] = dataclasses.replace(c, grid=[c.grid[i]], grid_ids=(i,))
        else:
            out[cid] = dataclasses.replace(c, grid_ids=tuple(range(len(c.grid))))
    return out


CANDIDATES: dict[int, CandidateDef] = load_candidates() if CONFIG.is_file() else {c.id: c for c in _base_table()}
