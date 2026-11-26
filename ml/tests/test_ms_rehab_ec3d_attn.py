"""Task 8: REHAB24-6 Ex1~4, EC3D 플랭크 조각, AttentiveSkel 로더 테스트(합성 데이터)."""
import io
import pickle
import zipfile

import numpy as np
import pandas as pd

from wom_ml.sources import binary_labels
from wom_ml.sources import attentiveskel as attn
from wom_ml.sources import ec3d as ec3d_src
from wom_ml.sources import rehab24_6 as reh


# ---------------------------------------------------------------- REHAB24-6
def _joints(F):
    a = np.zeros((F, 26, 2))
    for j in range(26):
        a[:, j] = (j, 2 * j)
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


def _row(vid, rep, ex, person, a, b, err, cor):
    return f"{vid};{rep};{ex};{person};{a};{b};front;{err};-;0;0;0;{cor}"


def _all_files(exs):
    f = {}
    for ex in exs:
        for cam in ("c17", "c18"):
            f[f"Ex{ex}/PM_{ex:03d}-{cam}-30fps.npy"] = _joints(100)
    return f


def test_rehab_ex1_4_keys(tmp_path):
    rows = [_row(f"PM_{ex:03d}", 1, ex, 1, 0, 40, 0, 1) for ex in range(1, 7)]
    rows.append(_row("PM_003", 2, 3, 1, 0, 40, 1, 1))  # 모캡 오류 -> 제외
    d = _rehab_dir(tmp_path, rows, _all_files(range(1, 7)))
    reps, skipped = reh.load_rehab_all(d)
    assert skipped == []
    got = {r.exercise for r in reps}
    assert got == {"rehab_armAbduction", "rehab_armVW", "rehab_tablePushup", "rehab_legAbduction",
                   "lunge", "squat"}
    assert len(reps) == 12  # 운동 6 x 카메라 2
    by = {r.meta["video_id"]: r.exercise for r in reps}
    assert by["PM_001"] == "rehab_armAbduction" and by["PM_002"] == "rehab_armVW"
    assert by["PM_003"] == "rehab_tablePushup" and by["PM_004"] == "rehab_legAbduction"
    r = reps[0]
    assert r.labels == binary_labels(r.exercise, 0) and r.seq.shape == (41, 17, 3)


def test_rehab_v2_unchanged(tmp_path):
    rows = [_row(f"PM_{ex:03d}", 1, ex, 1, 0, 40, 0, 1) for ex in range(1, 7)]
    d = _rehab_dir(tmp_path, rows, _all_files(range(1, 7)))
    old = reh.load_rehab(d)
    assert len(old) == 4 and {r.exercise for r in old} == {"squat", "lunge"}
    allr, _ = reh.load_rehab_all(d)
    new = [r for r in allr if r.exercise in ("squat", "lunge")]
    assert len(new) == len(old)
    key = lambda r: (r.meta["video_id"], r.meta["cam"], r.meta["rep"])
    for a, b in zip(sorted(old, key=key), sorted(new, key=key)):
        assert a.exercise == b.exercise and a.subject == b.subject and a.labels == b.labels
        assert a.meta == b.meta and np.array_equal(a.seq, b.seq)


# ---------------------------------------------------------------- EC3D 플랭크
def _write_ec3d(path, rows):
    poses, labels, g = [], [], 0
    for ex, name, cl, r, n in rows:
        for _ in range(n):
            p = np.zeros((3, 25))
            p[2, 0] = 0.5
            p[0, 12], p[0, 9] = 0.1, -0.1
            poses.append(p)
            labels.append([ex, name, str(cl), str(r), str(g)])
            g += 1
    with open(path, "wb") as f:
        pickle.dump({"poses": np.array(poses), "labels": np.array(labels)}, f)


def _plank_root(tmp_path):
    _write_ec3d(tmp_path / "data_3D.pickle", [
        ("Plank", "Sena", 7, 1, 100),     # 100프레임: 창 (0,60),(30,90) 2개
        ("Plank", "Hugues", 1, 1, 45),    # 2초 미만: 통째 1개
        ("SQUAT", "Hugues", 1, 1, 80)])
    return tmp_path


def test_plank_windows_inherit_label(tmp_path):
    root = _plank_root(tmp_path)
    reps = ec3d_src.load_ec3d(root, verify=False, plank_windows=True)
    pl = [r for r in reps if r.exercise == "plank"]
    arch = [r for r in pl if r.meta["name"] == "Sena"]
    assert [r.meta["win"] for r in arch] == [(0, 60), (30, 90)]
    assert all(len(r.seq) == 60 and r.labels["archedBack"] == 1 and r.labels["anyError"] == 1 for r in arch)
    assert len({r.meta["seq_id"] for r in arch}) == 1
    ok = [r for r in pl if r.meta["name"] == "Hugues"]
    assert len(ok) == 1 and len(ok[0].seq) == 45 and ok[0].meta["win"] == (0, 45)
    assert ok[0].labels["anyError"] == 0 and ok[0].labels["archedBack"] == 0
    assert ok[0].meta["seq_id"] != arch[0].meta["seq_id"]
    sq = [r for r in reps if r.exercise == "squat"]
    assert len(sq) == 1 and len(sq[0].seq) == 80 and "win" not in sq[0].meta


