"""Mendeley 7종 로더(load_mendeley_all) 테스트. 포즈 JSON은 사인 모양 가짜 신호로 만든다."""
import json
from pathlib import Path

import numpy as np
import pytest

from wom_ml.exercises import EXERCISES
from wom_ml.sources import mendeley as mv

DATA = Path(__file__).resolve().parents[1] / "data"


def _frames(n_cycles, n=300, kind="curl", amp=1.0):
    """Halpe26 프레임 n개. curl: 오른·왼팔 팔꿈치 각도가 사인으로 흔들린다(범위 amp 배)."""
    out = []
    for i in range(n):
        ph = 2 * np.pi * n_cycles * i / n
        a = np.radians(110 + 70 * amp * np.cos(ph))     # 팔꿈치 안쪽 각(40~180도), 펴진 채로 시작
        k = np.zeros((26, 2))
        k[5], k[6] = (100, 100), (160, 100)             # 왼·오 어깨
        k[7], k[8] = (100, 200), (160, 200)             # 팔꿈치
        k[9] = (100 + 100 * np.sin(a), 200 - 100 * np.cos(a))
        k[10] = (160 + 100 * np.sin(a), 200 - 100 * np.cos(a))
        k[11], k[12] = (105, 300), (155, 300)           # 엉덩이
        k[13], k[14] = (105, 400), (155, 400)
        k[15], k[16] = (105, 500), (155, 500)
        k[0], k[1], k[2] = (130, 60), (125, 55), (135, 55)
        out.append({"t": i * 66, "k": k.tolist(), "s": [1.0] * 26, "box": [0, 0, 300, 600]})
    return out


def _put(raw, pose, ex, quality, view, subject, n_cycles, amp=1.0, flat_name=False):
    stem = f"subject_{subject:03d}_{ex}_{quality}_{view}"
    d = raw / ex / quality / view
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{stem}.json".replace(".json", ".mp4")).write_bytes(b"")
    name = stem if flat_name else "__".join([ex, quality, view, stem])
    doc = {"file": stem, "fps": 15.0, "stride": 1, "w": 300, "h": 600, "n_src_frames": 300,
           "frames": _frames(n_cycles, amp=amp)}
    pose.mkdir(parents=True, exist_ok=True)
    (pose / f"{name}.json").write_text(json.dumps(doc), encoding="utf8")


def test_folder_map_covers_all_seven():
    assert mv.FOLDER_MAP == {"abs": "abs", "back": "row", "bicep_curl": "curl", "push_up": "pushup",
                             "shoulder": "shoulderPress", "squat": "squat", "tricep": "triceps"}
    assert set(mv.FOLDER_MAP.values()) <= set(EXERCISES)


def test_needs_check_flag():
    assert mv.needs_check(2) and mv.needs_check(31)
    assert not mv.needs_check(3) and not mv.needs_check(30)


