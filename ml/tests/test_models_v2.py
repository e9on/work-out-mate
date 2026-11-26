"""2차: 관절 유지 머리(joint_mlp)와 고정 몸통 특징 캐시 테스트 — 합성 입력만(개인 녹화는 열지 않는다)."""
import numpy as np
import pytest
import torch
from torch import nn

from wom_ml import paths
from wom_ml.feature_cache import backbone_key16, cached_features, feature_key
from wom_ml.models.motionbert import LITE_CFG, MotionBertClassifier
from wom_ml.sources import HEAD_LABELS

# test_motionbert.py와 같은 이유로 CPU 스레드 제한(결과에는 영향 없음)
torch.set_num_threads(min(4, torch.get_num_threads()))

HEADS = {ex: len(c) for ex, c in HEAD_LABELS.items()}
T = 64
REAL_WEIGHTS = paths.WEIGHTS / "motionbert_lite.bin"


@pytest.fixture(scope="module")
def joint_probe():
    torch.manual_seed(0)
    return MotionBertClassifier(HEADS, weights=None, freeze="probe", head="joint_mlp")


def _x(n=3, seed=0):
    g = torch.Generator().manual_seed(seed)
    return torch.rand(n, T, 17, 3, generator=g) * 2 - 1


def test_joint_mlp_output_shape(joint_probe):
    joint_probe.eval()
    x = _x()
    for ex, k in HEADS.items():
        assert joint_probe(x, ex).shape == (3, k)


def test_joint_mlp_structure_matches_brief(joint_probe):
    h = joint_probe.heads["squat"]
    lin = [m for m in h.modules() if isinstance(m, nn.Linear)]
    assert [(l.in_features, l.out_features) for l in lin] == [(17 * 512, 2048), (2048, HEADS["squat"])]
    kinds = [type(m) for m in h if not isinstance(m, nn.Flatten)]
    assert kinds == [nn.Linear, nn.BatchNorm1d, nn.ReLU, nn.Dropout, nn.Linear]
    assert [m for m in h if isinstance(m, nn.Dropout)][0].p == 0.5


def test_joint_mlp_probe_trains_heads_only(joint_probe):
    m = joint_probe
    assert {id(p) for p in m.trainable_parameters()} == {id(p) for p in m.heads.parameters()}
    assert all(not p.requires_grad for p in m.backbone.parameters())
    assert [g["lr"] for g in m.param_groups(1e-3)] == [1e-3]


def test_features_joint_shape_and_mean_matches_features(joint_probe):
    joint_probe.eval()
    x = _x(2)
    fj = joint_probe.features_joint(x)
    assert fj.shape == (2, 17, LITE_CFG["dim_rep"])
    assert torch.allclose(fj.mean(1), joint_probe.features(x), atol=1e-5)


def test_default_head_is_mean_linear():
    m = MotionBertClassifier(HEADS, weights=None, freeze="probe")
    assert m.head == "mean_linear"
    assert all(isinstance(h, nn.Linear) and h.in_features == 512 for h in m.heads.values())


def test_bad_head_raises():
    with pytest.raises(ValueError):
        MotionBertClassifier(HEADS, weights=None, freeze="probe", head="attention")


def test_joint_mlp_batch_of_one_in_eval(joint_probe):
    joint_probe.eval()
    assert joint_probe(_x(1), "plank").shape == (1, HEADS["plank"])


# ---------------------------------------------------------------- 특징 캐시
@pytest.mark.parametrize("head", ["joint_mlp", "mean_linear"])
def test_cached_logits_match_uncached(tmp_path, head):
    """캐시를 쓴 probe의 로짓 = 캐시를 쓰지 않은 계산(1e-5 안, Review Focus 5)."""
    torch.manual_seed(1)
    m = MotionBertClassifier(HEADS, weights=None, freeze="probe", head=head)
    m.eval()
    X = _x(5, seed=3).numpy()
    key = feature_key(m, X)
    F = cached_features(m, X, key, cache_dir=tmp_path, batch_size=2)
    assert F.shape == (5, 17, 512) and F.dtype == np.float32
    with torch.no_grad():
        direct = m(torch.as_tensor(X), "squat")
        cached = m.head_logits(torch.as_tensor(F), "squat")
    assert torch.allclose(direct, cached, atol=1e-5)


