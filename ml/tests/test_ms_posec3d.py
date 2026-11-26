"""후보 12 PoseC3D 테스트: 열 지도(순수 함수)와 3D CNN 모양."""
import numpy as np
import pytest
import torch

from wom_ml.models.posec3d import PoseC3D, joint_heatmaps

HEADS = {"squat": 5, "pushup": 3}


def _joints(n=2):
    X = np.zeros((n, 64, 17, 3), dtype=np.float32)
    X[..., 2] = 1.0  # conf 1
    return X


def test_heatmap_peak_at_joint():
    X = _joints(1)
    size = 56
    # 관절 3번을 화소 중심 (col=20, row=40)에 둔다: 좌표 = 화소/(size-1)*2-1
    X[0, :, 3, 0] = 20 / (size - 1) * 2 - 1
    X[0, :, 3, 1] = 40 / (size - 1) * 2 - 1
    H = joint_heatmaps(X, size=size)
    assert H.shape == (1, 17, 32, 56, 56)
    m = H[0, 3, 0]
    r, c = np.unravel_index(np.argmax(m), m.shape)
    assert (r, c) == (40, 20)
    assert m[r, c] == pytest.approx(1.0, abs=1e-5)


def test_zero_conf_zero_map():
    X = _joints(1)
    X[0, :, 5, :] = 0.0  # conf 0 관절은 좌표도 0
    H = joint_heatmaps(X)
    assert np.all(H[0, 5] == 0)
    assert H[0, 4].max() > 0.4  # 좌표 0은 화소 사이(27.5)라 최대 약 0.5


def test_forward_shapes():
    m = PoseC3D(HEADS, base_channels=8, dropout=0.0).eval()
    x = torch.rand(2, 64, 17, 3) * 2 - 1
    x[..., 2] = 1.0
    assert m(x, "squat").shape == (2, 5)
    assert m(x, "pushup").shape == (2, 3)
    with pytest.raises(KeyError):
        m(x, "lunge")


def test_frame_sampling_rule():
    """프레임 t의 관절 0을 열 t에 둔다(size=64). 출력 프레임 k의 피크 열이 원본 프레임 round(linspace(0,63,32))[k]여야 한다.
    첫(0)·끝(63) 프레임을 포함하고 간격은 2·3 혼합이다."""
    size = 64
    X = _joints(1)
    t = np.arange(64)
    X[0, :, 0, 0] = t / (size - 1) * 2 - 1
    X[0, :, 0, 1] = 0.0
    H = joint_heatmaps(X, size=size)
    cols = np.array([np.unravel_index(np.argmax(H[0, 0, k]), (size, size))[1] for k in range(32)])
    expected = np.round(np.linspace(0, 63, 32)).astype(int)
    assert cols[0] == 0 and cols[-1] == 63
    assert np.array_equal(cols, expected)
    assert set(np.diff(cols)) == {2, 3}
