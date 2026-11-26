import numpy as np
import pytest

from wom_ml.exercises import EXERCISES
from wom_ml.segment import hold_segment, hysteresis_reps, signal_of, windows
from wom_ml.skeleton import H36M

I = {n: i for i, n in enumerate(H36M)}


def _sine(n_cycles=10, hz=0.5, fps=30):
    t = np.arange(int(n_cycles / hz * fps)) / fps
    return -np.cos(2 * np.pi * hz * t)   # 맨 아래에서 시작


def test_sine_gives_n_reps():
    sig = _sine()
    reps = hysteresis_reps(sig)
    assert len(reps) == 10
    for s, e, x in reps:
        assert s < x < e
        assert sig[x] > 0.9


def test_segment_flat_signal_returns_empty():
    assert hysteresis_reps(np.ones(300)) == []
    assert hysteresis_reps(np.full(300, np.nan)) == []


def test_min_range_filters_small_motion():
    assert len(hysteresis_reps(0.05 * _sine(), min_range=0.15)) == 0
    assert len(hysteresis_reps(0.5 * _sine(), min_range=0.15)) == 10


def test_nan_frames_tolerated():
    sig = _sine()
    rng = np.random.default_rng(0)
    sig[rng.random(len(sig)) < 0.1] = np.nan
    assert len(hysteresis_reps(sig)) == 10


def test_windows_2s_hop1s():
    assert windows(0, 150, 30.0) == [(0, 60), (30, 90), (60, 120), (90, 150)]
    assert windows(0, 50, 30.0) == []
    assert windows(10, 70, 30.0) == [(10, 70)]


def _skel(f, ankle_x=None):
    """옆에서 본 곧은 플랭크: 어깨 x=0, 엉덩이 x=1, 발목 x=2(y 같음)."""
    s = np.zeros((f, 17, 3))
    s[:, :, 2] = 1.0
    for n, x in [("l_shoulder", 0), ("r_shoulder", 0), ("l_hip", 1), ("r_hip", 1),
                 ("l_ankle", 2), ("r_ankle", 2)]:
        s[:, I[n], 0] = x
    return s


def test_hold_segment_trims_setup():
    fps = 30.0
    n_a, n_h, n_b = 30, 150, 30        # 앞 1초 움직임, 5초 정지, 뒤 1초 움직임
    s = _skel(n_a + n_h + n_b)
    rng = np.random.default_rng(1)
    for sl in (slice(0, n_a), slice(n_a + n_h, None)):
        k = s[sl].shape[0]
        s[sl, :, 0] += np.cumsum(rng.normal(0, 0.05, (k, 1)), axis=0) + np.linspace(0, 1, k)[:, None]
        s[sl, :, 1] += np.cumsum(rng.normal(0, 0.05, (k, 1)), axis=0)
    st, en = hold_segment(s, fps)
    assert abs(st - n_a) <= 0.2 * fps
    assert abs(en - (n_a + n_h)) <= 0.2 * fps


def test_hold_segment_bent_body_returns_none():
    s = _skel(100)
    s[:, [I["l_hip"], I["r_hip"]], 1] = -1.5      # 엉덩이가 확 솟음: 각도 160도 미만
    assert hold_segment(s, 30.0) is None


def test_signal_of_all_exercise_names_and_nan():
    names = {d.signal for d in EXERCISES.values() if d.signal}
    seq = np.random.default_rng(0).normal(size=(40, 17, 3))
    seq[..., 2] = 1.0
    seq[5, :, 2] = 0.0                       # 무효 프레임
    for nm in names:
        sg = signal_of(nm, seq)
        assert sg.shape == (40,), nm
        assert np.isnan(sg[5]), nm
        assert np.isfinite(sg[10]), nm
    with pytest.raises(ValueError):
        signal_of("nope", seq)


def test_pelvis_height_orientation_and_scale():
    s = np.zeros((3, 17, 3)); s[..., 2] = 1
    for h, k, a, x in [("l_hip", "l_knee", "l_ankle", -0.1), ("r_hip", "r_knee", "r_ankle", 0.1)]:
        s[:, I[h], :2] = [x, 0]; s[:, I[k], :2] = [x, 1]; s[:, I[a], :2] = [x, 2]
    s[:, I["pelvis"], 1] = [0.0, 0.5, 1.0]
    sg = signal_of("pelvis_height", s)
    assert sg[0] < sg[1] < sg[2]             # 내려앉을수록(y 증가) 커진다
    assert sg[2] - sg[0] == pytest.approx(1.0 / 2.0)   # 다리 길이 2 단위로 정규화
