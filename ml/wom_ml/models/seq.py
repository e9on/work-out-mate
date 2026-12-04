"""후보 3~5 중 시간 흐름 신경망 둘: TCN, TinyTransformer(GRU는 small.SmallGRU를 그대로 쓴다).

인터페이스는 SmallGRU와 같다: __init__(heads, **cfg), forward(x (B,64,17,3) [x,y,conf], exercise) -> (B, 칸 수) 로짓.
머리는 운동별 nn.Linear(nn.ModuleDict), 머리가 없는 운동은 KeyError.
"""
from __future__ import annotations

import torch
from torch import nn

T_FIXED = 64


class _ResBlock(nn.Module):
    """팽창 합성곱 잔차 블록. 양방향(인과 아님) 'same' 패딩이라 길이가 유지된다."""

    def __init__(self, channels: int, kernel: int, dilation: int, dropout: float):
        super().__init__()
        if kernel % 2 == 0:
            raise ValueError("kernel은 홀수여야 길이가 유지된다")
        pad = dilation * (kernel - 1) // 2
        self.net = nn.Sequential(
            nn.Conv1d(channels, channels, kernel, padding=pad, dilation=dilation),
            nn.GroupNorm(1, channels), nn.GELU(), nn.Dropout(dropout),
            nn.Conv1d(channels, channels, kernel, padding=pad, dilation=dilation),
            nn.GroupNorm(1, channels), nn.GELU(), nn.Dropout(dropout),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return x + self.net(x)


class TCN(nn.Module):
    """프레임 51차원 -> 선형 -> 팽창(1,2,4,8,...) 잔차 합성곱 levels개 -> 시간 평균 -> 운동별 머리."""

    def __init__(self, heads: dict[str, int], channels: int = 128, levels: int = 4, kernel: int = 5,
                 dropout: float = 0.2):
        super().__init__()
        self.embed = nn.Linear(17 * 3, channels)
        self.blocks = nn.Sequential(*[_ResBlock(channels, kernel, 2 ** i, dropout) for i in range(levels)])
        self.norm = nn.LayerNorm(channels)
        self.drop = nn.Dropout(dropout)
        self.heads = nn.ModuleDict({ex: nn.Linear(channels, n) for ex, n in heads.items()})

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        B, T = x.shape[:2]
        h = self.embed(x.reshape(B, T, -1)).transpose(1, 2)  # (B,C,T)
        h = self.blocks(h).mean(-1)  # 시간 평균
        return self.heads[exercise](self.drop(self.norm(h)))


class TinyTransformer(nn.Module):
    """프레임 토큰(17×3 펼침 -> 선형) + CLS, 학습형 위치 임베딩(길이 65) -> 인코더 depth층 -> CLS 출력으로 머리."""

    def __init__(self, heads: dict[str, int], dim: int = 128, depth: int = 4, heads_attn: int = 4,
                 dropout: float = 0.1):
        super().__init__()
        self.embed = nn.Linear(17 * 3, dim)
        self.cls = nn.Parameter(torch.zeros(1, 1, dim))
        self.pos = nn.Parameter(torch.zeros(1, T_FIXED + 1, dim))
        nn.init.trunc_normal_(self.pos, std=0.02)
        nn.init.trunc_normal_(self.cls, std=0.02)
        layer = nn.TransformerEncoderLayer(dim, heads_attn, dim_feedforward=4 * dim, dropout=dropout,
                                           activation="gelu", batch_first=True, norm_first=True)
        self.encoder = nn.TransformerEncoder(layer, depth, enable_nested_tensor=False)
        self.norm = nn.LayerNorm(dim)
        self.drop = nn.Dropout(dropout)
        self.heads = nn.ModuleDict({ex: nn.Linear(dim, n) for ex, n in heads.items()})

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        B, T = x.shape[:2]
        if T != T_FIXED:
            raise ValueError(f"입력 길이는 {T_FIXED}여야 한다(받은 값 {T}) — 위치 임베딩이 고정 길이")
        tok = torch.cat([self.cls.expand(B, -1, -1), self.embed(x.reshape(B, T, -1))], dim=1) + self.pos
        h = self.encoder(self.drop(tok))
        return self.heads[exercise](self.drop(self.norm(h[:, 0])))
