"""후보 11: 사전학습 MotionAGFormer 몸통 + v2 joint_mlp 머리(AGFormerClassifier).

후보 9·10은 새 코드 없이 `motionbert.MotionBertClassifier(head="joint_mlp", freeze="probe"/"full")`를 쓴다.

입력 (B,T,17,3) [x,y,conf] (H36M 17점, crop_scale) -> 몸통 표현 (B,T,17,512)(rep_logit 출력, tanh)
-> 시간만 평균 (B,17,512) -> motionbert._joint_mlp(Flatten->Linear(17*512->2048)->BatchNorm->ReLU->Dropout(0.5)->Linear)
-> (B, 칸 수). 머리 모양은 v2 joint_mlp와 같다(함수를 그대로 재사용).

길이 처리(T=64 -> 사전학습 길이): MotionAGFormer의 시간 쪽 그래프 GCN(graph.py)은 BatchNorm1d(num_nodes=n_frames)를
쓴다. 즉 가중치 모양이 프레임 수(XS 27, S 81, B/L 243)에 묶여 있어서, MotionBERT처럼 위치 임베딩 앞쪽만 잘라 쓰는 것이
안 된다(이 몸통에는 시간 위치 임베딩이 없고 pos_embed는 관절 17칸뿐이다). 가중치를 건드리지 않으려고 입력 시간 축을
선형 보간(align_corners=True)으로 n_frames로 맞춘다. 우리 조각은 이미 길이와 상관없이 64프레임으로 다시 뽑은 것이라
(dataset.resample) 시간 속도가 실제 초와 무관하므로, 64->81 보간이 의미를 바꾸지 않는다. 기본 변형은 S(81프레임,
4.8M, dim 64, 26층): 8GB GPU와 작은 데이터에 B/L(243프레임, 3.8배 늘림)보다 맞는다. 변형은 `variant`로 바꾼다.

고정 모드(freeze): motionbert와 같은 이름·동작.
- probe: 몸통 전부 고정·항상 eval·no_grad, 머리만 학습.
- full : 전부 학습, 몸통 학습률은 머리의 1/10 -> `param_groups(lr)`. (11번 probe/full은 Task 19에서 각각 후보로 센다.)

가중치: 없으면 NoWeightsError(FileNotFoundError 하위, status="skipped_no_weights"). `build_or_skip`은 (모델|None, 상태)를 준다.
체크포인트 형식은 업스트림 train.py와 같은 {'model': {'module.'+키: 값}, 'min_mpjpe': numpy 스칼라, ...}. 외부 파일이라
torch.load(weights_only=True)로만 읽고, numpy 스칼라 허용 목록은 motionbert와 같은 최소 전역만 로드 동안 허용한다.

third_party/MotionAGFormer(Apache-2.0)는 수정하지 않는다. 그 파일들이 `from model.modules...`로 서로를 부르므로 불러오는
동안만 sys.path에 그 루트를 더하고, 끝나면 sys.path와 'model*' 이름을 원래대로 되돌린다.

출처와 라이선스: TaatiTeam/MotionAGFormer (Apache-2.0, 커밋 4756fd1). 이 파일은 그 코드를 복사하지 않고 경로로 불러 쓰는
감싸개다(업스트림 코드는 gitignore인 ml/third_party/에만 있고 커밋하지 않는다). 업스트림에는 NOTICE 파일이 없다(확인함).
나중에 업스트림 코드나 그 코드로 만든 모델을 함께 배포할 때를 위해 라이선스 전문을 `ml/licenses/MotionAGFormer-LICENSE.txt`에
그대로 옮겨 커밋해 둔다(Apache-2.0 4(a): 배포물에 라이선스 사본 포함).
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Literal

import torch
import torch.nn.functional as F
from torch import nn

from wom_ml import paths
from wom_ml.models.motionbert import BACKBONE_LR_RATIO, JOINT_MLP_HIDDEN, _joint_mlp, _numpy_safe_globals

AGF_ROOT = paths.THIRD_PARTY / "MotionAGFormer"
# 받아야 할 가중치(사용자 허락 뒤에 둔다). 업스트림 파일명은 motionagformer-s-h36m.pth.tr 이고 우리는 이 이름으로 둔다.
DEFAULT_WEIGHTS = paths.WEIGHTS / "motionagformer_s_h36m.bin"
SKIPPED = "skipped_no_weights"
DIM_REP = 512
NUM_JOINTS = 17

# configs/h36m/*.yaml 의 몸통 값(커밋 4756fd1). 나머지 값(num_heads 8, neighbour_num 2, mlp_ratio 4 등)은 네 변형이 같다.
VARIANTS = {
    "xs": {"n_layers": 12, "dim_feat": 64, "n_frames": 27},
    "s": {"n_layers": 26, "dim_feat": 64, "n_frames": 81},
    "b": {"n_layers": 16, "dim_feat": 128, "n_frames": 243},
    "l": {"n_layers": 26, "dim_feat": 128, "n_frames": 243},
}
COMMON_CFG = {"dim_in": 3, "dim_rep": DIM_REP, "dim_out": 3, "mlp_ratio": 4, "num_heads": 8, "qkv_bias": False,
              "use_layer_scale": True, "layer_scale_init_value": 1e-5, "use_adaptive_fusion": True,
              "hierarchical": False, "use_temporal_similarity": True, "neighbour_num": 2,
              "temporal_connection_len": 1, "use_tcn": False, "graph_only": False, "num_joints": NUM_JOINTS}

FreezeMode = Literal["probe", "full"]
_AGF_MODULE = None


class NoWeightsError(FileNotFoundError):
    """사전학습 가중치 파일이 없음. status는 run_all이 기록하는 건너뜀 상태 이름이다."""
    status = SKIPPED


def _missing_message(path: Path) -> str:
    return (f"MotionAGFormer 가중치 파일이 없음: {path}\n"
            f"받는 곳: https://github.com/TaatiTeam/MotionAGFormer README 평가 표의 H3.6M download(Google Drive) 링크. "
            f"S(81프레임) 체크포인트(motionagformer-s-h36m.pth.tr)를 {DEFAULT_WEIGHTS.name} 이름으로 "
            f"{paths.WEIGHTS} 에 두세요.")


def _agformer_class():
    """third_party의 MotionAGFormer 클래스를 불러온다(한 번만). 전역 sys.path·'model' 이름을 남기지 않는다."""
    global _AGF_MODULE
    if _AGF_MODULE is None:
        if not (AGF_ROOT / "model" / "MotionAGFormer.py").exists():
            raise FileNotFoundError(f"MotionAGFormer 코드가 없음: {AGF_ROOT}. ml/third_party/MotionAGFormer/SOURCE.md 참고.")
        import importlib

        def _model_names():
            return [k for k in sys.modules if k == "model" or k.startswith("model.")]

        saved = {k: sys.modules.pop(k) for k in _model_names()}
        sys.path.insert(0, str(AGF_ROOT))
        try:
            _AGF_MODULE = importlib.import_module("model.MotionAGFormer")
        finally:
            sys.path.remove(str(AGF_ROOT))
            for k in _model_names():
                del sys.modules[k]
            sys.modules.update(saved)
    return _AGF_MODULE.MotionAGFormer


def build_backbone(variant: str = "s") -> nn.Module:
    """업스트림 MotionAGFormer(3D 출력 머리 head 포함). 시간 쪽 GCN이 n_frames에 묶인다."""
    if variant not in VARIANTS:
        raise ValueError(f"variant는 {sorted(VARIANTS)} 중 하나: {variant}")
    return _agformer_class()(**COMMON_CFG, **VARIANTS[variant])


def load_backbone_weights(backbone: nn.Module, path: Path) -> dict:
    """체크포인트를 backbone에 넣는다. 반환 {"missing": [...], "unexpected": [...]}. missing이 있으면 RuntimeError."""
    path = Path(path)
    if not path.is_file():
        raise NoWeightsError(_missing_message(path))
    with torch.serialization.safe_globals(_numpy_safe_globals()):
        ck = torch.load(path, map_location="cpu", weights_only=True)
    sd = ck
    if isinstance(ck, dict):
        for k in ("model", "model_pos", "state_dict"):
            if k in ck and isinstance(ck[k], dict):
                sd = ck[k]
                break
    sd = {(k[len("module."):] if k.startswith("module.") else k): v for k, v in sd.items()}
    res = backbone.load_state_dict(sd, strict=False)
    report = {"missing": list(res.missing_keys), "unexpected": list(res.unexpected_keys)}
    if report["missing"]:
        raise RuntimeError(f"가중치에 없는 몸통 키 {len(report['missing'])}개: {report['missing'][:10]}")
    return report


class AGFormerClassifier(nn.Module):
    def __init__(self, heads: dict[str, int], weights: Path | None = DEFAULT_WEIGHTS,
                 freeze: FreezeMode = "probe", variant: str = "s", head_hidden: int = JOINT_MLP_HIDDEN):
        """weights=None은 테스트·메모리 측정 전용 무작위 초기화. 파일이 없으면 NoWeightsError.
        head_hidden: joint_mlp 머리 숨은층 크기(기본 2048)."""
        super().__init__()
        if freeze not in ("probe", "full"):
            raise ValueError(f"freeze는 probe/full 중 하나: {freeze}")
        if variant not in VARIANTS:
            raise ValueError(f"variant는 {sorted(VARIANTS)} 중 하나: {variant}")
        if weights is not None and not Path(weights).is_file():
            raise NoWeightsError(_missing_message(Path(weights)))
        self.freeze = freeze
        self.variant = variant
        self.n_frames = VARIANTS[variant]["n_frames"]
        self.backbone = build_backbone(variant)
        self.backbone.head = nn.Identity()  # 3D 출력 머리는 버린다(로드 전에 버려서 head.*가 unexpected로 드러난다)
        self.weights_path = None if weights is None else Path(weights)
        self.load_report = None if weights is None else load_backbone_weights(self.backbone, Path(weights))
        self.loaded_fingerprint = self.backbone_fingerprint()
        self.heads = nn.ModuleDict({ex: _joint_mlp(DIM_REP, n, head_hidden) for ex, n in heads.items()})
        self._apply_freeze()

    def backbone_fingerprint(self) -> str:
        """몸통 파라미터·버퍼 값의 sha256(16자)."""
        import hashlib

        h = hashlib.sha256()
        for k, v in sorted(self.backbone.state_dict().items()):
            h.update(k.encode("utf8"))
            h.update(v.detach().cpu().contiguous().numpy().tobytes())
        return h.hexdigest()[:16]

    def _apply_freeze(self) -> None:
        for p in self.backbone.parameters():
            p.requires_grad = self.freeze == "full"
        for p in self.heads.parameters():
            p.requires_grad = True

    def trainable_parameters(self) -> list[nn.Parameter]:
        return [p for p in self.parameters() if p.requires_grad]

    def param_groups(self, lr: float) -> list[dict]:
        """머리는 lr, 몸통(full만)은 lr x 0.1. probe는 머리 그룹만."""
        groups = [{"params": list(self.heads.parameters()), "lr": lr}]
        body = [p for p in self.backbone.parameters() if p.requires_grad]
        if body:
            groups.append({"params": body, "lr": lr * BACKBONE_LR_RATIO})
        return groups

    def train(self, mode: bool = True):
        super().train(mode)
        if self.freeze == "probe":
            self.backbone.eval()
        return self

    def _resample(self, x: torch.Tensor) -> torch.Tensor:
        """(B,T,17,3) -> (B,n_frames,17,3) 시간 축 선형 보간. 길이가 같으면 그대로."""
        B, T = x.shape[:2]
        if T == self.n_frames:
            return x
        y = x.permute(0, 2, 3, 1).reshape(B, NUM_JOINTS * 3, T)
        y = F.interpolate(y, size=self.n_frames, mode="linear", align_corners=True)
        return y.reshape(B, NUM_JOINTS, 3, self.n_frames).permute(0, 3, 1, 2).contiguous()

    def _rep(self, x: torch.Tensor) -> torch.Tensor:
        if x.dim() != 4 or x.shape[2:] != (NUM_JOINTS, 3):
            raise ValueError(f"입력은 (B,T,17,3)이어야 함: {tuple(x.shape)}")
        x = self._resample(x)
        if self.freeze == "probe":
            with torch.no_grad():
                return self.backbone(x, return_rep=True)
        return self.backbone(x, return_rep=True)

    def features_joint(self, x: torch.Tensor) -> torch.Tensor:
        """(B,T,17,3) -> (B,17,512) 시간만 평균(머리 입력, 특징 캐시가 저장하는 값)."""
        return self._rep(x).mean(dim=1)

    def head_logits(self, feat: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        return self.heads[exercise](feat)

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        return self.heads[exercise](self.features_joint(x))


def build_or_skip(heads: dict[str, int], weights: Path | None, freeze: FreezeMode,
                  variant: str = "s", head_hidden: int = JOINT_MLP_HIDDEN) -> tuple[AGFormerClassifier | None, str]:
    """가중치가 없으면 (None, "skipped_no_weights"), 있으면 (모델, "ok")."""
    try:
        return AGFormerClassifier(heads, weights=weights, freeze=freeze, variant=variant, head_hidden=head_hidden), "ok"
    except NoWeightsError as e:
        return None, e.status
