"""후보 12 PoseC3D: 관절 열 지도 -> 3D CNN(SlowOnly-R50 경량, pathway 하나).

인터페이스는 SmallGRU·TCN과 같다: __init__(heads, **cfg), forward(x (B,64,17,3) [x,y,conf], exercise) -> (B, 칸 수).
머리는 운동별 nn.Linear(nn.ModuleDict), 머리가 없는 운동은 KeyError.

열 지도 변환 위치(결정): 모델 안(forward)에서, GPU 위에서 한다.
  (17,32,56,56) float32는 샘플당 약 6.8MB라 데이터셋·캐시에 미리 만들면 수천 개만 돼도 수십 GB가 된다.
  관절 배열(64,17,3)은 12KB뿐이므로 배치마다 on-the-fly로 만든다. `joint_heatmaps`는 같은 계산을 numpy로 돌려
  주는 순수 함수(테스트·시각화용)이고, 실제 계산은 `heatmaps_torch` 하나를 공유한다.

출처와 라이선스
- 구조: pyskl(kennymckormick/pyskl, Apache-2.0)의 PoseC3D `ResNet3dSlowOnly`(SlowOnly-R50, 골격용 설정)를 참고했다.
  원 코드는 mmcv(ConvModule·체크포인트 로더)·mmcls 레지스트리에 의존하는 무거운 구조라 복사하지 않고,
  같은 구조(stem 1x7x7, 병목 블록 3단계 4-6-3, 단계 1은 시간 비확장·2~3은 3x1x1 확장, 공간 stride 2, 병목 확장 4)를
  순수 PyTorch로 직접 짰다. 따라서 third_party에 가져온 파일은 없다. 사전학습 가중치는 쓰지 않는다.
"""
from __future__ import annotations

import numpy as np
import torch
from torch import nn

T_FIXED = 64
N_FRAMES = 32
N_JOINTS = 17


def heatmaps_torch(x: torch.Tensor, size: int = 56, sigma: float = 0.6, n_frames: int = N_FRAMES) -> torch.Tensor:
    """(B,64,17,3) [x,y,conf] (좌표 [-1,1]) -> (B,17,n_frames,size,size). 프레임은 균등 추출, 열 지도에 conf를 곱한다."""
    B, T, V, _ = x.shape
    # 첫(0)·끝(T-1) 프레임을 포함하는 균등 추출. 64->32는 간격 2·3이 섞인다(test_frame_sampling_rule이 규칙을 고정).
    idx = torch.linspace(0, T - 1, n_frames, device=x.device).round().long()
    x = x[:, idx]  # (B,F,V,3)
    px = (x[..., 0] + 1) / 2 * (size - 1)  # 화소 좌표(열)
    py = (x[..., 1] + 1) / 2 * (size - 1)  # 행
    conf = x[..., 2]
    g = torch.arange(size, device=x.device, dtype=x.dtype)
    gx = torch.exp(-((g - px.unsqueeze(-1)) ** 2) / (2 * sigma ** 2))  # (B,F,V,W)
    gy = torch.exp(-((g - py.unsqueeze(-1)) ** 2) / (2 * sigma ** 2))  # (B,F,V,H)
    hm = gy.unsqueeze(-1) * gx.unsqueeze(-2) * conf[..., None, None]  # (B,F,V,H,W)
    return hm.permute(0, 2, 1, 3, 4).contiguous()


def joint_heatmaps(X: np.ndarray, size: int = 56, sigma: float = 0.6) -> np.ndarray:
    """(N,64,17,3) -> (N,17,32,size,size) float32. 순수 함수(상태 없음)."""
    with torch.no_grad():
        return heatmaps_torch(torch.from_numpy(np.asarray(X, dtype=np.float32)), size, sigma).numpy()


class _Bottleneck3d(nn.Module):
    """1x1x1 -> (3x1x1 시간 확장 선택) -> 1x3x3 -> 1x1x1, 잔차. 확장 4."""

    expansion = 4

    def __init__(self, cin: int, mid: int, stride: int, inflate: bool):
        super().__init__()
        cout = mid * self.expansion
        k1 = (3, 1, 1) if inflate else (1, 1, 1)
        self.body = nn.Sequential(
            nn.Conv3d(cin, mid, k1, padding=(1, 0, 0) if inflate else 0, bias=False),
            nn.BatchNorm3d(mid), nn.ReLU(inplace=True),
            nn.Conv3d(mid, mid, (1, 3, 3), stride=(1, stride, stride), padding=(0, 1, 1), bias=False),
            nn.BatchNorm3d(mid), nn.ReLU(inplace=True),
            nn.Conv3d(mid, cout, 1, bias=False), nn.BatchNorm3d(cout),
        )
        self.down = None
        if stride != 1 or cin != cout:
            self.down = nn.Sequential(nn.Conv3d(cin, cout, 1, stride=(1, stride, stride), bias=False),
                                      nn.BatchNorm3d(cout))
        self.relu = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        r = x if self.down is None else self.down(x)
        return self.relu(self.body(x) + r)


class PoseC3D(nn.Module):
    """열 지도 -> stem(1x7x7) -> 3단계 병목(4,6,3; 단계 1 시간 비확장, 2~3 확장) -> 전역 평균 -> 운동별 머리.

    기본값(base_channels=32)은 pyskl 골격용 SlowOnly-R50 설정과 같다.
    """

    def __init__(self, heads: dict[str, int], base_channels: int = 32, stage_blocks: tuple[int, ...] = (4, 6, 3),
                 inflate: tuple[int, ...] = (0, 1, 1), size: int = 56, sigma: float = 0.6, dropout: float = 0.5):
        super().__init__()
        if len(stage_blocks) != len(inflate):
            raise ValueError("stage_blocks와 inflate의 길이가 같아야 한다")
        self.size, self.sigma = size, sigma
        self.stem = nn.Sequential(
            nn.Conv3d(N_JOINTS, base_channels, (1, 7, 7), padding=(0, 3, 3), bias=False),
            nn.BatchNorm3d(base_channels), nn.ReLU(inplace=True))
        layers, cin, mid = [], base_channels, base_channels
        for n, inf in zip(stage_blocks, inflate):
            for b in range(n):
                layers.append(_Bottleneck3d(cin, mid, 2 if b == 0 else 1, bool(inf)))
                cin = mid * _Bottleneck3d.expansion
            mid *= 2
        self.stages = nn.Sequential(*layers)
        self.drop = nn.Dropout(dropout)
        self.heads = nn.ModuleDict({ex: nn.Linear(cin, n) for ex, n in heads.items()})

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        if x.shape[1] != T_FIXED:
            raise ValueError(f"입력 길이는 {T_FIXED}여야 한다(받은 값 {x.shape[1]})")
        h = self.stages(self.stem(heatmaps_torch(x, self.size, self.sigma)))
        return self.heads[exercise](self.drop(h.mean((2, 3, 4))))
