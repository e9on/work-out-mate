"""후보 3~5 시간 흐름 신경망(TCN·TinyTransformer) 테스트."""
import pytest
import torch
import torch.nn.functional as F

from wom_ml.models.seq import TCN, TinyTransformer

HEADS = {"squat": 5, "pushup": 3}


def _make(name):
    if name == "tcn":
        return TCN(HEADS, channels=32, levels=4, kernel=5, dropout=0.0)
    return TinyTransformer(HEADS, dim=32, depth=2, heads_attn=4, dropout=0.0)


@pytest.mark.parametrize("name", ["tcn", "transformer"])
def test_forward_shapes(name):
    m = _make(name).eval()
    x = torch.randn(4, 64, 17, 3)
    assert m(x, "squat").shape == (4, 5)
    assert m(x, "pushup").shape == (4, 3)
    with pytest.raises(KeyError):
        m(x, "lunge")


def test_transformer_rejects_wrong_length():
    m = _make("transformer").eval()
    with pytest.raises(ValueError):
        m(torch.randn(2, 32, 17, 3), "squat")


@pytest.mark.parametrize("name", ["tcn", "transformer"])
def test_overfit_tiny_batch(name):
    torch.manual_seed(0)
    m = _make(name).train()
    x = torch.randn(16, 64, 17, 3)
    y = (torch.rand(16, 5) > 0.5).float()
    opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    loss = None
    for _ in range(200):
        opt.zero_grad()
        loss = F.binary_cross_entropy_with_logits(m(x, "squat"), y)
        loss.backward()
        opt.step()
        if loss.item() < 0.05:
            break
    assert loss.item() < 0.05
