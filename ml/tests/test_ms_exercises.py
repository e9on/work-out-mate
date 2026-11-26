from wom_ml.exercises import EXERCISES, HEAD_LABELS
from wom_ml.sources import binary_labels


def test_v2_heads_unchanged():
    assert HEAD_LABELS["squat"] == ["kneeIn", "shallow", "feetWide", "trunkLean", "anyError"]
    assert HEAD_LABELS["lunge"] == ["shallow", "kneeOverToe", "anyError"]
    assert HEAD_LABELS["plank"] == ["archedBack", "hunchBack", "anyError"]


def test_every_head_ends_with_any():
    assert all(v[-1] == "anyError" for v in HEAD_LABELS.values())


def test_binary_only_exercise():
    assert HEAD_LABELS["pushup"] == ["anyError"]
    assert binary_labels("pushup", 1) == {"anyError": 1}


def test_plank_is_hold():
    assert EXERCISES["plank"].hold and not EXERCISES["squat"].hold


def test_signals_and_new_heads():
    assert EXERCISES["pushup"].signal == "shoulder_height"
    assert EXERCISES["fms_rotary"].signal is None and EXERCISES["bench"].signal is None
    assert HEAD_LABELS["curl"] == ["drag", "half", "heave", "swing", "anyError"]
    assert HEAD_LABELS["deadlift"] == ["kneeForward", "roundBack", "anyError"]
    assert list(HEAD_LABELS)[:3] == ["squat", "lunge", "plank"]
