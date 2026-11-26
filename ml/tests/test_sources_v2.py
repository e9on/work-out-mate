"""2차 파인튜닝 새 소스(mendeley, rehab24_6, own2) 로더 시험. 합성 데이터로 하고, own2만 개인 파일이 있을 때 돈다."""
import io
import json
import zipfile

import numpy as np
import pytest

from wom_ml import paths
from wom_ml import skeleton as sk
from wom_ml.sources import mendeley as mend
from wom_ml.sources import binary_labels, own2
from wom_ml.sources import rehab24_6 as reh
import importlib.util
from pathlib import Path

I = {n: i for i, n in enumerate(sk.H36M)}


# ---------------------------------------------------------------- mendeley
def _halpe_frames(angles, fps=15.0, drop=None):
    """무릎 각도(도) 목록 → 포즈 JSON의 frames. 양쪽 다리 같은 각도, 엉덩이 y=100, 무릎 y=200.
    drop(프레임별 골반 내려간 화소)이 없으면 각도에 비례해 내려간다(깊이 굽힐수록 낮아짐). 다리 길이 약 200."""
    frames = []
    for i, a in enumerate(angles):
        phi = np.radians(180.0 - a)
        dy = (170.0 - a) * 0.8 if drop is None else drop[i]
        k = np.full((26, 2), 50.0)
        for h, kn, an, x in ((11, 13, 15, 90.0), (12, 14, 16, 110.0)):
            k[h] = (x, 100.0 + dy)
            k[kn] = (x, 200.0 + dy)
            k[an] = (x + 100 * np.sin(phi), 200.0 + dy + 100 * np.cos(phi))
        frames.append({"t": i * 1000.0 / fps, "k": k.tolist(), "s": [0.9] * 26})
    return frames


def _three_squats():
    a = []
    for _ in range(3):
        a += [170] * 10 + list(np.linspace(170, 90, 8)) + list(np.linspace(90, 170, 8))
    return a + [170] * 10


def _mend_dirs(tmp_path, names_angles, drops=None, fps=15.0):
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    pose.mkdir()
    for name, angles in names_angles.items():
        _, _, _, qual, view = name[:-4].split("_")
        d = raw / "squat" / qual / view
        d.mkdir(parents=True, exist_ok=True)
        (d / name).write_bytes(b"")
        if angles is not None:
            (pose / (name[:-4] + ".json")).write_text(
                json.dumps({"file": name, "fps": fps, "stride": 1,
                            "frames": _halpe_frames(angles, fps, (drops or {}).get(name))}), encoding="utf8")
    return pose, raw


def test_mendeley_세_번_스쿼트는_반복_3개(tmp_path):
    pose, raw = _mend_dirs(tmp_path, {"subject_005_squat_bad_side.mp4": _three_squats()})
    reps, excluded = mend.load_mendeley_with_excluded(pose, raw)
    assert len(reps) == 3 and excluded == []
    r = reps[0]
    assert r.source == "mendeley" and r.exercise == "squat" and r.subject == "m005"
    assert r.seq.shape[1:] == (17, 3)
    assert r.labels == binary_labels("squat", 1)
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
    assert len(reps) == 3 and all(r.labels == binary_labels("squat", 0) for r in reps)
    ex = {e["file"]: e["reason"] for e in excluded}
    assert set(ex) == {"subject_002_squat_good_front.mp4", "subject_003_squat_good_front.mp4"}
    assert "움직임 없음" in ex["subject_002_squat_good_front.mp4"]
    assert "포즈" in ex["subject_003_squat_good_front.mp4"]


def test_mendeley_seq는_halpe26을_h36m으로_바꾼_것(tmp_path):
    pose, raw = _mend_dirs(tmp_path, {"subject_001_squat_good_diagonal.mp4": _three_squats()})
    r = mend.load_mendeley(pose, raw)[0]
    assert r.meta["view"] == "diagonal"
    assert r.seq[0, I["l_knee"], 0] == 90.0  # halpe 왼쪽 무릎(13)
    assert (r.seq[..., 2] > 0).all()


def test_mendeley_얕은_반복도_골반_방식이면_잡힌다(tmp_path):
    """무릎 각도는 170°에서 안 변해도(130° 미만으로 안 내려가도) 골반이 내려갔다 올라오면 반복이다."""
    n = 3 * 26 + 10
    drop = []
    for _ in range(3):
        drop += [0.0] * 10 + list(np.linspace(0, 60, 8)) + list(np.linspace(60, 0, 8))
    drop += [0.0] * 10
    name = "subject_009_squat_bad_front.mp4"
    pose, raw = _mend_dirs(tmp_path, {name: [170.0] * n}, drops={name: drop})
    reps, excluded, info = mend.load_mendeley_report(pose, raw)
    assert len(reps) == 3 and excluded == []
    assert info["table"] == {"front/bad": 3}
    assert info["videos"][name]["needs_check"] is True  # 3회 < 10회


def test_mendeley_4초_넘는_반복은_제외하고_개수를_기록(tmp_path):
    name = "subject_010_squat_good_side.mp4"
    short = [170] * 10 + list(np.linspace(170, 90, 8)) + list(np.linspace(90, 170, 8))
    slow = [170] * 10 + list(np.linspace(170, 90, 50)) + list(np.linspace(90, 170, 50))  # 100프레임 = 6.7초
    pose, raw = _mend_dirs(tmp_path, {name: short + slow + short + [170] * 10})
    reps, _, info = mend.load_mendeley_report(pose, raw)
    assert len(reps) == 2 and info["videos"][name]["n_too_long"] == 1 and info["n_too_long"] == 1
    assert max(len(r.seq) for r in reps) <= 60