def test_plank_windows_default_false_same_as_v2(tmp_path):
    root = _plank_root(tmp_path)
    a = ec3d_src.load_ec3d(root, verify=False)
    b = ec3d_src.load_ec3d(root, verify=False, plank_windows=False)
    assert len(a) == 3 and len(a) == len(b)
    for x, y in zip(a, b):
        assert x.meta == y.meta and np.array_equal(x.seq, y.seq) and x.labels == y.labels
        assert "win" not in x.meta and "seq_id" not in x.meta


# ---------------------------------------------------------------- AttentiveSkel
def _attn_root(tmp_path, rows):
    """rows: [(클립, Jenis_Latihan, 출처, Persentase_Salah_Pct)]"""
    root = tmp_path / "attn"
    tdir = root / "Dataset_AttentiveSkel3D" / "Dataset_AttentiveSkel3D" / "tensors"
    tdir.mkdir(parents=True)
    recs = []
    for name, ex, kind, pct in rows:
        x = np.random.default_rng(0).normal(size=(64, 33, 3)).astype(np.float32)
        x[:, 0, 1] = -1.2  # 코가 위
        np.save(tdir / f"{name}.npy", x)
        recs.append({"Nama_Dataset": name, "Nama_Video_Mentah": f"{name}.mp4", "Jenis_Latihan": ex,
                     "Kategori_Sumber": kind, "Total_Frame": 64, "Jumlah_Frame_Benar": 0,
                     "Jumlah_Frame_Salah": 0, "Persentase_Salah_Pct": pct})
    pd.DataFrame(recs).to_csv(root / "Pemetaan_Detail_Label_Per_Frame_V2.csv", index=False,
                              encoding="utf-8-sig")
    return root


def test_attn_pct_rule(tmp_path):
    root = _attn_root(tmp_path, [("Squat_001", "Squat", "Primer", 5.0),
                                 ("Deadlift_001", "Deadlift", "Sekunder", 70.0),
                                 ("BenchPress_001", "Benchpress", "Primer", 30.0),
                                 ("Squat_002", "Squat", "Primer", 10.0),    # 경계: 10 이상은 -1
                                 ("Squat_003", "Squat", "Primer", 50.0)])   # 경계: 50 이상은 1
    reps, excl = attn.load_attentiveskel(root)
    assert excl == []
    by = {r.meta["clip"]: r for r in reps}
    assert by["Squat_001"].labels["anyError"] == 0 and by["Squat_001"].exercise == "squat"
    assert by["Deadlift_001"].labels["anyError"] == 1 and by["Deadlift_001"].exercise == "deadlift"
    assert by["BenchPress_001"].labels == {"anyError": -1} and by["BenchPress_001"].exercise == "bench"
    assert by["Squat_002"].labels["anyError"] == -1 and by["Squat_003"].labels["anyError"] == 1
    # 종류 칸은 모두 -1(모름)
    assert all(v == -1 for k, v in by["Squat_001"].labels.items() if k != "anyError")
    assert by["Squat_001"].seq.shape == (64, 17, 3) and by["Squat_001"].seq.dtype == np.float64
    assert (by["Squat_001"].seq[..., 2] == 1).all()


def test_attn_train_only_flag(tmp_path):
    root = _attn_root(tmp_path, [("Squat_001", "Squat", "Primer", 5.0),
                                 ("Deadlift_001", "Deadlift", "Sekunder", 70.0)])
    reps, _ = attn.load_attentiveskel(root)
    assert len(reps) == 2
    for r in reps:
        assert r.source == "attentiveskel" and r.meta["train_only"] is True and r.meta["no_person"] is True
        assert r.subject == f"attn:{r.meta['clip']}"
    assert {r.meta["source_kind"] for r in reps} == {"Primer", "Sekunder"}


def test_attn_missing_tensor_is_reported(tmp_path):
    root = _attn_root(tmp_path, [("Squat_001", "Squat", "Primer", 5.0), ("Squat_002", "Squat", "Primer", 5.0)])
    (root / "Dataset_AttentiveSkel3D/Dataset_AttentiveSkel3D/tensors/Squat_002.npy").unlink()
    reps, excl = attn.load_attentiveskel(root)
    assert len(reps) == 1 and [e["clip"] for e in excl] == ["Squat_002"]
