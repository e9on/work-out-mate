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


def test_graph_normalization_and_partition():
    g = h36m_graph()
    idx = {n: i for i, n in enumerate(H36M)}
    # 자기 연결 포함 열 정규화(원 ST-GCN의 A·D^-1): 세 부분집합을 더하면 열 합이 1
    assert np.allclose(g.A.sum(axis=(0, 1)), 1.0, atol=1e-6)
    # 자기 부분집합은 대각만, 정규화 값은 1/(이웃 수+1)
    assert np.allclose(g.A[0], np.diag(np.diag(g.A[0])))
    assert np.isclose(g.A[0][idx["l_wrist"], idx["l_wrist"]], 1 / 2)
    assert np.isclose(g.A[0][idx["neck"], idx["neck"]], 1 / 5)
    # A[k][출발, 도착]: 중심(spine)에 가까운 이웃이 출발이면 1(centripetal), 먼 이웃이면 2
    assert g.A[1][idx["l_elbow"], idx["l_wrist"]] > 0 and g.A[2][idx["l_elbow"], idx["l_wrist"]] == 0
    assert g.A[2][idx["l_wrist"], idx["l_elbow"]] > 0 and g.A[1][idx["l_wrist"], idx["l_elbow"]] == 0
    assert g.A[1][idx["spine"], idx["neck"]] > 0 and g.A[2][idx["neck"], idx["spine"]] > 0
    assert g.hop[idx["l_wrist"]] == 4  # spine-neck-l_shoulder-l_elbow-l_wrist


def test_parent_from_pelvis_root():
    g = h36m_graph()
    idx = {n: i for i, n in enumerate(H36M)}
    assert g.parent[idx["pelvis"]] == idx["pelvis"]
    for child, par in [("l_wrist", "l_elbow"), ("r_ankle", "r_knee"), ("nose", "neck"), ("head", "nose"),
                       ("neck", "spine"), ("spine", "pelvis"), ("l_hip", "pelvis")]:
        assert g.parent[idx[child]] == idx[par], child


def test_efficientgcn_branches_use_parent():
    m = EfficientGCN(HEADS).eval()
    x = torch.randn(2, 3, 64, 17)  # (B,C,T,V)
    joint, vel, bone = m._branches(x)
    idx = {n: i for i, n in enumerate(H36M)}
    w, e, p = idx["l_wrist"], idx["l_elbow"], idx["pelvis"]
    assert torch.equal(joint, x)
    assert torch.allclose(bone[:, :2, :, w], x[:, :2, :, w] - x[:, :2, :, e])
    assert torch.allclose(bone[:, 2, :, w], torch.minimum(x[:, 2, :, w], x[:, 2, :, e]))
    assert torch.equal(bone[:, :2, :, p], torch.zeros_like(bone[:, :2, :, p]))  # 뿌리는 0
    assert torch.allclose(vel[:, :, 3], x[:, :, 4] - x[:, :, 3])
    assert torch.equal(vel[:, :, -1], torch.zeros_like(vel[:, :, -1]))


def test_stgcn_license_text_committed():
    """ST-GCN(BSD-2) 전문이 커밋 경로에 있고 gcn.py 고지가 그 경로를 가리킨다(최종 리뷰 4). MotionAGFormer(Apache-2.0)도."""
    from pathlib import Path

    import wom_ml.models.gcn as g
    import wom_ml.models.pretrained_skel as ps
    root = Path(__file__).resolve().parents[1]
    bsd = (root / "licenses" / "st-gcn-LICENSE.txt").read_text(encoding="utf8")
    for key in ("Copyright (c) 2018, Multimedia Laboratary", "Redistributions of source code must retain",
                "Redistributions in binary form", "THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS"):
        assert key in bsd, key
    assert "ml/licenses/st-gcn-LICENSE.txt" in g.__doc__
    apache = (root / "licenses" / "MotionAGFormer-LICENSE.txt").read_text(encoding="utf8")
    assert "Apache License" in apache and "Version 2.0" in apache
    assert "ml/licenses/MotionAGFormer-LICENSE.txt" in ps.__doc__
