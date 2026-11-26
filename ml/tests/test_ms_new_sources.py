"""MyDeadlift·mohamad 푸시업 로더 테스트. 포즈 JSON은 사인 모양 가짜 신호로 만든다."""
import json
from pathlib import Path

import numpy as np

from wom_ml.sources import make_labels, binary_labels
from wom_ml.sources import mydeadlift as dl
from wom_ml.sources import mohamad as mh


def _doc(frames, fps=30.0):
    return {"file": "x", "fps": fps, "stride": 1, "w": 400, "h": 800, "n_src_frames": len(frames), "frames": frames}


def _deadlift_frames(n=120):
    """클립은 굽힌 채 시작해 서고(가운데) 다시 굽힌다. 몸통 기울기 θ가 60→0→60도(hip_angle = θ)."""
    out = []
    for i in range(n):
        th = np.radians(30 + 30 * np.cos(2 * np.pi * i / n))
        k = np.zeros((26, 2))
        hip = np.array([200.0, 400.0])
        sh = hip + 200 * np.array([np.sin(th), -np.cos(th)])
        k[5], k[6] = sh + (-20, 0), sh + (20, 0)
        k[11], k[12] = hip + (-20, 0), hip + (20, 0)
        k[13], k[14] = hip + (-20, 200), hip + (20, 200)
        k[15], k[16] = hip + (-20, 400), hip + (20, 400)
        k[0], k[1], k[2] = sh + (0, -40), sh + (-5, -45), sh + (5, -45)
        out.append({"t": i * 33, "k": k.tolist(), "s": [1.0] * 26, "box": [0, 0, 400, 800]})
    return out


def _pushup_frames(cycles, n=75):
    """어깨 y가 100~160을 오르내린다(몸통 길이 약 200 → 높이 변화 0.3)."""
    out = []
    for i in range(n):
        y = 130 - 30 * np.cos(2 * np.pi * cycles * i / n)   # 위(서 있음)에서 시작
        k = np.zeros((26, 2))
        k[5], k[6] = (180, y), (220, y)
        k[11], k[12] = (180, 300), (220, 300)
        k[13], k[14] = (180, 400), (220, 400)
        k[15], k[16] = (180, 500), (220, 500)
        k[0], k[1], k[2] = (200, y - 40), (195, y - 45), (205, y - 45)
        out.append({"t": i * 40, "k": k.tolist(), "s": [1.0] * 26, "box": [0, 0, 400, 600]})
    return out


def _put_dl(raw: Path, pose: Path, folder: str, name: str, frames, bad_hash=False):
    (raw / folder).mkdir(parents=True, exist_ok=True)
    (raw / folder / name).write_bytes(b"")
    if bad_hash:
        return
    pose.mkdir(parents=True, exist_ok=True)
    stem = Path(name).stem
    (pose / f"{folder}__{stem}.json").write_text(json.dumps(_doc(frames)), encoding="utf8")


def _put_mh(raw: Path, pose: Path, folder: str, name: str, frames):
    (raw / folder).mkdir(parents=True, exist_ok=True)
    (raw / folder / name).write_bytes(b"")
    pose.mkdir(parents=True, exist_ok=True)
    (pose / f"{folder}__{Path(name).stem}.json").write_text(json.dumps(_doc(frames, 25.0)), encoding="utf8")


