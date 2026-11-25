"""2차 파인튜닝 새 소스(mendeley, rehab24_6, own2) 로더 시험. 합성 데이터로 하고, own2만 개인 파일이 있을 때 돈다."""
import io
import json
import zipfile

import numpy as np
import pytest

from wom_ml import paths
from wom_ml import skeleton as sk
from wom_ml.sources import mendeley as mend
from wom_ml.sources import own2
from wom_ml.sources import rehab24_6 as reh

I = {n: i for i, n in enumerate(sk.H36M)}


# ---------------------------------------------------------------- mendeley
def _halpe_frames(angles, fps=15.0):
    """무릎 각도(도) 목록 → 포즈 JSON의 frames. 양쪽 다리 같은 각도, 엉덩이 y=100, 무릎 y=200."""
    frames = []
    for i, a in enumerate(angles):
        phi = np.radians(180.0 - a)
        k = np.full((26, 2), 50.0)
        for h, kn, an, x in ((11, 13, 15, 90.0), (12, 14, 16, 110.0)):
            k[h] = (x, 100.0)
            k[kn] = (x, 200.0)
            k[an] = (x + 100 * np.sin(phi), 200.0 + 100 * np.cos(phi))
        frames.append({"t": i * 1000.0 / fps, "k": k.tolist(), "s": [0.9] * 26})
    return frames


def _three_squats():
    a = []
    for _ in range(3):
        a += [170] * 10 + list(np.linspace(170, 90, 8)) + list(np.linspace(90, 170, 8))
    return a + [170] * 10


def _mend_dirs(tmp_path, names_angles):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    pose.mkdir()
    for name, angles in names_angles.items():
        _, _, _, qual, view = name[:-4].split("_")
        d = raw / "squat" / qual / view
        d.mkdir(parents=True, exist_ok=True)
        (d / name).write_bytes(b"")
        if angles is not None:
            (pose / (name[:-4] + ".json")).write_text(
                json.dumps({"file": name, "fps": 15.0, "frames": _halpe_frames(angles)}), encoding="utf8")
    return pose, raw


def test_mendeley_세_번_스쿼트는_반복_3개(tmp_path):
    pose, raw = _mend_dirs(tmp_path, {"subject_005_squat_bad_side.mp4": _three_squats()})
    reps, excluded = mend.load_mendeley_with_excluded(pose, raw)
    assert len(reps) == 3 and excluded == []
    r = reps[0]
    assert r.source == "mendeley" and r.exercise == "squat" and r.subject == "m005"
    assert r.seq.shape[1:] == (17, 3)
    assert r.labels == {"anyError": 1}
    assert r.meta["file"] == "subject_005_squat_bad_side.mp4"
    assert r.meta["view"] == "side" and r.meta["quality"] == "bad"
    assert [x.meta["rep"] for x in reps] == [1, 2, 3]
    assert len(mend.load_mendeley(pose, raw)) == 3


def test_mendeley_good은_라벨_0_반복_0회와_포즈_없는_영상은_제외_이유가_남는다(tmp_path):
    pose, raw = _mend_dirs(tmp_path, {
        "subject_001_squat_good_front.mp4": _three_squats(),
        "subject_002_squat_good_front.mp4": [170] * 60,
        "subject_003_squat_good_front.mp4": None,
    })
    reps, excluded = mend.load_mendeley_with_excluded(pose, raw)
    assert len(reps) == 3 and all(r.labels == {"anyError": 0} for r in reps)
    ex = {e["file"]: e["reason"] for e in excluded}
    assert set(ex) == {"subject_002_squat_good_front.mp4", "subject_003_squat_good_front.mp4"}
    assert "반복 0" in ex["subject_002_squat_good_front.mp4"]
    assert "포즈" in ex["subject_003_squat_good_front.mp4"]


def test_mendeley_seq는_halpe26을_h36m으로_바꾼_것(tmp_path):
    pose, raw = _mend_dirs(tmp_path, {"subject_001_squat_good_diagonal.mp4": _three_squats()})
    r = mend.load_mendeley(pose, raw)[0]
    assert r.meta["view"] == "diagonal"
    assert r.seq[0, I["l_knee"], :2].tolist() == [90.0, 200.0]  # halpe 왼쪽 무릎(13)
    assert (r.seq[..., 2] > 0).all()


# ---------------------------------------------------------------- rehab24_6
def _joints(F, base):
    """관절 j의 좌표 = (base + j, 2*(base + j)). 프레임마다 +0.001*f."""
    a = np.zeros((F, 26, 2))
    for j in range(26):
        a[:, j] = (base + j, 2 * (base + j))
    return a + (0.001 * np.arange(F))[:, None, None]


def _rehab_dir(tmp_path, rows, files):
    d = tmp_path / "rehab"
    d.mkdir()
    head = ("video_id;repetition_number;exercise_id;person_id;first_frame;last_frame;cam17_orientation;"
            "mocap_erroneous;exercise_subtype;lights_on;extra_person_in_cam17;extra_person_in_cam18;correctness\n")
    (d / "Segmentation.csv").write_text(head + "\n".join(rows) + "\n", encoding="utf8")
    with zipfile.ZipFile(d / "2d_joints.zip", "w") as z:
        for name, arr in files.items():
            buf = io.BytesIO()
            np.save(buf, arr)
            z.writestr(name, buf.getvalue())
    return d


