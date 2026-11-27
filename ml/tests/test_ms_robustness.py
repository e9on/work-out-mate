"""Task 20: 흔들림 평가·실패율·처리 시간·참고 평가·운동 대응표 테스트."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from wom_ml import aux_data as ad  # noqa: E402
from wom_ml import robustness as rb  # noqa: E402


def _joints(n=3, t=64, seed=0):
    return np.random.default_rng(seed).uniform(-1, 1, (n, t, 17, 3)).astype(np.float32)


def _video(n=2, seed=0):
    return np.random.default_rng(seed).integers(0, 255, (n, 16, 3, 32, 32), dtype=np.uint8)


def test_flip_perturb_involution():
    x = _joints()
    rng = np.random.default_rng(0)
    assert np.array_equal(rb.perturb(rb.perturb(x, "flip", rng), "flip", rng), x)
    v = _video()
    assert np.array_equal(rb.perturb(rb.perturb(v, "flip", rng), "flip", rng), v)
    assert not np.array_equal(rb.perturb(x, "flip", rng), x)


def test_skip1_keeps_length():
    rng = np.random.default_rng(0)
    for x in (_joints(), _video()):
        y = rb.perturb(x, "skip1", rng)
        assert y.shape == x.shape
        assert not np.array_equal(y, x)
    one = rb.perturb(_joints()[0], "skip1", rng)  # 샘플 하나(T,17,3)
    assert one.shape == (64, 17, 3)


def test_crop_and_bright_rules():
    rng = np.random.default_rng(0)
    x = _joints()
    y = rb.perturb(x, "crop5", rng)
    assert y.shape == x.shape and np.abs(y[..., :2]).max() <= 1.0 + 1e-6
    assert ((y[..., 2] == 0) | (y[..., 2] == x[..., 2])).all()   # 잘린 관절은 conf 0
    with pytest.raises(ValueError):
        rb.perturb(x, "bright20", rng)   # 밝기는 영상만
    v = _video()
    b = rb.perturb(v, "bright20", rng)
    assert b.dtype == np.uint8 and b.shape == v.shape and not np.array_equal(b, v)
    c = rb.perturb(v, "crop5", rng)
    assert c.shape == v.shape and c.dtype == np.uint8


class _Fake:
    """입력 평균이 0보다 크면 오류로 판정. exercises에 든 운동만."""
    exercises = ["squat"]

    def predict_any(self, ex, X):
        return np.asarray(X)[..., 0].reshape(len(X), -1).mean(1) > 0


def test_flip_rate_counts_decision_changes():
    x = np.zeros((10, 64, 17, 3), np.float32)
    x[:, :, :, 0] = 0.5     # 평균 x>0 → 오류. 좌우 반전하면 x<0 → 정상
    r = rb.flip_rate(_Fake(), {"squat": x, "lunge": x}, ["flip", "skip1"], n=2000, seed=0)
    assert r["flip"] == 1.0 and r["skip1"] == 0.0   # lunge는 모델에 머리 없음 → 빠짐
    d = rb.flip_rate_detail(_Fake(), {"squat": x}, ["flip"], n=4, seed=0)
    assert d["flip"]["squat"] == {"changed": 4, "n": 4}


def test_failure_rate():
    summ = {"a.json": {"status": "ok", "n_processed": 100, "n_no_person": 10},
            "b.json": {"status": "failed", "error": "x"},
            "c.json": {"status": "ok", "n_processed": 100, "n_no_person": 0},
            "d.json": {"status": "ok", "n_processed": 50, "n_no_person": 50}}
    exc = [{"file": "c.json", "reason": "반복 0회"}, {"file": "d.json", "reason": "신호를 못 구함"}]
    r = rb.failure_rate(summ, exc)
    assert r["n_videos"] == 4 and r["n_extract_failed"] == 1
    assert r["n_segment_excluded"] == 2 and r["n_usable"] == 1
    assert r["extract_fail_rate"] == pytest.approx(0.25)
    assert r["no_person_frame_rate"] == pytest.approx(60 / 250)
    assert r["overall_fail_rate"] == pytest.approx(0.75)
    assert set(r["reasons"]) == {"추출 실패", "반복 0회", "신호를 못 구함"}


def test_latency_keys():
    import torch
    from torch import nn

    class M(nn.Module):
        def __init__(self):
            super().__init__()
            self.l = nn.Linear(8, 2)

        def forward(self, x):
            return self.l(x)

    r = rb.onnx_latency(M(), torch.zeros(1, 8), threads=1, n=5, bench=lambda path, inputs, threads, n: [1.0, 2.0, 3.0, 4.0, 5.0])
    assert set(r) >= {"ms_p50", "ms_p90", "size_mb"}
    assert r["ms_p50"] == 3.0 and r["ms_p90"] == pytest.approx(4.6) and r["size_mb"] > 0
    assert r["backend"] == "onnxruntime"


def test_latency_falls_back_to_torch_when_export_fails():
    import torch
    from torch import nn

    class Bad(nn.Module):
        def forward(self, x):
            raise RuntimeError("내보내기 불가")

    r = rb.onnx_latency(Bad(), torch.zeros(1, 4), n=2, bench=lambda *a: [1.0])
    assert r["backend"] == "export_failed" and r["ms_p50"] is None and "내보내기" in r["error"]


def test_mapping_table_drops_unmapped():
    m = ad.exercise_map()
    assert m["hasyim"]["squat"] == "squat" and m["hasyim"]["push-up"] == "pushup"
    assert m["hasyim"]["lateral raise"] is None and m["hasyim"]["bench press"] is None
    assert m["mmfit"]["squats"] == "squat" and m["mmfit"]["jumping_jacks"] is None
    assert len(m["hasyim"]) == 22
    assert set(v for v in m["hasyim"].values() if v) <= set(__import__("wom_ml.exercises", fromlist=["x"]).EXERCISES)


def test_mmfit_sets_parse_and_pick(tmp_path):
    import zipfile
    zp = tmp_path / "mm.zip"
    with zipfile.ZipFile(zp, "w") as z:
        z.writestr("mm-fit/w00/w00_labels.csv",
                   "100,200,10,squats\n300,400,10,squats\n500,600,10,jumping_jacks\n700,800,5,lunges\n")
    sets = ad.mmfit_sets(zp)
    assert [s["label"] for s in sets] == ["squats", "squats", "jumping_jacks", "lunges"]
    assert sets[0]["video"] == "w00_rgb.mp4" and sets[0]["f0"] == 100 and sets[0]["f1"] == 200
    pick = ad.pick_sets(sets, per_exercise=1)
    assert [(s["ours"], s["f0"]) for s in pick] == [("squat", 100), ("lunge", 700)]   # 대응 없는 운동은 뺀다


def test_photo_sequence_shape():
    k = np.zeros((26, 2))
    s = np.zeros(26)
    for i, (x, y) in enumerate(np.random.default_rng(0).uniform(10, 100, (26, 2))):
        k[i], s[i] = (x, y), 0.9
    x = ad.photo_sequence(k, s)
    assert x.shape == (64, 17, 3) and np.abs(x[..., :2]).max() <= 1
    assert np.array_equal(x[0], x[63])
    assert ad.photo_sequence(None, None) is None


def test_reference_scores():
    y = np.array([0, 0, 1, 1])
    p = np.array([0.1, 0.4, 0.6, 0.9])
    r = rb.reference_scores(y, p, 0.5)
    assert r["auc"] == 1.0 and r["recall"] == 1.0 and r["normal_false_alarm_rate"] == 0.0 and r["n"] == 4


def test_reps_from_pose_doc_cuts_squat():
    t = np.arange(240)
    # 골반이 위아래로 움직이는 스쿼트 흉내(H36M이 아니라 Halpe26 JSON)
    frames = []
    for i in t:
        d = 60 * (0.5 - 0.5 * np.cos(2 * np.pi * i / 60))
        k = np.zeros((26, 2))
        pts = {5: (90, 100), 6: (110, 100), 11: (95, 200 + d), 12: (105, 200 + d), 13: (95, 260 + d / 2),
               14: (105, 260 + d / 2), 15: (95, 320), 16: (105, 320), 0: (100, 80), 1: (98, 78), 2: (102, 78),
               7: (90, 140), 8: (110, 140), 9: (90, 180), 10: (110, 180)}
        for j, v in pts.items():
            k[j] = v
        s = np.zeros(26)
        s[list(pts)] = 0.9
        frames.append({"t": i * 33.3, "k": k.tolist(), "s": s.tolist(), "box": None})
    doc = {"fps": 30.0, "stride": 1, "frames": frames}
    reps, why = ad.reps_from_doc(doc, "squat")
    assert why is None and len(reps) >= 2
    assert reps[0]["X"].shape == (64, 17, 3)


# ---------------------------------------------------------------- 실행기 aux 연결
def _rs():
    sys.path.insert(0, str(ML / "scripts"))
    import run_selection as rs
    return rs


def test_aux_needs_stage2_pick(tmp_path):
    rs = _rs()
    cfg = rs.load_config()
    cands = rs.cd.load_candidates(cfg)
    with pytest.raises(ValueError, match="stage2_pick"):
        rs.run_aux(cfg, cands, tmp_path, [], True)


def test_aux_output_names_avoid_windows_reserved():
    """aux·aux.json은 Windows 예약 이름이라 폴더·파일로 못 만든다(실제로 만들다 실패함)."""
    src = (ML / "scripts" / "run_selection.py").read_text(encoding="utf8")
    assert 'runs / "aux_eval"' in src and "aux_result.json" in src
    assert 'runs / "aux"' not in src and '"aux.json"' not in src


def test_decision_model_uses_anyerror_threshold():
    from wom_ml.sources import ALL_HEAD_LABELS
    cols = ALL_HEAD_LABELS["squat"]

    def predict(split):
        X, Y, _ = split
        p = np.zeros((len(X), len(cols)))
        p[:, -1] = np.asarray(X)[:, 0, 0, 0]
        return {"squat": p}

    m = rb.DecisionModel(predict, {"squat": {"anyError": 0.5}}, ["squat"], ALL_HEAD_LABELS)
    X = np.zeros((2, 64, 17, 3))
    X[1, :, :, 0] = 0.9
    assert list(m.predict_any("squat", X)) == [False, True]


# ---------------------------------------------------------------- 리뷰 수정
def test_torch_latency_restores_threads():
    import torch
    from torch import nn
    before = torch.get_num_threads()
    torch.set_num_threads(max(2, before))
    before = torch.get_num_threads()
    rb.torch_latency(nn.Linear(4, 2), torch.zeros(1, 4), threads=1, n=2)
    assert torch.get_num_threads() == before
    with pytest.raises(RuntimeError):
        with rb.torch_threads(1):
            assert torch.get_num_threads() == 1
            raise RuntimeError("x")
    assert torch.get_num_threads() == before


def test_ort_timeout_becomes_runtime_error(monkeypatch, tmp_path):
    import subprocess
    monkeypatch.setattr(rb.subprocess, "run", lambda *a, **k: (_ for _ in ()).throw(subprocess.TimeoutExpired("x", 1)))
    monkeypatch.setattr(rb, "find_ort_python", lambda: "python")
    with pytest.raises(RuntimeError, match="시간 초과"):
        rb._default_bench(tmp_path / "m.onnx", {"x0": np.zeros(1)}, 1, 1)


def test_ref_hash_changes_with_files(tmp_path):
    rs = _rs()
    (tmp_path / "a").mkdir()
    (tmp_path / "a" / "ref_pose.json").write_text("{}")
    h1 = rs._ref_hash(tmp_path)
    (tmp_path / "a" / "ref_pose.json").write_text('{"x":1}')
    assert rs._ref_hash(tmp_path) != h1


def test_unlabeled_summary_filtered_to_plan(tmp_path):
    (tmp_path / "_summary.json").write_text(json.dumps({"old.json": {"status": "failed"},
                                                        "a.json": {"status": "ok", "n_processed": 1, "n_no_person": 0}}))
    d = ad.load_unlabeled(tmp_path, [{"name": "a.json", "ours": "squat", "source": "x", "label": "l"}])
    assert set(d["summary"]) == {"a.json"}   # a.json은 파일이 없어 failed로 덮이지 않고 요약 그대로
    d2 = ad.load_unlabeled(tmp_path, [{"name": "b.json", "ours": "squat", "source": "x", "label": "l"}])
    assert d2["summary"] == {"b.json": {"status": "failed", "error": "포즈 JSON 없음"}}


def test_real_latency_without_env():
    """전역 파이썬에 onnxruntime이 있으면 WOM_ORT_PYTHON 없이 실제로 잰다."""
    if rb.find_ort_python() is None:
        pytest.skip("onnxruntime 없음")
    import torch
    from torch import nn
    r = rb.onnx_latency(nn.Linear(8, 2), torch.zeros(1, 8), n=3)
    assert r["backend"] == "onnxruntime" and r["ms_p50"] > 0