def test_mendeley_요약_파일에_표와_확인_필요가_남는다(tmp_path):
    name = "subject_001_squat_good_front.mp4"
    pose, raw = _mend_dirs(tmp_path, {name: _three_squats(), "subject_002_squat_good_front.mp4": [170] * 60})
    (pose / "_summary.json").write_text(json.dumps({name: {"status": "ok"}}), encoding="utf8")
    _, excluded, info = mend.load_mendeley_report(pose, raw)
    mend.write_summary(pose, info, excluded)
    s = json.loads((pose / "_summary.json").read_text(encoding="utf8"))
    assert s[name]["status"] == "ok" and s[name]["reps"]["needs_check"] is True
    assert s["_reps_table"] == {"front/good": 3}
    assert name in s["_reps_info"]["needs_check"]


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
    assert r.meta["mocap_erroneous"] == 0 and r.labels == binary_labels(r.exercise, 0)
    assert r.seq[..., :2].max() < 200  # 120fps 값(500~)이 섞이지 않았다
    bad = [x for x in reps if x.meta["rep"] == 2]
    assert all(x.labels == binary_labels(x.exercise, 1) for x in bad) and len(bad[0].seq) == 61
    # c18은 직교 카메라: front -> profile, profile -> front
    assert {x.meta["orientation"] for x in reps if x.meta["cam"] == "c18"} == {"profile", "front"}


def test_rehab_관절_매핑_순서와_conf_1(tmp_path):
    files = {"Ex6/PM_008-c17-30fps.npy": _joints(30, 0), "Ex6/PM_008-c18-30fps.npy": _joints(30, 0)}
    r = reh.load_rehab(_rehab_dir(tmp_path, [_row("PM_008", 1, 6, 1, 0, 9, "front", 0, 1)], files))[0]
    want = {"pelvis": 0, "spine": 2, "neck": 3, "nose": 4, "head": 5,
            "l_hip": 16, "l_knee": 17, "l_ankle": 18, "r_hip": 21, "r_knee": 22, "r_ankle": 23,
            "l_shoulder": 7, "l_elbow": 8, "l_wrist": 9, "r_shoulder": 12, "r_elbow": 13, "r_wrist": 14}
    for name, j in want.items():
        assert r.seq[0, I[name], 0] == pytest.approx(j, abs=0.01), name
        assert r.seq[0, I[name], 1] == pytest.approx(2 * j, abs=0.02), name
    assert (r.seq[..., 2] == 1).all()


def test_rehab_끝_프레임이_길이와_같으면_잘라서_쓰고_넘으면_건너뜀을_돌려준다(tmp_path):
    files = {"Ex6/PM_008-c17-30fps.npy": _joints(100, 0), "Ex6/PM_008-c18-30fps.npy": _joints(100, 0)}
    rows = [_row("PM_008", 1, 6, 1, 60, 100, "front", 0, 1),   # 끝 == 길이: 60~99로 자름
            _row("PM_008", 2, 6, 1, 60, 101, "front", 0, 1)]   # 끝 > 길이: 건너뜀
    reps, skipped = reh.load_rehab_with_skipped(_rehab_dir(tmp_path, rows, files))
    assert len(reps) == 2 and all(len(r.seq) == 40 for r in reps)
    assert {(s["rep"], s["cam"]) for s in skipped} == {(2, "c17"), (2, "c18")}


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


# ---------------------------------------------------------------- 추출 스크립트의 순수 함수
def _load_extract():
    spec = importlib.util.spec_from_file_location(
        "extract_mendeley_pose", Path(__file__).resolve().parents[1] / "scripts" / "extract_mendeley_pose.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_추출_pick_person은_가장_넓은_상자():
    ex = _load_extract()
    assert ex.pick_person(np.zeros((0, 4))) is None and ex.pick_person(None) is None
    b = ex.pick_person(np.array([[0, 0, 10, 10, 0.9], [0, 0, 50, 100, 0.8], [0, 0, 20, 20, 0.99]]))
    assert b.tolist() == [[0, 0, 50, 100]]


def test_추출_box_from_keypoints는_여유를_두고_화면_안으로_자르며_점이_적으면_None():
    ex = _load_extract()
    kp = np.zeros((26, 2))
    kp[:10] = np.array([[100 + 10 * i, 200 + 20 * i] for i in range(10)])
    box = ex.box_from_keypoints(kp, np.full(26, 0.9) * (np.arange(26) < 10), 1000, 1000)
    assert box.tolist() == [[100 - 13.5, 200 - 27.0, 190 + 13.5, 380 + 27.0]]
    assert ex.box_from_keypoints(kp, np.full(26, 0.9) * (np.arange(26) < 5), 1000, 1000) is None
    clip = ex.box_from_keypoints(kp, np.full(26, 0.9) * (np.arange(26) < 10), 195, 300)
    assert clip[0, 2] == 194 and clip[0, 3] == 299


def test_rehab_바닥_프레임은_엉덩이가_가장_낮은_곳이고_NaN을_견딘다():
    import warnings
    seg = np.zeros((5, 26, 2))
    seg[:, 16, 1] = [1, 2, 9, 3, 1]
    seg[:, 21, 1] = [1, 2, np.nan, 3, 1]  # 한쪽만 있으면 그쪽 값
    seg[4, [16, 21], 1] = np.nan          # 전부 NaN인 프레임은 뺀다
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        assert reh._bottom_offset(seg) == 2
        assert reh._bottom_offset(np.full((7, 26, 2), np.nan)) == 3