def test_deadlift_labels_map(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R01.mp4", _deadlift_frames())
    _put_dl(raw, pose, "Lutut Lebih Jari Kaki", "LLK_S01_R01.mp4", _deadlift_frames())
    _put_dl(raw, pose, "Punggung Bungkuk", "PB_S01_R01.mp4", _deadlift_frames())
    reps, excl = dl.load_mydeadlift(pose, raw)
    assert excl == []
    by = {r.meta["folder"]: r for r in reps}
    assert by["Gerakan Benar"].labels == make_labels("deadlift")
    assert by["Lutut Lebih Jari Kaki"].labels == make_labels("deadlift", "kneeForward")
    assert by["Punggung Bungkuk"].labels == make_labels("deadlift", "roundBack")
    assert by["Gerakan Benar"].labels["anyError"] == 0 and by["Punggung Bungkuk"].labels["anyError"] == 1


def test_deadlift_subject_parsed(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R01.mp4", _deadlift_frames())
    _put_dl(raw, pose, "Punggung Bungkuk", "PB_S04_R12.mp4", _deadlift_frames())
    reps, _ = dl.load_mydeadlift(pose, raw)
    assert sorted({r.subject for r in reps}) == ["dl_S01", "dl_S04"]
    r = next(r for r in reps if r.subject == "dl_S04")
    assert (r.source, r.exercise) == ("mydeadlift", "deadlift")
    assert r.seq.shape[1:] == (17, 3) and r.meta["file"] == "PB_S04_R12.mp4"
    assert r.meta["start"] < r.meta["end"] and not r.meta.get("no_person", False)


def test_deadlift_ignores_bad_hash_and_missing_pose(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R01.mp4", _deadlift_frames())
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R03.mp4.bad_hash", None, bad_hash=True)
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R05.mp4", None, bad_hash=True)   # 포즈 없음
    reps, excl = dl.load_mydeadlift(pose, raw)
    assert len(reps) == 1
    assert [e["file"] for e in excl] == ["GB_S01_R05.mp4"] and "포즈 JSON 없음" in excl[0]["reason"]


def test_deadlift_whole_clip_is_one_rep(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    fr = _deadlift_frames(120)
    for f in fr[:5] + fr[-3:]:          # 앞 5·뒤 3프레임은 관절 미검출
        f["s"] = [0.0] * 26
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R01.mp4", fr)
    reps, excl = dl.load_mydeadlift(pose, raw)
    assert excl == [] and len(reps) == 1
    r = reps[0]
    assert (r.meta["start"], r.meta["end"]) == (5, 116) and len(r.seq) == 112
    assert r.meta["segmented"] is False and r.meta["n_hyst_reps"] == 1 and r.meta["rep"] == 1
    s = dl.summarize(reps, excl)
    assert s["n_hyst_reps_hist"] == {"1": 1}


def test_deadlift_no_valid_joints_excluded(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    fr = _deadlift_frames(60)
    for f in fr:
        f["s"] = [0.0] * 26
    _put_dl(raw, pose, "Gerakan Benar", "GB_S01_R01.mp4", fr)
    reps, excl = dl.load_mydeadlift(pose, raw)
    assert reps == [] and len(excl) == 1 and "신호를 못 구함" in excl[0]["reason"]


def test_mohamad_no_person_flag(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put_mh(raw, pose, "Correct sequence", "Copy of push up 1.mp4", _pushup_frames(1))
    _put_mh(raw, pose, "Wrong sequence", "Copy of push up 9.mp4", _pushup_frames(1))
    reps, excl = mh.load_mohamad(pose, raw)
    assert excl == [] and len(reps) == 2
    for r in reps:
        assert r.meta["no_person"] is True
        assert (r.source, r.exercise) == ("mohamad", "pushup")
    ok = next(r for r in reps if r.meta["quality"] == "correct")
    bad = next(r for r in reps if r.meta["quality"] == "wrong")
    assert ok.subject == "vid:Copy of push up 1.mp4" and bad.subject == "vid:Copy of push up 9.mp4"
    assert ok.labels == binary_labels("pushup", 0) and bad.labels == binary_labels("pushup", 1)


def test_mohamad_multiple_reps_per_video(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put_mh(raw, pose, "Correct sequence", "Copy of push up 2.mp4", _pushup_frames(3))
    reps, _ = mh.load_mohamad(pose, raw)
    assert len(reps) == 3 and [r.meta["rep"] for r in reps] == [1, 2, 3]
    assert len({r.subject for r in reps}) == 1


def test_mohamad_summary(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put_mh(raw, pose, "Correct sequence", "Copy of push up 1.mp4", _pushup_frames(1))
    _put_mh(raw, pose, "Wrong sequence", "Copy of push up 9.mp4", _pushup_frames(2))
    reps, excl = mh.load_mohamad(pose, raw)
    s = mh.summarize(reps, excl)
    assert s["n_reps"] == {"correct": 1, "wrong": 2} and s["n_videos"] == {"correct": 1, "wrong": 1}
    assert s["n_excluded"]["total"] == 0 and s["n_subjects"] == 2
