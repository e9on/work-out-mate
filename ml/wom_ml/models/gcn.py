"""후보 6~8 골격 그래프 신경망: ST-GCN, CTR-GCN, EfficientGCN-B0.

인터페이스는 SmallGRU·TCN과 같다: __init__(heads, **cfg), forward(x (B,64,17,3) [x,y,conf], exercise) -> (B, 칸 수) 로짓.
머리는 운동별 nn.Linear(nn.ModuleDict), 머리가 없는 운동은 KeyError.
입력 (B,T,V,C)는 원 코드 형식 (B,C,T,V,M=1)에서 M을 뺀 (B,C,T,V)로 바꿔 쓴다(사람은 한 명).

그래프는 H36M 17점 연결을 `skeleton.H36M` 이름으로 정의한다(원 저장소의 NTU·COCO 그래프를 쓰지 않는다).
사전학습 가중치는 쓰지 않는다(그래프가 달라서).

출처와 라이선스
- ST-GCN: yysijie/st-gcn (BSD-2-Clause)의 net/st_gcn.py·net/utils/tgcn.py 구조를 따라 옮겼다.
  Copyright (c) 2018, Multimedia Laboratary, The Chinese University of Hong Kong. All rights reserved.
  소스 재배포 조건에 따라 이 고지문을 유지하고, 라이선스 전문(저작권 표시·조건·면책)은 저장소에 커밋한
  `ml/licenses/st-gcn-LICENSE.txt`에 둔다(원본 third_party/st-gcn/LICENSE를 그대로 옮김, third_party는 gitignore).
- CTR-GCN: 원 저장소(Uason-Chen/CTR-GCN, CC BY-NC 4.0 비상업)의 코드는 복사하지 않았다. 처음 구현이 원 코드와
  식별자·구성이 겹쳐 리뷰에서 지적되어, 논문(Chen et al., ICCV 2021) 수식만 근거로 이름·연산·층 구성을 다시 썼다
  (층 구성·시간 합성곱은 이 파일의 ST-GCN 재사용).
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
    A: np.ndarray          # (3,V,V) float32: 자기 / 중심 쪽(centripetal) / 바깥쪽(centrifugal), 열 정규화(세 부분집합을 더하면 열 합 1)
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
    # 자기 연결 포함 인접행렬을 열 차수로 정규화(원 ST-GCN의 A·D^-1). 자기 연결 부분도 같은 정규화를 거친다
    a_hat = adj.astype(np.float64) + np.eye(V)
    a_norm = a_hat / a_hat.sum(0, keepdims=True)
    A = np.zeros((3, V, V))
    A[0] = np.diag(np.diag(a_norm))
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
                 residual: bool = True, k_temporal: int = 9, gcn: nn.Module | None = None):
        super().__init__()
        self.gcn = gcn if gcn is not None else _GraphConv(cin, cout, k_spatial)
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
class ChannelTopologyRefine(nn.Module):
    """채널별 위상 정제 그래프 합성곱 한 부분집합분(Chen et al., ICCV 2021 논문 수식 기반 독자 구현).

    논문 식: 관절 i, j의 특징을 phi, psi로 줄인 뒤 차이에 비선형(tanh)을 걸고 lift로 출력 채널 수로 올려
    채널마다 다른 상관 Q[c,i,j]를 만든다. 정제 위상 R = shared_topology + refine_scale * Q 이고,
    출력 z[c,t,i] = sum_j R[c,i,j] * value(x)[c,t,j]. refine_scale은 0에서 시작하는 학습 스칼라(논문의 alpha).
    shared_topology는 호출 때 받은 고정 위상 A_k(방향은 [출발, 도착])에 학습 보정량을 더한 것이다.
    """

    def __init__(self, cin: int, cout: int, reduced: int | None = None):
        super().__init__()
        r = reduced or max(cin // 4, 4)
        self.phi = nn.Conv2d(cin, r, 1)
        self.psi = nn.Conv2d(cin, r, 1)
        self.lift = nn.Conv2d(r, cout, 1)
        self.value = nn.Conv2d(cin, cout, 1)
        self.refine_scale = nn.Parameter(torch.zeros(1))

    def forward(self, x: torch.Tensor, shared_topology: torch.Tensor) -> torch.Tensor:
        a = self.phi(x).mean(2)  # (N,r,V) 시간 평균
        b = self.psi(x).mean(2)
        # q[n,c,i,j]: 도착 관절 i, 출발 관절 j
        q = self.lift(torch.tanh(a.unsqueeze(-1) - b.unsqueeze(-2)))
        # shared_topology는 [출발,도착]이므로 (도착,출발)로 뒤집어 더한 뒤, 행렬곱 v @ R^T로 합산한다
        r = self.refine_scale * q + shared_topology.transpose(-1, -2)
        return torch.matmul(self.value(x), r.transpose(-1, -2))  # (N,C,T,V)


class _ChannelTopologyGraphConv(nn.Module):
    """_GraphConv와 같은 호출 형태(x, A) -> (N,C,T,V). 부분집합마다 ChannelTopologyRefine을 쓰고 합한다."""

    def __init__(self, cin: int, cout: int, k: int, num_nodes: int = 17):
        super().__init__()
        self.refines = nn.ModuleList([ChannelTopologyRefine(cin, cout) for _ in range(k)])
        self.shared_delta = nn.Parameter(torch.zeros(k, num_nodes, num_nodes))  # 위상 학습 보정량

    def forward(self, x: torch.Tensor, A: torch.Tensor) -> torch.Tensor:
        topo = A + self.shared_delta
        return sum(m(x, topo[i]) for i, m in enumerate(self.refines))


class CTRGCN(_GCNBase):
    """CTR-GCN 변형: 우리 ST-GCN과 같은 10층·채널 계획·시간 합성곱·잔차·머리를 쓰고,
    그래프 합성곱만 채널별 위상 정제(ChannelTopologyRefine)로 바꾼다.
    논문 수식 기반 독자 구현이며 원 저장소 코드는 쓰지 않았다(원 CTR-GCN의 다중 규모 TCN 등은 포함하지 않는다)."""

    def __init__(self, heads: dict[str, int], base: int = 64, dropout: float = 0.1, in_channels: int = 3):
        super().__init__()
        self._setup(heads, 4 * base)
        K = self.A.shape[0]
        self.data_bn = nn.BatchNorm1d(in_channels * 17)
        self.blocks = nn.ModuleList([
            _STGCNBlock(a, b, K, s, dropout if r else 0.0, r, gcn=_ChannelTopologyGraphConv(a, b, K))
            for a, b, s, r in _layer_cfg(in_channels, base)])
        self.drop = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor:
        h = _data_bn(self.data_bn, self._check(x, exercise))
        for blk in self.blocks:
            h = blk(h, self.A)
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
