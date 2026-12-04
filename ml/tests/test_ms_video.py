"""후보 13~15 영상 모델(VideoClassifier) — 무작위 초기화·합성 체크포인트만 쓴다(사전학습 가중치는 받지 않는다)."""
import numpy as np
import pytest
import torch

from wom_ml import paths
from wom_ml.models import video as V
from wom_ml.models.pretrained_skel import NoWeightsError

torch.set_num_threads(min(4, torch.get_num_threads()))
HEADS = {"squat": 5, "pushup": 3}
ARCHS = ["tsm_mbv2", "x3d_s", "videomae_s"]


def _clip(b=2, size=64):
    g = torch.Generator().manual_seed(0)
    return torch.randint(0, 256, (b, 16, 3, size, size), dtype=torch.uint8, generator=g)


@pytest.mark.parametrize("arch", ARCHS)
def test_forward_shapes_each_arch(arch):
    m = V.VideoClassifier(HEADS, arch, None, "full").eval()
    with torch.no_grad():
        for ex, n in HEADS.items():
            assert m(_clip(), ex).shape == (2, n)
        # float 0~1 입력도 같은 모양
        assert m(_clip().float() / 255, "squat").shape == (2, 5)
    with pytest.raises(KeyError):
        m(_clip(), "lunge")


@pytest.mark.parametrize("arch", ARCHS)
def test_skip_when_no_weights(arch, tmp_path):
    missing = tmp_path / "nope" / "w.bin"
    with pytest.raises(NoWeightsError) as e:
        V.VideoClassifier(HEADS, arch, missing, "probe")
    assert e.value.status == "skipped_no_weights" and isinstance(e.value, FileNotFoundError)
    assert str(missing) in str(e.value) and V._WEIGHT_INFO[arch].split()[0] in str(e.value)
    model, status = V.build_or_skip(HEADS, arch, missing, "probe")
    assert model is None and status == "skipped_no_weights"
    assert V.ARCHS[arch]["default_weights"].parent == paths.WEIGHTS


def test_movinet_not_implemented_and_bad_args():
    with pytest.raises(NotImplementedError):
        V.VideoClassifier(HEADS, "movinet_a0", None, "probe")
    with pytest.raises(ValueError):
        V.VideoClassifier(HEADS, "nope", None, "probe")
    with pytest.raises(ValueError):
        V.VideoClassifier(HEADS, "tsm_mbv2", None, "half")


@pytest.mark.parametrize("arch", ARCHS)
def test_probe_freezes_backbone_full_uses_lower_lr(arch):
    p = V.VideoClassifier(HEADS, arch, None, "probe")
    p.train()
    assert not any(q.requires_grad for q in p.backbone.parameters())
    assert not p.backbone.training and p.heads.training
    assert len(p.param_groups(1e-3)) == 1
    out = p(_clip(1), "squat")
    out.sum().backward()
    assert all(q.grad is None for q in p.backbone.parameters())
    f = V.VideoClassifier(HEADS, arch, None, "full")
    g = f.param_groups(1e-3)
    assert len(g) == 2 and g[1]["lr"] == pytest.approx(1e-4)
    assert f.backbone.training is True


def test_tsm_shift_rule():
    n = 4
    conv = torch.nn.Identity()
    s = V._Shift(conv, n_segment=n, div=4)
    x = torch.arange(n, dtype=torch.float32).view(1, n, 1, 1, 1).expand(1, n, 8, 1, 1).reshape(n, 8, 1, 1)
    y = s(x).view(n, 8)
    # 채널 0~1: 앞 프레임 값을 가져옴(마지막은 0), 2~3: 뒤 프레임 값(처음은 0), 나머지 그대로
    assert y[:, 0].tolist() == [1, 2, 3, 0]
    assert y[:, 2].tolist() == [0, 0, 1, 2]
    assert y[:, 5].tolist() == [0, 1, 2, 3]


def test_tsm_samples_8_of_16_frames():
    m = V.VideoClassifier(HEADS, "tsm_mbv2", None, "probe")
    assert m.n_segments == 8
    # shift가 들어간 블록 수: 잔차가 있는 expand>1 블록
    n_shift = sum(isinstance(x, V._Shift) for x in m.backbone.modules())
    assert n_shift == 10


