"""후보 13~15 영상 모델: TSM-MobileNetV2(13), X3D-S(14), VideoMAE-S(15). 모두 RGB 클립을 받아 운동별 머리로 분류한다.

입력: (B,16,3,H,W). 클립 생성기(clips.py)의 (N,16,224,224,3) uint8 RGB는 `clips_to_input`으로 바꾼다.
  uint8이면 /255, float이면 이미 0~1이라고 본다. 크기 줄이기(쌍선형, antialias)와 정규화(각 사전학습 가중치의
  평균·표준편차)는 모델 안에서 한다 -> 캐시는 224 uint8 하나로 세 모델이 공유한다.
출력: forward(x, exercise) -> (B, 칸 수). heads는 운동별 nn.ModuleDict(머리가 없는 운동은 KeyError).

13번 선택: 브리프는 MoViNet-A0를 우선한다고 했으나 TSM-MobileNetV2로 정했다(근거는 task-18-report.md).
  MoViNet은 PyPI·pytorchvideo에 구현이 없어 외부 저장소 코드를 third_party로 가져와야 하고(스트리밍 버퍼 구조),
  TSM-MobileNetV2는 구조가 단순해(역잔차 + 시간 이동 몇 줄) 순수 PyTorch로 직접 짤 수 있다. `movinet_a0`는 미구현이라
  NotImplementedError를 낸다. 가중치(MIT 라이선스, Kinetics-400)는 사용자 허락 뒤에 받는다.
  구조는 mit-han-lab/temporal-shift-module(MIT)의 archs/mobilenet_v2.py + blockres 이동(shift_div 8, 잔차 가지의 첫
  1x1 합성곱 입력에만)과 같은 층 이름으로 짰다. 그래서 공개 체크포인트의 키(module.base_model.features.N.conv.M...,
  conv.0.net.weight, new_fc)를 이름만 정리해 그대로 읽는다. (실제 파일은 아직 없어 합성 체크포인트로만 확인했다.)
14번 X3D-S: pytorchvideo(Apache-2.0)의 create_x3d를 그대로 쓴다. 분류층(proj)만 버리고 5번째 합성곱까지(2048차원)를 쓴다.
15번 VideoMAE-S: transformers(Apache-2.0)의 VideoMAEModel. 가중치 MCG-NJU/videomae-small-finetuned-kinetics는
  CC-BY-NC-4.0이라 비상업 연구 비교용이고 배포용에는 쓸 수 없다.

고정 모드(freeze): pretrained_skel·motionbert와 같은 이름·동작.
- probe: 몸통 전부 고정·항상 eval·no_grad, 머리만 학습.
- full : 전부 학습, 몸통 학습률은 머리의 1/10 -> `param_groups(lr)`.

grad_accum(설정 키): 모델은 쓰지 않는다. Task 19 학습 루프가 `VideoClassifier.train_defaults(arch)["grad_accum"]` 또는
  설정 파일의 같은 키를 읽어 `batch_size x grad_accum`을 실효 배치로 맞춘다(VideoMAE-S: 4 x 4 = 16).

가중치: pretrained가 None이면 무작위 초기화(테스트·메모리 측정 전용). Path인데 없으면 NoWeightsError(status="skipped_no_weights",
pretrained_skel.NoWeightsError와 같은 클래스). `build_or_skip`은 (모델|None, 상태)를 준다.
VideoMAE의 pretrained는 파일이 아니라 HF 형식 폴더(config.json + model.safetensors).
"""
from __future__ import annotations

from pathlib import Path
from typing import Literal

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

from wom_ml import paths
from wom_ml.models.motionbert import BACKBONE_LR_RATIO
from wom_ml.models.pretrained_skel import SKIPPED, NoWeightsError

Arch = Literal["movinet_a0", "tsm_mbv2", "x3d_s", "videomae_s"]
FreezeMode = Literal["probe", "full"]
N_FRAMES = 16

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)

