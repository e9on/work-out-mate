"""후보 11 AGFormerClassifier(MotionAGFormer 몸통) + 후보 9·10(MotionBERT) 전체 heads 테스트 — 합성 입력만.

weights=None(무작위 초기화)은 테스트 전용. 가중치 파일이 없으면 skipped_no_weights 경로를 확인한다.
"""
import pytest
import torch

from wom_ml import paths
from wom_ml.models import pretrained_skel as ps
from wom_ml.models.motionbert import MotionBertClassifier
from wom_ml.sources import ALL_HEAD_LABELS

torch.set_num_threads(min(4, torch.get_num_threads()))

HEADS = {ex: len(c) for ex, c in ALL_HEAD_LABELS.items()}
T = 64
SMALL = {"squat": 5, "pushup": 3}


def _ids(params):
    return {id(p) for p in params}


def test_agformer_loads_weights_or_skips(tmp_path):
    missing = tmp_path / "nope" / "motionagformer_s_h36m.bin"
    # 가중치 파일이 없으면 생성이 NoWeightsError(status=skipped_no_weights)로 끝난다
    with pytest.raises(ps.NoWeightsError) as e:
        ps.AGFormerClassifier(SMALL, weights=missing, freeze="probe")
    assert e.value.status == "skipped_no_weights"
    assert str(missing) in str(e.value) and "motionagformer_s_h36m.bin" in str(e.value)
    assert isinstance(e.value, FileNotFoundError)
    # build_or_skip은 예외 대신 (None, 상태)를 돌려준다
    model, status = ps.build_or_skip(SMALL, missing, "probe")
    assert model is None and status == "skipped_no_weights"
    # 기본 경로 상수
    assert ps.DEFAULT_WEIGHTS == paths.WEIGHTS / "motionagformer_s_h36m.bin"


def test_agformer_loads_synthetic_checkpoint(tmp_path):
    """업스트림 형식 합성 체크포인트({'model': {'module.'+키}, 'min_mpjpe': np.float64})를 읽는다."""
    import numpy as np

    torch.manual_seed(3)
    src = ps.build_backbone("xs")
    sd = {"module." + k: v.clone() for k, v in src.state_dict().items()}
    ck = tmp_path / "fake.pth.tr"
    torch.save({"epoch": 3, "lr": 1e-4, "model": sd, "min_mpjpe": np.float64(40.0)}, ck)
    m, status = ps.build_or_skip(SMALL, ck, "probe", variant="xs")
    assert status == "ok" and m.load_report["missing"] == []
    assert set(m.load_report["unexpected"]) == {"head.weight", "head.bias"}
    for k, v in m.backbone.state_dict().items():
        assert torch.equal(v, sd["module." + k]), k


class _Evil:
    """허용 목록에 없는 임의 클래스(weights_only가 거부해야 함)."""


def test_agformer_rejects_unsafe_pickle(tmp_path):
    ck = tmp_path / "evil.pth.tr"
    torch.save({"model": {}, "x": _Evil()}, ck)
    with pytest.raises(Exception) as e:
        ps.AGFormerClassifier(SMALL, weights=ck, freeze="probe", variant="xs")
    assert "weights_only" in str(e.value) or "Unsupported global" in str(e.value)


@pytest.fixture(scope="module")
def agf():
    torch.manual_seed(0)
    return {mode: ps.AGFormerClassifier(HEADS, weights=None, freeze=mode, variant="xs") for mode in ("probe", "full")}


def test_forward_shapes(agf):
    x = torch.randn(3, T, 17, 3)
    for m in agf.values():
        m.eval()
        for ex, k in HEADS.items():
            out = m(x, ex)
            assert out.shape == (3, k) and torch.isfinite(out).all()
    with pytest.raises(KeyError):
        agf["probe"](x, "pushup_nope")


def test_time_resampled_to_pretrained_length(agf):
    m = agf["probe"].eval()
    assert m.n_frames == 27
    assert m._resample(torch.randn(2, T, 17, 3)).shape == (2, 27, 17, 3)
    x27 = torch.randn(2, 27, 17, 3)
    assert m._resample(x27) is x27  # 길이가 같으면 그대로
    assert m(torch.randn(2, 100, 17, 3), "squat").shape == (2, HEADS["squat"])  # 다른 길이도 받는다
    with pytest.raises(ValueError):
        m(torch.randn(2, T, 16, 3), "squat")


def test_probe_trains_heads_only(agf):
    m = agf["probe"]
    assert _ids(m.trainable_parameters()) == _ids(m.heads.parameters())
    assert len(m.param_groups(1e-3)) == 1
    m.train()
    assert not m.backbone.training and all(not mod.training for mod in m.backbone.modules())


def test_full_trains_all_with_tenth_backbone_lr(agf):
    m = agf["full"]
    assert _ids(m.trainable_parameters()) == _ids(m.parameters())
    head, body = m.param_groups(1e-3)
    assert head["lr"] == pytest.approx(1e-3) and body["lr"] == pytest.approx(1e-4)
    assert isinstance(m.backbone.head, torch.nn.Identity)
    m.train()
    m.zero_grad(set_to_none=True)
    m(torch.randn(2, T, 17, 3), "squat").sum().backward()
    assert m.backbone.joints_embed.weight.grad is not None


def test_head_is_v2_joint_mlp(agf):
    h = agf["probe"].heads["squat"]
    kinds = [type(l).__name__ for l in h]
    assert kinds == ["Flatten", "Linear", "BatchNorm1d", "ReLU", "Dropout", "Linear"]
    assert h[1].in_features == 17 * 512 and h[1].out_features == 2048 and h[4].p == 0.5


def test_features_joint_and_head_logits_match_forward(agf):
    m = agf["probe"].eval()
    x = torch.randn(2, T, 17, 3)
    f = m.features_joint(x)
    assert f.shape == (2, 17, 512)
    assert torch.allclose(m.head_logits(f, "squat"), m(x, "squat"), atol=1e-6)
    assert m.backbone_fingerprint() == m.loaded_fingerprint


def test_bad_args():
    with pytest.raises(ValueError):
        ps.AGFormerClassifier(SMALL, weights=None, freeze="half", variant="xs")
    with pytest.raises(ValueError):
        ps.AGFormerClassifier(SMALL, weights=None, freeze="probe", variant="zz")


def test_third_party_import_leaves_no_global_names():
    import sys

    ps.build_backbone("xs")
    assert "model" not in sys.modules or not hasattr(sys.modules["model"], "MotionAGFormer")
    assert str(ps.AGF_ROOT) not in sys.path


def test_param_counts_match_upstream_table():
    """공개 표(XS 2.2M, S 4.8M)와 3D 출력 머리 포함 몸통 파라미터 수가 맞는지(±5%)."""
    for v, expect in (("xs", 2.2e6), ("s", 4.8e6)):
        n = sum(p.numel() for p in ps.build_backbone(v).parameters())
        assert abs(n - expect) / expect < 0.05, (v, n)


# ---- 후보 9·10: 기존 MotionBertClassifier를 전체 운동 heads로 -------------------------------------
@pytest.mark.parametrize("mode", ["probe", "full"])
def test_motionbert_all_heads_forward(mode):
    torch.manual_seed(0)
    m = MotionBertClassifier(HEADS, weights=None, freeze=mode, head="joint_mlp").eval()
    x = torch.randn(2, T, 17, 3)
    assert len(m.heads) == len(HEADS)
    for ex, k in HEADS.items():
        assert m(x, ex).shape == (2, k)