def _row(vid, rep, ex, person, a, b, ori, err, cor):
    return f"{vid};{rep};{ex};{person};{a};{b};{ori};{err};-;0;0;0;{cor}"


def test_rehab_30fps_두_카메라만_읽고_120fps는_무시(tmp_path):
    files = {
        "Ex6/PM_008-c17-30fps.npy": _joints(200, 0),
        "Ex6/PM_008-c18-30fps.npy": _joints(200, 100),
        "Ex6/PM_008-c17-120fps.npy": _joints(800, 500),
        "Ex6/PM_008-c18-120fps.npy": _joints(800, 600),
    }
    rows = [_row("PM_008", 1, 6, 3, 10, 59, "front", 0, 1), _row("PM_008", 2, 6, 3, 60, 120, "profile", 0, 0)]
    reps = reh.load_rehab(_rehab_dir(tmp_path, rows, files))
    assert len(reps) == 4  # 반복 2 x 카메라 2
    assert {r.meta["cam"] for r in reps} == {"c17", "c18"}
    assert all(r.source == "rehab" and r.exercise == "squat" and r.subject == "r3" for r in reps)
    r = [x for x in reps if x.meta["cam"] == "c17" and x.meta["rep"] == 1][0]
    assert r.seq.shape == (50, 17, 3)  # 10~59 프레임 포함
    assert r.meta["video_id"] == "PM_008" and r.meta["orientation"] == "front"
    assert r.meta["mocap_erroneous"] == 0 and r.labels == {"anyError": 0}
    assert r.seq[..., :2].max() < 200  # 120fps 값(500~)이 섞이지 않았다
    bad = [x for x in reps if x.meta["rep"] == 2]
    assert all(x.labels == {"anyError": 1} for x in bad) and len(bad[0].seq) == 61
    # c18은 직교 카메라: front -> profile, profile -> front
    assert {x.meta["orientation"] for x in reps if x.meta["cam"] == "c18"} == {"profile", "front"}


def test_rehab_관절_매핑_순서와_conf_1(tmp_path):
    files = {"Ex6/PM_008-c17-30fps.npy": _joints(30, 0), "Ex6/PM_008-c18-30fps.npy": _joints(30, 0)}
    r = reh.load_rehab(_rehab_dir(tmp_path, [_row("PM_008", 1, 6, 1, 0, 9, "front", 0, 1)], files))[0]
    want = {"pelvis": 0, "spine": 2, "neck": 3, "nose": 4, "head": 4,
            "l_hip": 16, "l_knee": 17, "l_ankle": 18, "r_hip": 21, "r_knee": 22, "r_ankle": 23,
            "l_shoulder": 7, "l_elbow": 8, "l_wrist": 9, "r_shoulder": 12, "r_elbow": 13, "r_wrist": 14}
    for name, j in want.items():
        assert r.seq[0, I[name], 0] == pytest.approx(j, abs=0.01), name
        assert r.seq[0, I[name], 1] == pytest.approx(2 * j, abs=0.02), name
    assert (r.seq[..., 2] == 1).all()


def test_rehab_모캡_오류_반복은_빼고_런지는_lunge_다른_운동은_무시(tmp_path):
    files = {
        "Ex6/PM_008-c17-30fps.npy": _joints(100, 0), "Ex6/PM_008-c18-30fps.npy": _joints(100, 0),
        "Ex5/PM_021-c17-30fps.npy": _joints(100, 0), "Ex5/PM_021-c18-30fps.npy": _joints(100, 0),
    }
    rows = [_row("PM_008", 1, 6, 1, 0, 40, "front", 1, 1),     # 모캡 오류 -> 제외
            _row("PM_021", 1, 5, 2, 0, 40, "front", 0, 1),
            _row("PM_008", 2, 1, 1, 0, 40, "front", 0, 1)]     # 다른 운동 -> 무시
    reps = reh.load_rehab(_rehab_dir(tmp_path, rows, files))
    assert len(reps) == 2 and all(r.exercise == "lunge" for r in reps)


# ---------------------------------------------------------------- own2
def test_own2_정상_하프_경계_제외와_마지막_반복_제외():
    d = paths.PRIVATE_DEPTH3D
    if not d.exists():
        pytest.skip("개인 depth3d 파일 없음")
    reps = own2.load_own2(d)
    files = {r.meta["file"] for r in reps}
    assert files == {"wom-squat-lite-20261125-161243.json", "wom-squat-lite-20261125-161325.json"}
    assert all(r.source == "own2" and r.exercise == "squat" for r in reps)
    for f in files:
        mine = [r for r in reps if r.meta["file"] == f]
        assert [r.meta["index"] for r in mine] == list(range(1, 11))  # 11번째 제외
    half = [r for r in reps if r.meta["file"].endswith("161325.json")]
    norm = [r for r in reps if r.meta["file"].endswith("161243.json")]
    assert all(r.labels["shallow"] == 1 for r in half)
    assert all(sum(r.labels.values()) == 0 for r in norm)
    assert half[0].seq.shape[1:] == (17, 3)