def test_curl_reps_and_labels(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put(raw, pose, "bicep_curl", "good", "front", 5, 8)
    _put(raw, pose, "bicep_curl", "bad", "side", 5, 8)
    reps, excl, info = mv.load_mendeley_all_report([pose], raw)
    assert excl == []
    assert len(reps) == 16
    r = reps[0]
    assert (r.source, r.exercise, r.subject) == ("mendeley", "curl", "m005")
    assert r.meta["view"] in ("front", "side") and r.meta["file"].endswith(".mp4")
    assert r.meta["start"] < r.meta["end"]
    assert r.seq.shape[1:] == (17, 3)
    by = {(x.meta["view"]): x.labels for x in reps}
    assert by["front"] == {"drag": -1, "half": -1, "heave": -1, "swing": -1, "anyError": 0}
    assert by["side"]["anyError"] == 1 and by["side"]["drag"] == -1
    assert all(not v["needs_check"] for v in info["videos"].values())


def test_no_pose_and_flat_are_excluded(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put(raw, pose, "bicep_curl", "good", "front", 1, 8)
    _put(raw, pose, "bicep_curl", "good", "side", 2, 8, amp=0.01)   # 움직임 거의 없음
    (raw / "bicep_curl/good/diagonal").mkdir(parents=True)
    (raw / "bicep_curl/good/diagonal/subject_003_bicep_curl_good_diagonal.mp4").write_bytes(b"")
    reps, excl, _ = mv.load_mendeley_all_report([pose], raw)
    assert {r.meta["file"] for r in reps} == {"subject_001_bicep_curl_good_front.mp4"}
    assert {e["exercise"] for e in excl} == {"curl"}
    assert {e["file"] for e in excl} == {"subject_002_bicep_curl_good_side.mp4",
                                         "subject_003_bicep_curl_good_diagonal.mp4"}


def test_few_reps_flagged(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put(raw, pose, "bicep_curl", "good", "front", 1, 2)
    reps, excl, info = mv.load_mendeley_all_report([pose], raw)
    assert len(reps) == 2
    assert info["videos"]["subject_001_bicep_curl_good_front.mp4"]["needs_check"] is True
    assert reps[0].meta["needs_check"] is True


def test_pose_dirs_priority_and_flat_name(tmp_path):
    raw, p1, p2 = tmp_path / "raw", tmp_path / "p1", tmp_path / "p2"
    _put(raw, p1, "bicep_curl", "good", "front", 1, 6)                     # 새 이름
    _put(raw, p2, "bicep_curl", "good", "front", 1, 9, flat_name=True)     # 옛 이름(무시돼야 함)
    _put(raw, p2, "bicep_curl", "good", "side", 1, 7, flat_name=True)      # p1에 없어 p2에서
    reps, excl, _ = mv.load_mendeley_all_report([p1, p2], raw)
    n = {v: sum(1 for r in reps if r.meta["view"] == v) for v in ("front", "side")}
    assert n == {"front": 6, "side": 7} and excl == []


def test_load_mendeley_all_returns_pair(tmp_path):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    _put(raw, pose, "bicep_curl", "good", "front", 1, 6)
    out = mv.load_mendeley_all([pose], raw)
    assert len(out) == 2 and len(out[0]) == 6 and out[1] == []


def test_signal_params_cover_every_exercise():
    for ex in mv.FOLDER_MAP.values():
        assert EXERCISES[ex].signal in mv.MIN_RANGE_BY_SIGNAL


def test_squat_matches_v2_loader(tmp_path):
    legacy = DATA / "interim" / "mendeley_pose"
    files = sorted(legacy.glob("subject_00[1-3]_squat_*_front.json")) if legacy.exists() else []
    if not files:
        pytest.skip("기존 스쿼트 포즈 JSON 없음")
    raw = tmp_path / "raw"
    for f in files:
        _, q, v = f.stem.split("_")[2:5]
        d = raw / "squat" / q / v
        d.mkdir(parents=True, exist_ok=True)
        (d / (f.stem + ".mp4")).write_bytes(b"")
    new = tmp_path / "new"
    new.mkdir()   # 새 폴더에는 스쿼트가 없고 기존 폴더에서 찾아야 한다
    old = mv.load_mendeley(legacy, raw)
    got, excl = mv.load_mendeley_all([new, legacy], raw)
    assert len(old) > 0 and excl == []
    assert [(r.meta["file"], r.meta["rep"], r.meta["start"], r.meta["end"]) for r in got] == \
           [(r.meta["file"], r.meta["rep"], r.meta["start"], r.meta["end"]) for r in old]
    assert all(r.exercise == "squat" and r.subject == o.subject for r, o in zip(got, old))


def _squat_doc(n_cycles=8, n=300):
    frames = []
    for i in range(n):
        y = 300 + 100 * (1 - np.cos(2 * np.pi * n_cycles * i / n)) / 2   # 골반이 위아래로(아래가 +)
        k = np.zeros((26, 2))
        k[11], k[12] = (105, y), (155, y)
        k[13], k[14] = (105, 400), (155, 400)
        k[15], k[16] = (105, 500), (155, 500)
        k[5], k[6] = (105, y - 150), (155, y - 150)
        frames.append({"t": i * 66, "k": k.tolist(), "s": [1.0] * 26, "box": None})
    return {"file": "x", "fps": 15.0, "stride": 1, "w": 300, "h": 600, "n_src_frames": n, "frames": frames}


def test_squat_new_name_only_is_not_dropped(tmp_path):
    raw, new, old = tmp_path / "raw", tmp_path / "new", tmp_path / "old"
    for d in (new, old):
        d.mkdir()
    for q, v in (("good", "front"), ("good", "side")):
        (raw / "squat" / q / v).mkdir(parents=True)
        (raw / "squat" / q / v / f"subject_001_squat_{q}_{v}.mp4").write_bytes(b"")
    (new / "squat__good__front__subject_001_squat_good_front.json").write_text(json.dumps(_squat_doc()), encoding="utf8")
    reps, excl, info = mv.load_mendeley_all_report([new, old], raw)
    assert len(reps) == 8 and {r.meta["view"] for r in reps} == {"front"}
    assert all(r.exercise == "squat" and r.subject == "m001" and r.meta["needs_check"] is False for r in reps)
    assert [e["file"] for e in excl] == ["subject_001_squat_good_side.mp4"]    # 둘 다 없는 영상만 제외
    assert excl[0]["reason"].startswith("포즈 JSON 없음") and excl[0]["exercise"] == "squat"
    assert info["videos"]["subject_001_squat_good_front.mp4"]["n_reps"] == 8
    # 옛 이름 JSON이 있으면 그쪽이 우선(새 이름은 다른 값으로 만들어 구분)
    (old / "subject_001_squat_good_front.json").write_text(json.dumps(_squat_doc(n_cycles=5)), encoding="utf8")
    reps2, _, _ = mv.load_mendeley_all_report([new, old], raw)
    assert len(reps2) == 5
