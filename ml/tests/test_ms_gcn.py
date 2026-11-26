"""후보 6~8 GCN(ST-GCN, CTR-GCN, EfficientGCN-B0) 테스트."""
import numpy as np
import pytest
import torch
import torch.nn.functional as F

from wom_ml.models.gcn import CTRGCN, EfficientGCN, STGCN, h36m_graph
from wom_ml.skeleton import H36M

HEADS = {"squat": 5, "pushup": 3}


def _make(name):
    if name == "stgcn":
        return STGCN(HEADS, base=16, dropout=0.0)
    if name == "ctrgcn":
        return CTRGCN(HEADS, base=16, dropout=0.0)
    return EfficientGCN(HEADS, variant="B0", dropout=0.0)


NAMES = ["stgcn", "ctrgcn", "efficientgcn"]


@pytest.mark.parametrize("name", NAMES)
def test_forward_shapes(name):
    m = _make(name).eval()
    x = torch.randn(4, 64, 17, 3)
    assert m(x, "squat").shape == (4, 5)
    assert m(x, "pushup").shape == (4, 3)
    assert torch.isfinite(m(x, "squat")).all()
    with pytest.raises(KeyError):
        m(x, "lunge")


def test_h36m_graph_17_nodes_connected():
    g = h36m_graph()
    assert g.num_nodes == 17 == len(H36M)
    assert g.A.shape == (3, 17, 17)  # 자기, 중심 쪽, 바깥쪽
    assert np.isfinite(g.A).all() and (g.A >= 0).all()
    # 간선은 이름 기반: 팔꿈치-손목, 목-코, 골반-엉덩이가 있어야 하고 좌우가 대칭이다
    idx = {n: i for i, n in enumerate(H36M)}
    adj = g.adjacency
    assert adj[idx["l_elbow"], idx["l_wrist"]] and adj[idx["neck"], idx["nose"]]
    assert adj[idx["pelvis"], idx["r_hip"]] and not adj[idx["l_wrist"], idx["r_wrist"]]
    assert (adj == adj.T).all()
    # 한 덩어리로 이어짐(BFS)
    seen, todo = {0}, [0]
    while todo:
        for j in np.where(adj[todo.pop()])[0]:
            if int(j) not in seen:
                seen.add(int(j))
                todo.append(int(j))
    assert seen == set(range(17))
    # 몸통 중심(spine)은 홉 0이고 모든 관절의 홉 거리가 유한
    assert g.hop[idx["spine"]] == 0 and np.isfinite(g.hop).all()


@pytest.mark.parametrize("name", NAMES)
def test_overfit_tiny_batch(name):
    torch.manual_seed(0)
    m = _make(name).train()
    x = torch.randn(8, 64, 17, 3)
    y = (torch.rand(8, 5) > 0.5).float()
    opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    loss = None
    for _ in range(300):
        opt.zero_grad()
        loss = F.binary_cross_entropy_with_logits(m(x, "squat"), y)
        loss.backward()
        opt.step()
        if loss.item() < 0.05:
            break
    assert loss.item() < 0.05
