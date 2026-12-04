"""FMS(Azure Kinect) 로더 테스트. 작은 가짜 JSON으로 만든다."""
import json
from pathlib import Path

import numpy as np

from wom_ml.sources import fms


def _body(level=2, x0=100.0):
    pos2d = [[x0 + i, 200.0 + 2 * i] for i in range(32)]
    return {"body_id": 1, "confidence_level": [level] * 32, "joint_orientations": [],
            "joint_position_2d_color": pos2d, "joint_positions": [[0, 0, 0]] * 32}


def _write(root: Path, view: str, s: str, m: str, e: str, frames):
    d = root / "Skeleton data" / view.capitalize()
    d.mkdir(parents=True, exist_ok=True)
    doc = {"frames": [{"bodies": b, "frame_id": i, "num_bodies": len(b), "timestamp_usec": i}
                      for i, b in enumerate(frames)],
           "original_frmae_num": [], "total_frames": len(frames)}
    (d / f"{view}_{s}_{m}_20210522141451_{e}.json").write_text(json.dumps(doc), encoding="utf8")


def _make(tmp_path, scores):
    """scores: {(s,m,e): [a,b,c]} — 정면·측면 파일을 모두 만든다."""
    exp: dict = {}
    for (s, m, e), v in scores.items():
        exp.setdefault(s, {}).setdefault(m, {})[e] = v
        for view in ("front", "side"):
            _write(tmp_path, view, s, m, e, [[_body()], [_body()], [_body()]])
    (tmp_path / "Experts_score.json").write_text(json.dumps(exp), encoding="utf8")
    return tmp_path


def test_fms_m02_two_is_normal(tmp_path):
    reps, sk = fms.load_fms(_make(tmp_path, {("s01", "m02", "e1"): [2, 2, 1]}))
    assert len(reps) == 2 and sk == []
    assert all(r.labels["anyError"] == 0 and r.exercise == "squat" for r in reps)


def test_fms_m01_two_is_error(tmp_path):
    reps, _ = fms.load_fms(_make(tmp_path, {("s01", "m01", "e1"): [2, 2, 2]}))
    assert all(r.labels["anyError"] == 1 and r.exercise == "squat" for r in reps)
    assert all(v == -1 for k, v in reps[0].labels.items() if k != "anyError")


def test_fms_m01_three_is_normal(tmp_path):
    reps, _ = fms.load_fms(_make(tmp_path, {("s01", "m01", "e1"): [3, 3, 1]}))
    assert all(r.labels["anyError"] == 0 for r in reps)


def test_fms_zero_excluded(tmp_path):
    reps, sk = fms.load_fms(_make(tmp_path, {("s01", "m03", "e1"): [0, 0, 1], ("s01", "m03", "e2"): [3, 3, 3]}))
    assert len(reps) == 2 and all(r.meta["episode"] == "e2" for r in reps)
    assert len(sk) == 2 and all(x["reason"] == "pain_score_0" for x in sk)


def test_front_side_two_reps_same_subject(tmp_path):
    reps, _ = fms.load_fms(_make(tmp_path, {("s07", "m11", "e1"): [3, 3, 3]}))
    assert sorted(r.meta["view"] for r in reps) == ["front", "side"]
    assert {r.subject for r in reps} == {"s07"} and {r.exercise for r in reps} == {"pushup"}
    assert reps[0].meta["movement"] == "m11" and reps[0].meta["episode"] == "e1"
    assert reps[0].source == "fms"


def test_movement_mapping():
    got = {m: fms.MOVEMENTS[m] for m in fms.MOVEMENTS}
    assert got["m01"] == got["m02"] == "squat" and got["m05"] == got["m06"] == "lunge"
    assert got["m07"] == got["m08"] == "fms_shoulderMobility" and got["m11"] == "pushup"
    assert {got[f"m{i}"] for i in (12, 13, 14, 15)} == {"fms_rotary"}


def test_kinect32_to_h36m_no_nan():
    frames = [[_body()], [], [_body(level=0)], [_body(level=1)]]
    arr = fms.to_h36m(frames)
    assert arr.shape == (4, 17, 3) and np.isfinite(arr).all()
    assert (arr[1, :, 2] == 0).all() and (arr[1, :, :2] == 0).all()      # 몸 없음
    assert (arr[2] == 0).all()                                           # level 0
    assert (arr[0, :, 2] == 1).all() and (arr[3, :, 2] == 1).all()
    # pelvis=Kinect 0, nose=27, l_shoulder=5, r_shoulder=12
    assert arr[0, 0, 0] == 100.0 and arr[0, 9, 0] == 127.0
    assert arr[0, 11, 0] == 105.0 and arr[0, 14, 0] == 112.0


def test_no_body_episode_skipped(tmp_path):
    root = _make(tmp_path, {("s01", "m01", "e1"): [3, 3, 3]})
    _write(root, "front", "s01", "m01", "e1", [[], []])
    reps, sk = fms.load_fms(root)
    assert [r.meta["view"] for r in reps] == ["side"]
    assert len(sk) == 1 and sk[0]["view"] == "front"
