"""후보 6~8 골격 그래프 신경망: ST-GCN, CTR-GCN, EfficientGCN-B0.

인터페이스는 SmallGRU·TCN과 같다: __init__(heads, **cfg), forward(x (B,64,17,3) [x,y,conf], exercise) -> (B, 칸 수) 로짓.
머리는 운동별 nn.Linear(nn.ModuleDict), 머리가 없는 운동은 KeyError.
입력 (B,T,V,C)는 원 코드 형식 (B,C,T,V,M=1)에서 M을 뺀 (B,C,T,V)로 바꿔 쓴다(사람은 한 명).

그래프는 H36M 17점 연결을 `skeleton.H36M` 이름으로 정의한다(원 저장소의 NTU·COCO 그래프를 쓰지 않는다).
사전학습 가중치는 쓰지 않는다(그래프가 달라서).

출처와 라이선스
- ST-GCN: yysijie/st-gcn (BSD-2-Clause)의 net/st_gcn.py·net/utils/tgcn.py 구조를 따라 옮겼다.
  Copyright (c) 2018, Multimedia Laboratary, The Chinese University of Hong Kong. All rights reserved.
  소스 재배포 조건에 따라 이 고지문을 유지하고, 라이선스 전문은 `third_party/st-gcn/LICENSE`에 둔다.
- CTR-GCN: 원 저장소(Uason-Chen/CTR-GCN)가 CC BY-NC 4.0(비상업)이라 코드를 복사하지 않고
  논문(Chen et al., ICCV 2021)의 구조 설명만 보고 직접 짰다.
- EfficientGCN: 원 저장소(yfsong0709/EfficientGCNv1)에 코드·라이선스가 없어(README만 있음) 복사하지 않고
  논문(Song et al., TPAMI 2022)의 구조(3갈래 입력, 분리형 블록, ST-JointAtt)를 보고 직접 짰다.
  채널 수·깊이는 논문 B0 표를 그대로 옮긴 것이 아니라 8GB GPU용으로 정한 근사값이다.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import numpy as np
import torch
from torch import nn

from ..skeleton import H36M

_IDX = {n: i for i, n in enumerate(H36M)}

# H36M 17점의 뼈(이름 기반, (부모, 자식)). 골반이 뿌리다.
H36M_BONES: list[tuple[str, str]] = [
    ("pelvis", "r_hip"), ("r_hip", "r_knee"), ("r_knee", "r_ankle"),
    ("pelvis", "l_hip"), ("l_hip", "l_knee"), ("l_knee", "l_ankle"),
    ("pelvis", "spine"), ("spine", "neck"), ("neck", "nose"), ("nose", "head"),
    ("neck", "l_shoulder"), ("l_shoulder", "l_elbow"), ("l_elbow", "l_wrist"),
    ("neck", "r_shoulder"), ("r_shoulder", "r_elbow"), ("r_elbow", "r_wrist"),
]
CENTER = "spine"  # 몸통 중심(홉 거리 기준점)


@dataclass(frozen=True)
class Graph:
    num_nodes: int
    adjacency: np.ndarray  # (V,V) bool, 자기 연결 없음, 대칭
    hop: np.ndarray        # (V,) 중심 관절까지의 홉 거리
    A: np.ndarray          # (3,V,V) float32: 자기 / 중심 쪽(centripetal) / 바깥쪽(centrifugal), 열 정규화
    parent: np.ndarray     # (V,) 뿌리(pelvis)에서 본 부모 인덱스, 뿌리는 자기 자신


def h36m_graph() -> Graph:
    V = len(H36M)
    adj = np.zeros((V, V), dtype=bool)
    for a, b in H36M_BONES:
        adj[_IDX[a], _IDX[b]] = adj[_IDX[b], _IDX[a]] = True

    def bfs(src: int) -> np.ndarray:
        d = np.full(V, np.inf)
        d[src] = 0
        q = deque([src])
        while q:
            u = q.popleft()
            for w in np.where(adj[u])[0]:
                if np.isinf(d[w]):
                    d[w] = d[u] + 1
                    q.append(int(w))
        return d

    hop = bfs(_IDX[CENTER])
    # 자기 연결 포함 인접행렬을 열 차수로 정규화(원 ST-GCN의 normalize_digraph)
    a_hat = adj.astype(np.float64) + np.eye(V)
    a_norm = a_hat / a_hat.sum(0, keepdims=True)
    A = np.zeros((3, V, V))
    A[0] = np.eye(V)
    for i in range(V):
        for j in np.where(adj[:, i])[0]:  # i로 들어오는 이웃 j
            A[1 if hop[j] < hop[i] else 2][j, i] = a_norm[j, i]
    root = bfs(_IDX["pelvis"])
    parent = np.arange(V)
    for i in range(V):
        nb = [j for j in np.where(adj[i])[0] if root[j] < root[i]]
        if nb:
            parent[i] = nb[0]
    return Graph(V, adj, hop, A.astype(np.float32), parent)


class _GCNBase(nn.Module):
    """공통: 그래프 버퍼 `A`, 운동별 머리, 입력 (B,T,V,C) -> (B,C,T,V) 변환."""

    def _setup(self, heads: dict[str, int], feat: int) -> None:
        g = h36m_graph()
        self.register_buffer("A", torch.from_numpy(g.A))
        self.register_buffer("parent", torch.from_numpy(g.parent))
        self.heads = nn.ModuleDict({ex: nn.Linear(feat, n) for ex, n in heads.items()})

    def _check(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        if exercise not in self.heads:
            raise KeyError(f"머리가 없는 운동: {exercise}")
        if x.dim() != 4 or x.shape[2] != 17:
            raise ValueError(f"입력은 (B,T,17,C)여야 한다(받은 값 {tuple(x.shape)})")
        return x.permute(0, 3, 1, 2).contiguous()  # (B,C,T,V), M=1


def _data_bn(bn: nn.BatchNorm1d, x: torch.Tensor) -> torch.Tensor:
    """원 ST-GCN의 data_bn: 관절·채널별로 시간 축 통계를 정규화."""
    N, C, T, V = x.shape
    x = bn(x.permute(0, 3, 1, 2).reshape(N, V * C, T))
    return x.reshape(N, V, C, T).permute(0, 2, 3, 1).contiguous()


# --------------------------------------------------------------------------- ST-GCN
class _GraphConv(nn.Module):
    """ConvTemporalGraphical: 1x1 합성곱으로 K개 부분집합 특징을 만들고 A_k로 이웃 합산."""

    def __init__(self, cin: int, cout: int, k: int):
        super().__init__()
        self.k = k
        self.conv = nn.Conv2d(cin, cout * k, 1)

    def forward(self, x: torch.Tensor, A: torch.Tensor) -> torch.Tensor:
        s = self.conv(x)
        n, _, t, v = s.shape
        s = s.view(n, self.k, -1, t, v)
        return torch.einsum("nkctv,kvw->nctw", s, A).contiguous()


class _STGCNBlock(nn.Module):
    def __init__(self, cin: int, cout: int, k_spatial: int, stride: int = 1, dropout: float = 0.0,
                 residual: bool = True, k_temporal: int = 9):
        super().__init__()
        self.gcn = _GraphConv(cin, cout, k_spatial)
        self.tcn = nn.Sequential(
            nn.BatchNorm2d(cout), nn.ReLU(inplace=True),
            nn.Conv2d(cout, cout, (k_temporal, 1), (stride, 1), ((k_temporal - 1) // 2, 0)),
            nn.BatchNorm2d(cout), nn.Dropout(dropout))
        if not residual:
            self.res = None
        elif cin == cout and stride == 1:
            self.res = nn.Identity()
        else:
            self.res = nn.Sequential(nn.Conv2d(cin, cout, 1, (stride, 1)), nn.BatchNorm2d(cout))
        self.relu = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor, A: torch.Tensor) -> torch.Tensor:
        r = 0 if self.res is None else self.res(x)
        return self.relu(self.tcn(self.gcn(x, A)) + r)


def _layer_cfg(cin: int, b: int) -> list[tuple[int, int, int, bool]]:
    """10층 구성 (입력, 출력, 시간 stride, 잔차). 채널 b,b,b,b,2b,2b,2b,4b,4b,4b."""
    return [(cin, b, 1, False), (b, b, 1, True), (b, b, 1, True), (b, b, 1, True),
            (b, 2 * b, 2, True), (2 * b, 2 * b, 1, True), (2 * b, 2 * b, 1, True),
            (2 * b, 4 * b, 2, True), (4 * b, 4 * b, 1, True), (4 * b, 4 * b, 1, True)]


class STGCN(_GCNBase):
    """ST-GCN(Yan et al., AAAI 2018): 10층, 층마다 학습형 간선 가중치(edge importance),
    전역 평균 -> 운동별 머리. base=64가 원 논문 크기."""

    def __init__(self, heads: dict[str, int], base: int = 64, dropout: float = 0.1, in_channels: int = 3,
                 edge_importance: bool = True):
        super().__init__()
        self._setup(heads, 4 * base)
        K = self.A.shape[0]
        self.data_bn = nn.BatchNorm1d(in_channels * 17)
        cfg = _layer_cfg(in_channels, base)
        self.blocks = nn.ModuleList(
            [_STGCNBlock(a, b, K, s, dropout if r else 0.0, r) for a, b, s, r in cfg])
        self.importance = (nn.ParameterList([nn.Parameter(torch.ones_like(self.A)) for _ in cfg])
                           if edge_importance else None)
        self.drop = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        h = _data_bn(self.data_bn, self._check(x, exercise))
        for i, blk in enumerate(self.blocks):
            h = blk(h, self.A * self.importance[i] if self.importance is not None else self.A)
        return self.heads[exercise](self.drop(h.mean((2, 3))))


# --------------------------------------------------------------------------- CTR-GCN
class _CTRGC(nn.Module):
    """채널별 위상 정련 그래프 합성곱(논문 식): 관절 쌍마다 채널별 상관 R = W4(tanh(W1 x_u - W2 x_v))를
    학습형 위상 A에 alpha 비율로 더해 채널마다 다른 그래프를 만든다."""

    def __init__(self, cin: int, cout: int):
        super().__init__()
        rel = 8 if cin <= 9 else max(cin // 8, 8)
        self.conv1 = nn.Conv2d(cin, rel, 1)
        self.conv2 = nn.Conv2d(cin, rel, 1)
        self.conv3 = nn.Conv2d(cin, cout, 1)
        self.conv4 = nn.Conv2d(rel, cout, 1)
        self.alpha = nn.Parameter(torch.zeros(1))

    def forward(self, x: torch.Tensor, A: torch.Tensor) -> torch.Tensor:
        x1, x2 = self.conv1(x).mean(-2), self.conv2(x).mean(-2)  # (N,rel,V)
        rel = self.conv4(torch.tanh(x1.unsqueeze(-1) - x2.unsqueeze(-2)))  # (N,cout,V,V)
        rel = rel * self.alpha + A  # A: (V,V)
        return torch.einsum("ncuv,nctv->nctu", rel, self.conv3(x))


class _CTRUnitGCN(nn.Module):
    def __init__(self, cin: int, cout: int, A: torch.Tensor):
        super().__init__()
        self.PA = nn.Parameter(A.clone())  # 학습형 위상, 초기값은 정규화 인접행렬
        self.convs = nn.ModuleList([_CTRGC(cin, cout) for _ in range(A.shape[0])])
        self.bn = nn.BatchNorm2d(cout)
        self.down = nn.Identity() if cin == cout else nn.Sequential(nn.Conv2d(cin, cout, 1), nn.BatchNorm2d(cout))
        self.relu = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        y = sum(conv(x, self.PA[i]) for i, conv in enumerate(self.convs))
        return self.relu(self.bn(y) + self.down(x))


class _MultiScaleTCN(nn.Module):
    """다중 규모 시간 합성곱: (k5, 팽창 1) / (k5, 팽창 2) / (최대 풀링) / (1x1) 네 갈래를 이어 붙인다."""

    def __init__(self, cin: int, cout: int, stride: int = 1, k: int = 5):
        super().__init__()
        if cout % 4:
            raise ValueError("출력 채널은 4의 배수여야 한다")
        b = cout // 4

        def branch(d: int) -> nn.Sequential:
            return nn.Sequential(
                nn.Conv2d(cin, b, 1), nn.BatchNorm2d(b), nn.ReLU(inplace=True),
                nn.Conv2d(b, b, (k, 1), (stride, 1), (d * (k - 1) // 2, 0), dilation=(d, 1)), nn.BatchNorm2d(b))

        self.b1, self.b2 = branch(1), branch(2)
        self.b3 = nn.Sequential(nn.Conv2d(cin, b, 1), nn.BatchNorm2d(b), nn.ReLU(inplace=True),
                                nn.MaxPool2d((3, 1), (stride, 1), (1, 0)), nn.BatchNorm2d(b))
        self.b4 = nn.Sequential(nn.Conv2d(cin, b, 1, (stride, 1)), nn.BatchNorm2d(b))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return torch.cat([self.b1(x), self.b2(x), self.b3(x), self.b4(x)], dim=1)


class _CTRBlock(nn.Module):
    def __init__(self, cin: int, cout: int, A: torch.Tensor, stride: int = 1, residual: bool = True):
        super().__init__()
        self.gcn = _CTRUnitGCN(cin, cout, A)
        self.tcn = _MultiScaleTCN(cout, cout, stride)
        if not residual:
            self.res = None
        elif cin == cout and stride == 1:
            self.res = nn.Identity()
        else:
            self.res = nn.Sequential(nn.Conv2d(cin, cout, 1, (stride, 1)), nn.BatchNorm2d(cout))
        self.relu = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        r = 0 if self.res is None else self.res(x)
        return self.relu(self.tcn(self.gcn(x)) + r)


class CTRGCN(_GCNBase):
    """CTR-GCN(Chen et al., ICCV 2021) 구조: 10층(5·8번째 층에서 시간 1/2), 층마다 채널별 위상 정련
    그래프 합성곱 + 다중 규모 시간 합성곱. base는 4의 배수(64가 원 논문 크기)."""

    def __init__(self, heads: dict[str, int], base: int = 64, dropout: float = 0.1, in_channels: int = 3):
        super().__init__()
        self._setup(heads, 4 * base)
        self.data_bn = nn.BatchNorm1d(in_channels * 17)
        self.blocks = nn.ModuleList([_CTRBlock(a, b, self.A, s, r) for a, b, s, r in _layer_cfg(in_channels, base)])
        self.drop = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        h = _data_bn(self.data_bn, self._check(x, exercise))
        for blk in self.blocks:
            h = blk(h)
        return self.heads[exercise](self.drop(h.mean((2, 3))))


# --------------------------------------------------------------------------- EfficientGCN
# 변형별 설정: stem 채널(갈래마다), 주 흐름 블록 (입력, 출력, 시간 stride). 8GB GPU용 근사값.
_EFF_VARIANTS = {
    "B0": dict(stem=16, blocks=[(48, 64, 1), (64, 96, 2), (96, 128, 2)]),
}


class _STJointAtt(nn.Module):
    """ST-JointAtt: 시간·관절 두 축의 주의를 한 번에 만든다. (N,C,T,V) -> 같은 모양."""

    def __init__(self, c: int, reduction: int = 4):
        super().__init__()
        mid = max(c // reduction, 4)
        self.fc = nn.Sequential(nn.Conv2d(c, mid, 1), nn.BatchNorm2d(mid), nn.SiLU())
        self.fc_t, self.fc_v = nn.Conv2d(mid, c, 1), nn.Conv2d(mid, c, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        T = x.shape[2]
        a = torch.cat([x.mean(3, keepdim=True), x.mean(2, keepdim=True).transpose(2, 3)], dim=2)  # (N,C,T+V,1)
        a = self.fc(a)
        at = torch.sigmoid(self.fc_t(a[:, :, :T]))                  # (N,C,T,1)
        av = torch.sigmoid(self.fc_v(a[:, :, T:])).transpose(2, 3)  # (N,C,1,V)
        return x * at * av


class _SepBlock(nn.Module):
    """분리형 블록: 그래프 합성곱(1x1 + 이웃 합) -> 깊이별 시간 합성곱 + 점별 합성곱 -> ST-JointAtt, 잔차."""

    def __init__(self, cin: int, cout: int, A: torch.Tensor, stride: int = 1, k_temporal: int = 5):
        super().__init__()
        self.K = A.shape[0]
        self.spatial = nn.Conv2d(cin, cout * self.K, 1)
        self.edge = nn.Parameter(torch.ones_like(A))
        self.bn1 = nn.BatchNorm2d(cout)
        self.depth = nn.Conv2d(cout, cout, (k_temporal, 1), (stride, 1), ((k_temporal - 1) // 2, 0), groups=cout)
        self.point = nn.Conv2d(cout, cout, 1)
        self.bn2 = nn.BatchNorm2d(cout)
        self.att = _STJointAtt(cout)
        self.res = (nn.Identity() if cin == cout and stride == 1
                    else nn.Sequential(nn.Conv2d(cin, cout, 1, (stride, 1)), nn.BatchNorm2d(cout)))
        self.act = nn.SiLU()

    def forward(self, x: torch.Tensor, A: torch.Tensor) -> torch.Tensor:
        s = self.spatial(x)
        n, _, t, v = s.shape
        s = torch.einsum("nkctv,kvw->nctw", s.view(n, self.K, -1, t, v), A * self.edge)
        s = self.act(self.bn1(s))
        s = self.bn2(self.point(self.depth(s)))
        return self.act(self.att(s) + self.res(x))


class EfficientGCN(_GCNBase):
    """EfficientGCN(Song et al., TPAMI 2022) 구조: 관절·속도·뼈 3갈래 입력(우리 데이터에서 만든다) -> 갈래별 BN과
    stem + 분리형 블록 1 -> 채널 이어 붙임 -> 분리형 블록(+ST-JointAtt) 몇 층 -> 전역 평균 -> 운동별 머리."""

    def __init__(self, heads: dict[str, int], variant: str = "B0", dropout: float = 0.1, in_channels: int = 3):
        super().__init__()
        if variant not in _EFF_VARIANTS:
            raise ValueError(f"지원하지 않는 변형: {variant} (가능: {sorted(_EFF_VARIANTS)})")
        cfg = _EFF_VARIANTS[variant]
        stem = cfg["stem"]
        if cfg["blocks"][0][0] != 3 * stem:
            raise ValueError("첫 주 흐름 블록의 입력 채널은 3 x stem이어야 한다")
        self._setup(heads, cfg["blocks"][-1][1])
        self.in_bn = nn.ModuleList([nn.BatchNorm1d(in_channels * 17) for _ in range(3)])
        self.stems = nn.ModuleList([
            nn.Sequential(nn.Conv2d(in_channels, stem, 1), nn.BatchNorm2d(stem), nn.SiLU()) for _ in range(3)])
        self.branch_blocks = nn.ModuleList([_SepBlock(stem, stem, self.A) for _ in range(3)])
        self.blocks = nn.ModuleList([_SepBlock(a, b, self.A, s) for a, b, s in cfg["blocks"]])
        self.drop = nn.Dropout(dropout)

    def _branches(self, x: torch.Tensor) -> list[torch.Tensor]:
        """x (B,C,T,V) -> [관절, 속도, 뼈]. 속도는 프레임 차분(마지막 프레임 0), 뼈는 부모 대비 차이(뿌리는 0).
        C>=3이면 마지막 conf 채널은 뼈에서 두 끝 관절의 최솟값으로 둔다."""
        vel = torch.cat([x[:, :, 1:] - x[:, :, :-1], torch.zeros_like(x[:, :, :1])], dim=2)
        par = x[..., self.parent]  # 각 관절의 부모 값
        bone = x - par
        if x.shape[1] == 3:
            bone = torch.cat([bone[:, :2], torch.minimum(x[:, 2:3], par[:, 2:3])], dim=1)
        return [x, vel, bone]

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        h0 = self._check(x, exercise)
        outs = []
        for i, b in enumerate(self._branches(h0)):
            b = self.stems[i](_data_bn(self.in_bn[i], b))
            outs.append(self.branch_blocks[i](b, self.A))
        h = torch.cat(outs, dim=1)
        for blk in self.blocks:
            h = blk(h, self.A)
        return self.heads[exercise](self.drop(h.mean((2, 3))))