# 모델별 기본값. size=모델 안에서 줄이는 정사각 한 변, batch_size/grad_accum은 Task 19 학습 루프가 읽는 권장값(8GB 기준).
ARCHS: dict[str, dict] = {
    "tsm_mbv2": {"size": 224, "n_segments": 8, "mean": IMAGENET_MEAN, "std": IMAGENET_STD, "feat_dim": 1280,
                 "batch_size": 16, "grad_accum": 1,
                 "default_weights": paths.WEIGHTS / "TSM_kinetics_RGB_mobilenetv2_shift8_blockres_avg_segment8_e100_dense.pth"},
    "x3d_s": {"size": 160, "mean": (0.45, 0.45, 0.45), "std": (0.225, 0.225, 0.225), "feat_dim": 2048,
              "batch_size": 8, "grad_accum": 2, "default_weights": paths.WEIGHTS / "X3D_S.pyth"},
    "videomae_s": {"size": 224, "mean": IMAGENET_MEAN, "std": IMAGENET_STD, "feat_dim": 384,
                   "batch_size": 4, "grad_accum": 4, "default_weights": paths.WEIGHTS / "videomae-small-finetuned-kinetics"},
}


def clips_to_input(clips: np.ndarray) -> torch.Tensor:
    """(N,16,H,W,3) uint8 RGB -> (N,16,3,H,W) uint8 텐서(값은 그대로, 정규화는 모델이)."""
    c = np.asarray(clips)
    if c.ndim != 5 or c.shape[-1] != 3:
        raise ValueError(f"(N,T,H,W,3)이어야 함: {c.shape}")
    return torch.from_numpy(c).permute(0, 1, 4, 2, 3).contiguous()