def test_tsm_synthetic_checkpoint_roundtrip(tmp_path):
    torch.manual_seed(1)
    src = V.TSMMobileNetV2()
    sd = {"module.base_model." + k: v for k, v in src.state_dict().items()}
    sd["module.new_fc.weight"], sd["module.new_fc.bias"] = torch.zeros(400, 1280), torch.zeros(400)
    ck = tmp_path / "tsm.pth"
    torch.save({"epoch": 1, "state_dict": sd}, ck)
    m, st = V.build_or_skip(HEADS, "tsm_mbv2", ck, "probe")
    assert st == "ok" and m.load_report["missing"] == [] and m.load_report["unexpected"] == []
    for k, v in src.state_dict().items():
        assert torch.equal(m.backbone.state_dict()[k], v)


def test_x3d_synthetic_checkpoint_roundtrip(tmp_path):
    torch.manual_seed(2)
    net = V._build_x3d_s()
    ck = tmp_path / "X3D_S.pyth"
    torch.save({"epoch": 1, "model_state": net.state_dict()}, ck)
    m, st = V.build_or_skip(HEADS, "x3d_s", ck, "probe")
    assert st == "ok" and m.load_report["missing"] == [] and "blocks.5.proj.weight" not in m.backbone.state_dict()
    assert torch.equal(m.backbone.blocks[0].conv.conv_xy.weight, net.blocks[0].conv.conv_xy.weight)


def test_videomae_synthetic_checkpoint_roundtrip(tmp_path):
    from transformers import VideoMAEForVideoClassification

    torch.manual_seed(3)
    src = VideoMAEForVideoClassification(V._videomae_config())
    d = tmp_path / "videomae"
    src.save_pretrained(d)
    m, st = V.build_or_skip(HEADS, "videomae_s", d, "probe")
    assert st == "ok" and m.load_report["unexpected"] == []
    a = src.videomae.embeddings.patch_embeddings.projection.weight
    assert torch.equal(m.backbone.videomae.embeddings.patch_embeddings.projection.weight, a)


def test_train_defaults_and_clips_to_input():
    d = V.VideoClassifier.train_defaults("videomae_s")
    assert d["batch_size"] * d["grad_accum"] == 16 and d["size"] == 224
    assert V.VideoClassifier.train_defaults("x3d_s")["size"] == 160
    a = np.zeros((2, 16, 24, 24, 3), np.uint8)
    a[0, 0, 5, 7] = (1, 2, 3)
    t = V.clips_to_input(a)
    assert t.shape == (2, 16, 3, 24, 24) and t.dtype == torch.uint8 and t[0, 0, :, 5, 7].tolist() == [1, 2, 3]
    with pytest.raises(ValueError):
        V.clips_to_input(np.zeros((2, 16, 24, 24), np.uint8))


@pytest.mark.parametrize("arch", ARCHS)
def test_probe_backbone_is_eval_right_after_construction(arch):
    """train()/eval()을 부르지 않아도 probe 몸통은 eval이라 BatchNorm 통계가 변하지 않는다."""
    m = V.VideoClassifier(HEADS, arch, None, "probe")
    assert m.backbone.training is False
    before = {k: v.clone() for k, v in m.backbone.state_dict().items()}
    m(_clip(2), "squat")  # 모드 호출 없이 바로 사용
    assert all(torch.equal(before[k], v) for k, v in m.backbone.state_dict().items())
    assert V.VideoClassifier(HEADS, arch, None, "full").backbone.training is True


def test_missing_keys_rejected(tmp_path):
    src = V.TSMMobileNetV2()
    sd = {k: v for k, v in src.state_dict().items() if not k.startswith("features.5.")}
    ck = tmp_path / "tsm_bad.pth"
    torch.save(sd, ck)
    with pytest.raises(RuntimeError, match="가중치에 없는 몸통 키"):
        V.VideoClassifier(HEADS, "tsm_mbv2", ck, "probe")
    net = V._build_x3d_s()
    sd = {k: v for k, v in net.state_dict().items() if not k.startswith("blocks.2.")}
    ck2 = tmp_path / "x3d_bad.pyth"
    torch.save({"model_state": sd}, ck2)
    with pytest.raises(RuntimeError, match="가중치에 없는 몸통 키"):
        V.VideoClassifier(HEADS, "x3d_s", ck2, "probe")


def test_videomae_empty_or_file_path_skips(tmp_path):
    empty = tmp_path / "empty"
    empty.mkdir()
    f = tmp_path / "file.bin"
    f.write_bytes(b"x")
    for p in (empty, f):
        model, status = V.build_or_skip(HEADS, "videomae_s", p, "probe")
        assert model is None and status == "skipped_no_weights"