def test_cache_file_written_and_reused(tmp_path, joint_probe, monkeypatch):
    X = _x(3, seed=5).numpy()
    key = feature_key(joint_probe, X)
    F1 = cached_features(joint_probe, X, key, cache_dir=tmp_path)
    assert (tmp_path / f"{key}.npy").is_file()

    def boom(*a, **k):
        raise AssertionError("캐시가 있으면 몸통을 다시 돌리지 않아야 함")

    monkeypatch.setattr(joint_probe, "features_joint", boom)
    F2 = cached_features(joint_probe, X, key, cache_dir=tmp_path)
    assert np.array_equal(F1, F2)


def test_feature_key_depends_on_input_and_weights(joint_probe):
    X = _x(3, seed=5).numpy()
    k1 = feature_key(joint_probe, X)
    assert k1.endswith("_joint") and len(k1.split("_")) == 3
    assert all(len(p) == 16 for p in k1.split("_")[:2])
    assert feature_key(joint_probe, X.copy()) == k1
    X2 = X.copy()
    X2[0, 0, 0, 0] += 1
    assert feature_key(joint_probe, X2) != k1
    torch.manual_seed(9)
    other = MotionBertClassifier(HEADS, weights=None, freeze="probe", head="joint_mlp")
    assert feature_key(other, X) != k1


def test_cache_key_follows_loaded_backbone_not_file(tmp_path):
    """모델을 만든 뒤 가중치 파일이 바뀌어도 키는 모델이 실제로 읽은 몸통을 따른다."""
    from wom_ml.models.motionbert import build_backbone

    def save(seed, path):
        torch.manual_seed(seed)
        sd = {"module." + k: v.clone() for k, v in build_backbone().state_dict().items()}
        torch.save({"model_pos": sd}, path)

    ck = tmp_path / "w.bin"
    save(10, ck)
    m = MotionBertClassifier(HEADS, weights=ck, freeze="probe", head="joint_mlp")
    X = _x(2).numpy()
    k1 = feature_key(m, X)
    save(11, ck)  # 같은 경로의 파일을 다른 가중치로 덮어씀
    assert feature_key(m, X) == k1
    m2 = MotionBertClassifier(HEADS, weights=ck, freeze="probe", head="joint_mlp")
    assert feature_key(m2, X) != k1
    assert k1.split("_")[0] == backbone_key16(m)  # 키 앞부분 = 읽은 몸통 지문 기반 몸통 키


def test_cache_refuses_changed_backbone(tmp_path):
    """가중치를 읽은 뒤 몸통이 바뀌면(예: 다른 체크포인트를 덮어씀) 읽은 몸통 지문 기반 키가 지금 몸통을 대표하지 못하므로 거부."""
    torch.manual_seed(2)
    m = MotionBertClassifier(HEADS, weights=None, freeze="probe", head="joint_mlp")
    with torch.no_grad():
        m.backbone.joints_embed.weight.add_(1.0)
    X = _x(2).numpy()
    with pytest.raises(ValueError):
        feature_key(m, X)


def test_cache_refuses_non_probe(tmp_path):
    m = MotionBertClassifier(HEADS, weights=None, freeze="full", head="joint_mlp")
    X = _x(2).numpy()
    with pytest.raises(ValueError):
        cached_features(m, X, "k", cache_dir=tmp_path)


def test_cache_rejects_wrong_shape_file(tmp_path, joint_probe):
    X = _x(2).numpy()
    np.save(tmp_path / "bad.npy", np.zeros((3, 17, 512), np.float32))
    with pytest.raises(ValueError):
        cached_features(joint_probe, X, "bad", cache_dir=tmp_path)


@pytest.mark.skipif(not REAL_WEIGHTS.exists(), reason="ml/weights/motionbert_lite.bin 없음")
def test_real_weights_cached_logits_match_uncached(tmp_path):
    torch.manual_seed(0)
    m = MotionBertClassifier(HEADS, weights=REAL_WEIGHTS, freeze="probe", head="joint_mlp")
    m.eval()
    X = _x(4, seed=7).numpy()
    key = feature_key(m, X)
    F = cached_features(m, X, key, cache_dir=tmp_path)
    with torch.no_grad():
        for ex in HEADS:
            assert torch.allclose(m(torch.as_tensor(X), ex), m.head_logits(torch.as_tensor(F), ex), atol=1e-5)