# ---------------------------------------------------------------- 13: TSM-MobileNetV2
class _Shift(nn.Module):
    """시간 이동. 채널의 1/div는 한 프레임 앞(미래)에서, 다른 1/div는 뒤(과거)에서 가져오고 가장자리는 0. `net`을 감싼다."""

    def __init__(self, net: nn.Module, n_segment: int, div: int = 8):
        super().__init__()
        self.net, self.n_segment, self.div = net, n_segment, div

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        nt, c, h, w = x.shape
        x = x.view(nt // self.n_segment, self.n_segment, c, h, w)
        fold = c // self.div
        out = torch.zeros_like(x)
        out[:, :-1, :fold] = x[:, 1:, :fold]
        out[:, 1:, fold:2 * fold] = x[:, :-1, fold:2 * fold]
        out[:, :, 2 * fold:] = x[:, :, 2 * fold:]
        return self.net(out.view(nt, c, h, w))


class _InvertedResidual(nn.Module):
    """TSM 저장소 archs/mobilenet_v2.py와 같은 층 순서. expand=1이면 conv가 5개, 아니면 8개."""

    def __init__(self, inp: int, oup: int, stride: int, expand: int):
        super().__init__()
        hid = inp * expand
        self.use_res_connect = stride == 1 and inp == oup
        if expand == 1:
            self.conv = nn.Sequential(
                nn.Conv2d(hid, hid, 3, stride, 1, groups=hid, bias=False), nn.BatchNorm2d(hid), nn.ReLU6(inplace=True),
                nn.Conv2d(hid, oup, 1, 1, 0, bias=False), nn.BatchNorm2d(oup))
        else:
            self.conv = nn.Sequential(
                nn.Conv2d(inp, hid, 1, 1, 0, bias=False), nn.BatchNorm2d(hid), nn.ReLU6(inplace=True),
                nn.Conv2d(hid, hid, 3, stride, 1, groups=hid, bias=False), nn.BatchNorm2d(hid), nn.ReLU6(inplace=True),
                nn.Conv2d(hid, oup, 1, 1, 0, bias=False), nn.BatchNorm2d(oup))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return x + self.conv(x) if self.use_res_connect else self.conv(x)


def _conv_bn(inp: int, oup: int, k: int, stride: int) -> nn.Sequential:
    return nn.Sequential(nn.Conv2d(inp, oup, k, stride, k // 2, bias=False), nn.BatchNorm2d(oup), nn.ReLU6(inplace=True))


class TSMMobileNetV2(nn.Module):
    """(B*T,3,H,W) -> (B*T,1280) 프레임별 특징. shift는 blockres(잔차 있는 블록의 첫 1x1 합성곱 앞)."""

    CFG = [[1, 16, 1, 1], [6, 24, 2, 2], [6, 32, 3, 2], [6, 64, 4, 2], [6, 96, 3, 1], [6, 160, 3, 2], [6, 320, 1, 1]]

    def __init__(self, n_segment: int = 8, shift_div: int = 8):
        super().__init__()
        layers: list[nn.Module] = [_conv_bn(3, 32, 3, 2)]
        inp = 32
        for t, c, n, s in self.CFG:
            for i in range(n):
                layers.append(_InvertedResidual(inp, c, s if i == 0 else 1, t))
                inp = c
        layers.append(_conv_bn(inp, 1280, 1, 1))
        self.features = nn.Sequential(*layers)
        for m in self.features:
            if isinstance(m, _InvertedResidual) and len(m.conv) == 8 and m.use_res_connect:
                m.conv[0] = _Shift(m.conv[0], n_segment, shift_div)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.features(x).mean(dim=(2, 3))


def _load_tsm(body: TSMMobileNetV2, path: Path) -> dict:
    ck = torch.load(path, map_location="cpu", weights_only=True)
    sd = ck.get("state_dict", ck) if isinstance(ck, dict) else ck
    out = {}
    for k, v in sd.items():
        k = k.removeprefix("module.").removeprefix("base_model.")
        if k.startswith(("new_fc.", "classifier.")):
            continue  # 400칸 분류층은 버린다
        out[k] = v  # 이동 층 이름(conv.0.net.weight)이 원 저장소와 같아 이름 변환이 필요 없다
    res = body.load_state_dict(out, strict=False)
    rep = {"missing": list(res.missing_keys), "unexpected": list(res.unexpected_keys)}
    if rep["missing"]:
        raise RuntimeError(f"가중치에 없는 몸통 키 {len(rep['missing'])}개: {rep['missing'][:10]}")
    return rep


# ---------------------------------------------------------------- 14: X3D-S
def _build_x3d_s() -> nn.Module:
    from pytorchvideo.models.x3d import create_x3d

    return create_x3d(input_clip_length=13, input_crop_size=160, depth_factor=2.2, model_num_class=400)


class X3DBody(nn.Module):
    """X3D-S 5단계 + 머리 앞 투영 풀링(pre_conv -> 시간·공간 전체 평균 -> post_conv) -> (B,2048)."""

    def __init__(self, net: nn.Module):
        super().__init__()
        self.blocks = net.blocks[:5]
        self.pool = net.blocks[5].pool
        self.pool.pool = nn.AdaptiveAvgPool3d(1)  # 고정 커널(13,5,5)을 입력 크기와 무관한 평균으로

    def forward(self, x: torch.Tensor) -> torch.Tensor:  # (B,3,T,H,W)
        for b in self.blocks:
            x = b(x)
        return self.pool(x).flatten(1)


def _load_x3d(net: nn.Module, path: Path) -> dict:
    ck = torch.load(path, map_location="cpu", weights_only=True)
    sd = ck.get("model_state", ck) if isinstance(ck, dict) else ck
    res = net.load_state_dict(sd, strict=False)
    rep = {"missing": list(res.missing_keys), "unexpected": list(res.unexpected_keys)}
    if rep["missing"]:
        raise RuntimeError(f"가중치에 없는 몸통 키 {len(rep['missing'])}개: {rep['missing'][:10]}")
    return rep


# ---------------------------------------------------------------- 15: VideoMAE-S
def _videomae_config():
    from transformers import VideoMAEConfig

    return VideoMAEConfig(image_size=224, patch_size=16, num_channels=3, num_frames=N_FRAMES, tubelet_size=2,
                          hidden_size=384, num_hidden_layers=12, num_attention_heads=6, intermediate_size=1536,
                          use_mean_pooling=True, num_labels=400)


class VideoMAEBody(nn.Module):
    """VideoMAEModel(토큰 평균) + fc_norm(LayerNorm) -> (B,384). HF 분류 모델의 videomae/fc_norm과 키가 같다."""

    def __init__(self, videomae: nn.Module, fc_norm: nn.Module):
        super().__init__()
        self.videomae, self.fc_norm = videomae, fc_norm

    def forward(self, x: torch.Tensor) -> torch.Tensor:  # (B,T,3,H,W)
        h = self.videomae(pixel_values=x).last_hidden_state
        return self.fc_norm(h.mean(dim=1))


def _build_videomae(path: Path | None) -> tuple[VideoMAEBody, dict | None]:
    from transformers import VideoMAEForVideoClassification

    if path is None:
        m = VideoMAEForVideoClassification(_videomae_config())
        return VideoMAEBody(m.videomae, m.fc_norm), None
    path = Path(path)
    if not path.is_dir() or not (path / "config.json").is_file() or not (
            (path / "model.safetensors").is_file() or (path / "pytorch_model.bin").is_file()):
        raise NoWeightsError(_missing_message("videomae_s", path)
                             + " (폴더에 config.json과 model.safetensors가 있어야 함)")
    m, info = VideoMAEForVideoClassification.from_pretrained(str(path), output_loading_info=True)
    rep = {"missing": list(info.get("missing_keys", [])), "unexpected": list(info.get("unexpected_keys", []))}
    bad = [k for k in rep["missing"] if not k.startswith("classifier")]
    if bad:
        raise RuntimeError(f"가중치에 없는 몸통 키 {len(bad)}개: {bad[:10]}")
    return VideoMAEBody(m.videomae, m.fc_norm), rep


# ---------------------------------------------------------------- 공용 분류기
_WEIGHT_INFO = {
    "tsm_mbv2": "https://hanlab18.mit.edu/projects/tsm/models/TSM_kinetics_RGB_mobilenetv2_shift8_blockres_avg_segment8_e100_dense.pth",
    "x3d_s": "https://dl.fbaipublicfiles.com/pytorchvideo/model_zoo/kinetics/X3D_S.pyth",
    "videomae_s": "https://huggingface.co/MCG-NJU/videomae-small-finetuned-kinetics (config.json, model.safetensors)",
}


def _missing_message(arch: str, path: Path) -> str:
    return (f"{arch} 가중치가 없음: {path}\n받는 곳: {_WEIGHT_INFO[arch]}\n"
            f"{path.name} 이름으로 {paths.WEIGHTS} 에 두세요. 자세한 표는 task-18-report.md 참고.")


class VideoClassifier(nn.Module):
    def __init__(self, heads: dict[str, int], arch: Arch = "tsm_mbv2", pretrained: Path | None = None,
                 freeze: FreezeMode = "probe", dropout: float = 0.2):
        """pretrained=None은 테스트·메모리 측정 전용 무작위 초기화. Path가 없으면 NoWeightsError."""
        super().__init__()
        if freeze not in ("probe", "full"):
            raise ValueError(f"freeze는 probe/full 중 하나: {freeze}")
        if arch == "movinet_a0":
            raise NotImplementedError("movinet_a0는 구현하지 않았다: 13번은 tsm_mbv2로 대신함(video.py 머리말 참고)")
        if arch not in ARCHS:
            raise ValueError(f"arch는 {sorted(ARCHS)} 중 하나: {arch}")
        if pretrained is not None and not Path(pretrained).exists():
            raise NoWeightsError(_missing_message(arch, Path(pretrained)))
        if pretrained is not None and arch == "videomae_s" and not Path(pretrained).is_dir():
            raise NoWeightsError(_missing_message(arch, Path(pretrained)) + " (파일이 아니라 HF 폴더여야 함)")
        self.arch, self.freeze = arch, freeze
        cfg = ARCHS[arch]
        self.size = cfg["size"]
        self.register_buffer("mean", torch.tensor(cfg["mean"]).view(1, 3, 1, 1), persistent=False)
        self.register_buffer("std", torch.tensor(cfg["std"]).view(1, 3, 1, 1), persistent=False)
        self.load_report = None
        p = None if pretrained is None else Path(pretrained)
        if arch == "tsm_mbv2":
            self.n_segments = cfg["n_segments"]
            self.backbone = TSMMobileNetV2(self.n_segments)
            if p is not None:
                self.load_report = _load_tsm(self.backbone, p)
        elif arch == "x3d_s":
            net = _build_x3d_s()
            if p is not None:
                self.load_report = _load_x3d(net, p)
            self.backbone = X3DBody(net)
        else:
            self.backbone, self.load_report = _build_videomae(p)
        self.heads = nn.ModuleDict({ex: nn.Sequential(nn.Dropout(dropout), nn.Linear(cfg["feat_dim"], n))
                                    for ex, n in heads.items()})
        self._apply_freeze()

    @staticmethod
    def train_defaults(arch: str) -> dict:
        """Task 19 학습 루프용 권장값: size, batch_size, grad_accum(실효 배치 = batch_size x grad_accum)."""
        c = ARCHS[arch]
        return {"size": c["size"], "batch_size": c["batch_size"], "grad_accum": c["grad_accum"]}

    def _apply_freeze(self) -> None:
        for p in self.backbone.parameters():
            p.requires_grad = self.freeze == "full"
        for p in self.heads.parameters():
            p.requires_grad = True
        if self.freeze == "probe":
            self.backbone.eval()  # 생성 직후에도 BatchNorm 이동 통계가 바뀌지 않게

    def trainable_parameters(self) -> list[nn.Parameter]:
        return [p for p in self.parameters() if p.requires_grad]

    def param_groups(self, lr: float) -> list[dict]:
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

    def preprocess(self, x: torch.Tensor) -> torch.Tensor:
        """(B,T,3,H,W) uint8 또는 0~1 float -> (B,T,3,size,size) 정규화 float."""
        if x.dim() != 5 or x.shape[2] != 3:
            raise ValueError(f"입력은 (B,T,3,H,W)이어야 함: {tuple(x.shape)}")
        B, T = x.shape[:2]
        x = x.reshape(B * T, *x.shape[2:])
        x = x.float() / 255.0 if x.dtype == torch.uint8 else x.float()
        if x.shape[-2:] != (self.size, self.size):
            x = F.interpolate(x, size=(self.size, self.size), mode="bilinear", antialias=True, align_corners=False)
        x = (x - self.mean) / self.std
        return x.view(B, T, 3, self.size, self.size)

    def _features(self, x: torch.Tensor) -> torch.Tensor:
        B, T = x.shape[:2]
        if self.arch == "tsm_mbv2":
            if T != self.n_segments:  # 사전학습은 8분할. 균등 추출(처음·끝 포함)
                x = x[:, torch.linspace(0, T - 1, self.n_segments).round().long()]
            f = self.backbone(x.flatten(0, 1))  # (B*8,1280)
            return f.view(B, self.n_segments, -1).mean(dim=1)  # 평균 합의(avg consensus)
        if self.arch == "x3d_s":
            return self.backbone(x.transpose(1, 2))  # (B,3,T,H,W)
        if T != N_FRAMES:
            raise ValueError(f"VideoMAE는 {N_FRAMES}프레임 고정: {T}")
        return self.backbone(x)

    def features(self, x: torch.Tensor) -> torch.Tensor:
        x = self.preprocess(x)
        if self.freeze == "probe":
            with torch.no_grad():
                return self._features(x)
        return self._features(x)

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        return self.heads[exercise](self.features(x))


def build_or_skip(heads: dict[str, int], arch: Arch, pretrained: Path | None, freeze: FreezeMode
                  ) -> tuple[VideoClassifier | None, str]:
    """가중치가 없으면 (None, "skipped_no_weights"), 있으면 (모델, "ok")."""
    try:
        return VideoClassifier(heads, arch, pretrained, freeze), "ok"
    except NoWeightsError as e:
        return None, e.status
