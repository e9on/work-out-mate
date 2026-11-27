"""Task 19: 후보 등록·설정·1·2단계 실행기(run_selection) 시험. 가짜 데이터·작은 모델만 쓴다(CPU, 실데이터 없음)."""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pytest
import torch
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import run_selection as rs  # noqa: E402

from wom_ml import candidates as cd  # noqa: E402
from wom_ml import data_ms  # noqa: E402
from wom_ml.sources import ALL_HEAD_LABELS, Rep, binary_labels, make_labels  # noqa: E402


# ---------------------------------------------------------------- 가짜 데이터
def _fake_split(split, n_per_ex=24, seed=0, sources=("zenodo", "mendeley")):
    """squat·pushup 행. 첫 좌표에 anyError 신호를 넣어 배울 수 있게. meta에 split·scorable·source·subject."""
    rng = np.random.default_rng(seed)
    xs, metas, rows = [], [], []
    for ex in ("squat", "pushup"):
        for i in range(n_per_ex):
            y = np.full(len(ALL_HEAD_LABELS[ex]), -1, np.int8)
            y[-1] = i % 2
            x = rng.normal(size=(64, 17, 3)).astype(np.float32)
            x[..., 0] += 2.0 * y[-1]
            xs.append(x)
            rows.append((ex, y))
            src = sources[i % len(sources)]
            metas.append({"source": src, "exercise": ex, "subject": f"{split}{i % 4}", "split": split,
                          "scorable": True, "yaw": None, "flip": False, "aug_id": len(metas),
                          "file": f"{split}_{ex}_{i}.mp4", "rep": 1, "view": "front", "quality": "good"})
    X = np.stack(xs)
    Y = {e: np.full((len(X), len(c)), -1, np.int8) for e, c in ALL_HEAD_LABELS.items()}
    for k, (ex, y) in enumerate(rows):
        Y[ex][k] = y
    return X, Y, metas


def _fake_data():
    return {"train": _fake_split("train", 32, 0), "val": _fake_split("val", 16, 1), "test": _fake_split("test", 16, 2)}


def _cfg(tmp_path):
    return {"runs_dir": str(tmp_path / "runs"), "seeds": [0], "data_seed": 0, "keep_checkpoints": False,
            "balance_sources": False,
            "train": {"max_epochs": 2, "patience": 1, "min_delta": 1e-4, "weight_decay": 1e-4, "pos_weight": "auto",
                      "device": "cpu"},
            "stage2": {"n_joint": 4, "n_video": 2, "loso_exercises": ["squat", "lunge", "pushup", "curl"]}}


def _gru_cdef():
    return cd.CandidateDef(3, "gru", "joint", cd._gru, [{"hidden": 8, "dropout": 0.0, "lr": 1e-2}], "nn",
                           {"batch_size": 16, "eval_batch_size": 64})


# ---------------------------------------------------------------- 브리프 테스트
def test_grid_max_8():
    cfg = rs.load_config()
    assert cfg["profile"] == "screening"            # 빠른 선별(사용자 결정 2026-11-27)이 기본
    assert cfg["seeds"] == [0] and cfg["runs_dir"] == "runs/ms"
    cands = cd.load_candidates(cfg)
    assert set(cands) == set(range(16))
    for c in cands.values():
        if c.kind != "rules":
            assert len(c.grid) == 1 and len(c.conf_ids()) == 1, c.name   # 모든 후보 설정 1개(같은 규칙)
    # 원래(full) 프로필: 후보별 grid 최대 8개, 시드 3개, 결과 폴더 분리
    raw = yaml.safe_load(cd.CONFIG.read_text(encoding="utf8"))
    full = cd.apply_profile({**raw, "profile": "full"})
    assert full["seeds"] == [0, 1, 2] and full["runs_dir"] != cfg["runs_dir"]
    for c in cd.load_candidates(full).values():
        assert len(c.grid) <= cd.MAX_GRID, c.name
        if c.kind != "rules":
            assert c.grid, c.name
    bad = {**cfg, "candidates": {**cfg["candidates"], 3: {"grid": [{"hidden": h} for h in range(9)]}}}
    with pytest.raises(ValueError, match="최대 8"):
        cd.load_candidates(bad)
    with pytest.raises(ValueError, match="최대 8"):
        rs.validate(bad)


def test_screening_epoch_rule_same_for_same_kind():
    cfg = rs.load_config()
    cands = cd.load_candidates(cfg)
    ep = {cid: rs.train_cfg(c, c.grid[0], cfg)[0] for cid, c in cands.items() if c.kind in ("nn", "pretrained")}
    for cid in (3, 4, 5, 6, 7, 8, 12, 9, 11):                # 처음부터 학습·probe: 20/5
        assert (ep[cid]["max_epochs"], ep[cid]["patience"]) == (20, 5), cid
    for cid in (10, 13, 14, 15):                             # 사전학습·영상 full: 8/3
        assert (ep[cid]["max_epochs"], ep[cid]["patience"]) == (8, 3), cid


def _cands_for_rank():
    def g(n):
        return [{"lr": 0.1 * (i + 1)} for i in range(n)]
    return {3: cd.CandidateDef(3, "gru", "joint", None, g(2), "nn", grid_ids=(0, 1)),
            4: cd.CandidateDef(4, "tcn", "joint", None, g(2), "nn", grid_ids=(0, 1)),
            6: cd.CandidateDef(6, "stgcn", "joint", None, g(2), "nn", grid_ids=(0, 1)),
            13: cd.CandidateDef(13, "tsm_mbv2", "video", None, g(2), "pretrained", grid_ids=(0, 1))}


def _write_run(root, cdef, k, seed, val, test, run_hash="h"):
    d = root / cdef.dirname / f"c{cdef.conf_ids()[k]}" / f"seed{seed}"
    d.mkdir(parents=True, exist_ok=True)
    (d / "val.json").write_text(json.dumps({"status": "ok", "mean_any_auc": val, "conf": cdef.grid[k],
                                            "kind_f1_mean": None, "run_hash": run_hash}), encoding="utf8")
    (d / "test.json").write_text(json.dumps({"mean_any_auc": test}), encoding="utf8")
    (d / "done.json").write_text(json.dumps({"status": "ok", "run_hash": run_hash}), encoding="utf8")


def _rank_world(root, test_scores):
    cands = _cands_for_rank()
    vals = {3: [0.70, 0.80], 4: [0.75, 0.60], 6: [0.90, 0.50], 13: [0.65, 0.66]}
    for cid, vs in vals.items():
        for ci, v in enumerate(vs):
            for seed in (0, 1, 2):
                _write_run(root, cands[cid], ci, seed, v + 0.001 * seed, test_scores[(cid, ci)])
    return cands


def test_rank_uses_val_only(tmp_path):
    root = tmp_path / "stage1"
    rng = np.random.default_rng(0)
    keys = [(c, i) for c in (3, 4, 6, 13) for i in (0, 1)]
    cands = _rank_world(root, {k: float(rng.uniform()) for k in keys})
    r1 = rs.rank_stage1(root, cands, seeds=[0, 1, 2])
    # test 점수를 정반대로 바꿔도 순위·고른 설정이 같다
    for p in root.rglob("test.json"):
        p.write_text(json.dumps({"mean_any_auc": 1.0 - json.loads(p.read_text())["mean_any_auc"]}), encoding="utf8")
    r2 = rs.rank_stage1(root, cands, seeds=[0, 1, 2])
    assert r1 == r2
    order = [e["id"] for e in r1["ranking"]]
    assert order == [6, 3, 4, 13]
    best = {e["id"]: e["config_index"] for e in r1["ranking"]}
    assert best == {6: 0, 3: 1, 4: 0, 13: 1}
    assert "test" not in json.dumps(r1)
    assert r1["complete"] is True
    assert next(e for e in r1["ranking"] if e["id"] == 13)["comparable_with_joint"] is False   # 영상은 val 부분집합


def test_rank_counts_only_done_and_marks_incomplete(tmp_path):
    root = tmp_path / "stage1"
    cands = _rank_world(root, {(c, i): 0.5 for c in (3, 4, 6, 13) for i in (0, 1)})
    # 6번 c0 seed2: val.json은 있지만 done.json이 없다(학습 도중) → 순위 계산에서 빠지고 미완료로 표시
    (root / "06_stgcn" / "c0" / "seed2" / "done.json").unlink()
    r = rs.rank_stage1(root, cands, seeds=[0, 1, 2])
    e6 = next(e for e in r["ranking"] if e["id"] == 6)
    assert e6["configs"][0]["n_seeds"] == 2
    assert r["complete"] is False and r["incomplete"][0]["id"] == 6
    with pytest.raises(ValueError, match="1단계가 끝나지 않음"):
        rs.stage1_complete_check(r, allow_incomplete=False)
    rs.stage1_complete_check(r, allow_incomplete=True)
    # 건너뛴 후보(가중치 없음)는 이유와 함께 skipped로 남고 완료 검사는 통과
    shutil.rmtree(root / "13_tsm_mbv2")
    for k in (0, 1):
        for seed in (0, 1, 2):
            d = root / "13_tsm_mbv2" / f"c{k}" / f"seed{seed}"
            d.mkdir(parents=True)
            (d / "skipped.json").write_text(json.dumps({"status": "skipped_no_weights"}), encoding="utf8")
            (d / "val.json").write_text(json.dumps({"status": "skipped_no_weights", "reason": "가중치 없음"}),
                                        encoding="utf8")
    (root / "06_stgcn" / "c0" / "seed2" / "done.json").write_text(json.dumps({"status": "ok", "run_hash": "h"}),
                                                                   encoding="utf8")
    r = rs.rank_stage1(root, cands, seeds=[0, 1, 2])
    assert r["complete"] is True
    assert r["skipped"][0]["id"] == 13 and "skipped_no_weights" in r["skipped"][0]["reasons"][0]
    rs.stage1_complete_check(r, allow_incomplete=False)


def test_rank_rejects_changed_config(tmp_path):
    import dataclasses
    root = tmp_path / "stage1"
    cands = _rank_world(root, {(c, i): 0.5 for c in (3, 4, 6, 13) for i in (0, 1)})
    changed = {**cands, 3: dataclasses.replace(cands[3], grid=[{"lr": 9.0}, cands[3].grid[1]])}
    with pytest.raises(ValueError, match="설정"):
        rs.rank_stage1(root, changed, seeds=[0, 1, 2])
    (root / "04_tcn" / "c0" / "seed0" / "done.json").write_text(json.dumps({"status": "ok", "run_hash": "other"}),
                                                                 encoding="utf8")
    with pytest.raises(ValueError, match="해시"):
        rs.rank_stage1(root, cands, seeds=[0, 1, 2])


def test_resume_rejects_changed_settings(tmp_path):
    cfg = _cfg(tmp_path)
    data = _fake_data()
    cdef = _gru_cdef()
    out = tmp_path / "run"
    rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {})
    h = json.loads((out / "done.json").read_text(encoding="utf8"))["run_hash"]
    assert h == json.loads((out / "val.json").read_text(encoding="utf8"))["run_hash"]
    assert h == rs.run_hash(cdef, cdef.grid[0], cfg)
    for changed in ({**cfg, "balance_sources": True}, {**cfg, "_attn_include": False},
                    {**cfg, "train": {**cfg["train"], "max_epochs": 3}}, {**cfg, "profile": "full"}):
        with pytest.raises(ValueError, match="해시"):
            rs.run_one(cdef, cdef.grid[0], 0, data, out, changed, {})
    with pytest.raises(ValueError, match="해시"):
        rs.run_one(cdef, {**cdef.grid[0], "lr": 0.5}, 0, data, out, cfg, {})
    assert rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {})["skipped_done"] is True


def test_clip_coverage_is_per_source(tmp_path):
    """전체 비율이 높아도 한 소스가 95% 미만이면 준비 안 됨. 행이 0인 소스는 따지지 않는다."""
    from wom_ml import clips
    cfg = {**_cfg(tmp_path), "min_clip_coverage": 0.95}
    X, Y, meta = _fake_split("train", 40, 0, sources=("mendeley",))
    meta = [dict(m) for m in meta]
    for m in meta[:2]:
        m.update(source="rehab", video_id="PM_001", cam="c17", exercise="squat")
    split = (X, Y, meta)
    root = tmp_path / "clips"
    for m in meta[2:]:                                   # mendeley는 전부, rehab은 0/2
        pth = clips.clip_path(m, root)
        pth.parent.mkdir(parents=True, exist_ok=True)
        pth.write_bytes(b"x")
    ok, cov = rs.video_ready(cfg, {"train": split}, root)
    assert cov["by_source"]["mendeley"]["coverage"] == 1.0 and cov["by_source"]["rehab"]["coverage"] == 0.0
    assert not ok and cov["below"] == ["rehab"]           # 전체 78/80 = 97.5%여도 rehab 때문에 멈춘다
    ok2, _ = rs.video_ready(cfg, {"train": rs.subset(split, range(2, len(meta)))}, root)   # rehab 행 없음
    assert ok2


def test_stage2_picks_4_joint_2_video():
    cands = cd.load_candidates(rs.load_config())
    rank = {"ranking": [{"id": i, "val_mean": 1.0 - 0.01 * k, "status": "ok"} for k, i in
                        enumerate([15, 9, 1, 12, 13, 6, 3, 14, 2, 4])],
            "skipped": [{"id": 11, "status": "skipped_no_weights"}]}
    pick = rs.pick_stage2(rank, cands, n_joint=4, n_video=2)
    assert pick["joint"] == [9, 1, 12, 6]       # feature·heatmap도 관절 묶음
    assert pick["video"] == [15, 13]
    assert pick["ensemble"] == {"joint": 9, "video": 15}
    # 영상이 하나도 없으면 16번(합치기) 없음
    rank2 = {"ranking": [e for e in rank["ranking"] if cands[e["id"]].input != "video"], "skipped": []}
    pick2 = rs.pick_stage2(rank2, cands, 4, 2)
    assert pick2["video"] == [] and pick2["ensemble"] is None
    # 규칙(0번)은 순위에 있어도 고르지 않는다
    rank3 = {"ranking": [{"id": 0, "val_mean": 2.0, "status": "ok"}] + rank["ranking"], "skipped": []}
    assert 0 not in rs.pick_stage2(rank3, cands, 4, 2)["joint"]


def _rep(source, exercise, subject, labels, **meta):
    rng = np.random.default_rng(hash((source, subject, len(meta))) % 2**32)
    seq = rng.normal(size=(8, 17, 3))
    seq[..., 2] = 1.0
    return Rep(source, exercise, subject, seq, labels, meta)


def _world():
    out = []
    for i in range(20):
        p = f"m{i:03d}"
        for ex in ("squat", "pushup"):
            out += [_rep("mendeley", ex, p, binary_labels(ex, 0), view="front", file=f"a{i}.mp4"),
                    _rep("mendeley", ex, p, binary_labels(ex, 1), view="side", file=f"b{i}.mp4")]
    for i in range(12):
        p = f"p{i + 1:02d}"
        out += [_rep("zenodo", "squat", p, make_labels("squat")), _rep("zenodo", "squat", p, make_labels("squat", "kneeIn"))]
    return out


@pytest.fixture
def _no_split_file(tmp_path, monkeypatch):
    monkeypatch.setattr(data_ms.paths, "SPLIT_MS_JSON", tmp_path / "none" / "split_ms.json")


@pytest.mark.filterwarnings("ignore::UserWarning")
def test_loso_excludes_final(tmp_path, _no_split_file):
    cfg = _cfg(tmp_path)
    reps = _world()
    base = data_ms.build_data_ms(reps=reps, include_final=True)
    finals = {(m["source"], m["subject"]) for m in base["final"][2]}
    assert any(s == "mendeley" for s, _ in finals)
    d = rs.prepare_data(reps, cfg, sources_out={"mendeley"})
    assert "final" not in d and "test_own" not in d
    loso = d["loso_test"][2]
    assert loso and {m["source"] for m in loso} == {"mendeley"}
    assert not ({(m["source"], m["subject"]) for m in loso} & finals)
    assert all(m["split"] in ("train", "val", "test") for m in loso)
    assert d["train"][0].dtype == np.float32


@pytest.mark.filterwarnings("ignore::UserWarning")
def test_loso_source_absent_from_train_val(tmp_path, _no_split_file):
    cfg = _cfg(tmp_path)
    d = rs.prepare_data(_world(), cfg, sources_out={"zenodo"})
    for k in ("train", "val", "test"):
        assert all(m["source"] != "zenodo" for m in d[k][2]), k
    # 대조 검사: 학습·val에 그 소스 행이 섞이면 ValueError
    X, Y, meta = d["val"]
    bad_meta = [dict(m) for m in meta]
    bad_meta[0]["source"] = "zenodo"
    with pytest.raises(ValueError, match="zenodo"):
        rs.check_loso_clean({**d, "val": (X, Y, bad_meta)}, {"zenodo"})
    X, Y, meta = d["train"]
    bad_meta = [dict(m) for m in meta]
    bad_meta[-1]["source"] = "zenodo"
    with pytest.raises(ValueError, match="zenodo"):
        rs.check_loso_clean({**d, "train": (X, Y, bad_meta)}, {"zenodo"})
    # loso_test에 final 사람이 들어가도 ValueError
    X, Y, meta = d["loso_test"]
    bad_meta = [dict(m) for m in meta]
    bad_meta[0]["split"] = "final"
    with pytest.raises(ValueError, match="final"):
        rs.check_loso_clean({**d, "loso_test": (X, Y, bad_meta)}, {"zenodo"})


def test_done_json_skips(tmp_path, monkeypatch):
    cfg = _cfg(tmp_path)
    data = _fake_data()
    cdef = _gru_cdef()
    out = tmp_path / "run"
    r1 = rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {"test": data["test"]})
    assert r1["status"] == "ok" and (out / "done.json").exists()
    assert (out / "val.json").exists() and (out / "test.json").exists()
    assert not (out / "model.pt").exists()        # keep_checkpoints: false
    mtime = (out / "val.json").stat().st_mtime_ns

    def boom(*a, **k):
        raise AssertionError("done.json이 있는데 다시 학습함")
    monkeypatch.setattr(rs.st, "fit_multi", boom)
    monkeypatch.setattr(rs.st, "fit_multi_oom", boom)
    r2 = rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {"test": data["test"]})
    assert r2["skipped_done"] is True
    assert (out / "val.json").stat().st_mtime_ns == mtime


def test_terminal_prints_no_test_scores(tmp_path, capsys):
    cfg = _cfg(tmp_path)
    data = _fake_data()
    cands = {3: _gru_cdef(), 1: cd.CandidateDef(1, "feat_lr", "feature", None, [{"C": 0.1}], "feature")}
    runs = Path(cfg["runs_dir"])
    rs.run_stage1(cfg, cands, [1, 3], runs, data)
    out = capsys.readouterr().out
    assert "val" in out
    low = out.lower()
    for word in ("test", "final", "loso"):
        assert word not in low, out
    # 파일에는 test 점수가 있다
    t = json.loads((runs / "stage1" / "03_gru" / "c0" / "seed0" / "test.json").read_text(encoding="utf8"))
    assert t["mean_any_auc"] is not None
    rank = json.loads((runs / "stage1" / "stage1_rank.json").read_text(encoding="utf8"))
    assert {e["id"] for e in rank["ranking"]} == {1, 3}


# ---------------------------------------------------------------- 컨트롤러 결정
def test_kind_f1_none_with_positives_counts_zero():
    pe = {"kneeIn": {"f1": None, "tp": 0, "fp": 0, "fn": 5},        # 양성 있음, 예측 양성 0 → 0
          "shallow": {"f1": None, "tp": 0, "fp": 0, "fn": 0},       # 양성 없음 → 집계에서 뺀다
          "feetWide": {"f1": 0.5, "tp": 1, "fp": 1, "fn": 1}}
    fixed = rs.kind_f1_fixed(pe)
    assert fixed == {"kneeIn": 0.0, "shallow": None, "feetWide": 0.5}
    res = {"exercises": {"squat": {"per_error": pe}, "pushup": {}}}
    assert rs.kind_f1_mean(res) == pytest.approx(0.25)
    assert rs.kind_f1_mean({"exercises": {"pushup": {}}}) is None


def test_fit_multi_grad_accum_and_amp_flag_on_cpu(tmp_path):
    from wom_ml import select_train as st
    data = _fake_data()
    heads = {"squat": len(ALL_HEAD_LABELS["squat"]), "pushup": len(ALL_HEAD_LABELS["pushup"])}
    model = cd._gru(heads, {"hidden": 8})
    info = st.fit_multi(model, {"train": data["train"], "val": data["val"]},
                        {"device": "cpu", "max_epochs": 1, "batch_size": 8, "grad_accum": 2, "amp": True}, 0, tmp_path)
    assert info["grad_accum"] == 2 and info["amp"] is False      # CPU에서는 AMP를 끈다
    with pytest.raises(ValueError, match="grad_accum"):
        st.fit_multi(cd._gru(heads, {"hidden": 8}), {"train": data["train"], "val": data["val"]},
                     {"device": "cpu", "max_epochs": 1, "grad_accum": 0}, 0, tmp_path)


def test_rules_has_no_score_outside_its_sources():
    meta = [{"source": "zenodo", "exercise": "squat"}, {"source": "mendeley", "exercise": "pushup"},
            {"source": "mendeley", "exercise": "squat"}, {"source": "rehab", "exercise": "squat"},
            {"source": "own", "exercise": "squat"}]
    assert rs.rule_rows(meta) == [2, 3]          # 규칙 입력을 만들 수 있는 것: mendeley·rehab 스쿼트(own은 final 전용)


def test_dry_run_prints_plan_without_training(tmp_path, capsys, monkeypatch):
    monkeypatch.setattr(rs, "prepare_data", lambda *a, **k: (_ for _ in ()).throw(AssertionError("데이터 읽음")))
    rc = rs.main(["--stage", "stage1", "--dry-run", "--candidates", "1,3", "--runs", str(tmp_path / "r")])
    assert rc == 0
    out = capsys.readouterr().out
    assert "01_feat_lr" in out and "03_gru" in out and "05_transformer" not in out


def test_feature_predict_skips_exercise_without_rows(tmp_path):
    cfg = _cfg(tmp_path)
    data = _fake_data()
    cdef = cd.CandidateDef(1, "feat_lr", "feature", None, [{"C": 0.1}], "feature")
    r = rs.train_candidate(cdef, cdef.grid[0], 0, {"train": data["train"], "val": data["val"]}, tmp_path, cfg)
    only_squat = rs.restrict_exercises(data["test"], ["squat"])
    assert set(r["predict"](only_squat)) == {"squat"}
    empty = rs.subset(data["test"], [])
    assert r["predict"](empty) == {}


def test_lgbm_trains_exercise_missing_from_val(tmp_path):
    """train에만 있는 운동(예: AttentiveSkel 벤치)이 있어도 LightGBM이 멈추지 않는다(val 0행 예측)."""
    pytest.importorskip("lightgbm")
    cfg = _cfg(tmp_path)
    data = _fake_data()
    X, Y, meta = data["train"]
    extra = _fake_split("train", 8, 5)
    Xe, Ye, me = extra
    rows = [i for i, m in enumerate(me) if m["exercise"] == "squat"]
    Yb = {e: np.full((len(rows), len(c)), -1, np.int8) for e, c in ALL_HEAD_LABELS.items()}
    Yb["bench"][:, -1] = np.arange(len(rows)) % 2
    mb = [{**me[i], "exercise": "bench"} for i in rows]
    train = (np.concatenate([X, Xe[rows]]), {e: np.concatenate([Y[e], Yb[e]]) for e in Y}, meta + mb)
    cdef = cd.CandidateDef(2, "feat_lgbm", "feature", None, [{"num_leaves": 7, "learning_rate": 0.1,
                                                              "n_estimators": 20}], "feature")
    r = rs.train_candidate(cdef, cdef.grid[0], 0, {"train": train, "val": data["val"]}, tmp_path, cfg)
    assert r["status"] == "ok" and "bench" in r["thresholds"]


def test_video_waits_for_clips(tmp_path):
    """클립이 부족하면 영상 후보를 건너뛰고(done.json 없음) 다른 후보는 계속 돈다."""
    cfg = {**_cfg(tmp_path), "min_clip_coverage": 0.95}
    data = _fake_data()              # mendeley 행은 있지만 클립 파일이 없다(빈 클립 폴더)
    ok, cov = rs.video_ready(cfg, data, tmp_path / "clips")
    assert not ok and cov["rows_with_clip"] == 0 and cov["rows_video_sources"] > 0
    vid = cd.CandidateDef(14, "x3d_s", "video", lambda h, c: None, [{"freeze": "probe"}], "pretrained")
    runs = Path(cfg["runs_dir"])
    rs.run_stage1(cfg, {14: vid, 3: _gru_cdef()}, [14, 3], runs, data, clip_root=tmp_path / "clips")
    assert (runs / "stage1" / "14_x3d_s" / "skipped_clips.json").exists()
    assert not list((runs / "stage1").glob("14_x3d_s/*/*/done.json"))
    assert (runs / "stage1" / "03_gru" / "c0" / "seed0" / "done.json").exists()


def test_lazy_clips_shape_and_flip(tmp_path):
    from wom_ml import clips
    data = _fake_data()
    meta = [m for m in data["val"][2] if m["source"] == "mendeley"][:2]
    rng = np.random.default_rng(0)
    for m in meta:
        p = clips.clip_path(m, tmp_path)
        p.parent.mkdir(parents=True, exist_ok=True)
        np.save(p, rng.integers(0, 255, (16, 224, 224, 3), dtype=np.uint8))
    flipped = [{**meta[0], "flip": True}, meta[1]]
    X = rs.LazyClips(flipped, tmp_path)
    a = X[np.array([0, 1])]
    assert a.shape == (2, 16, 3, 224, 224) and a.dtype == np.uint8
    raw = np.load(clips.clip_path(meta[0], tmp_path))
    assert np.array_equal(a[0], raw[:, :, ::-1].transpose(0, 3, 1, 2))   # 반전 행은 좌우가 뒤집힌다
    assert np.array_equal(a[1], np.load(clips.clip_path(meta[1], tmp_path)).transpose(0, 3, 1, 2))
    v = rs.video_split(data["val"], tmp_path)
    assert len(v[2]) == 2 and isinstance(v[0], rs.LazyClips)


def test_clip_shortage_is_incomplete_not_skipped(tmp_path):
    """클립 부족은 일시적 → 미완료. --allow-incomplete 없이 2단계가 멈춘다(가중치 없음만 skipped)."""
    root = tmp_path / "stage1"
    cands = _rank_world(root, {(c, i): 0.5 for c in (3, 4, 6, 13) for i in (0, 1)})
    shutil.rmtree(root / "13_tsm_mbv2")
    (root / "13_tsm_mbv2").mkdir()
    (root / "13_tsm_mbv2" / "skipped_clips.json").write_text(
        json.dumps({"status": "skipped_clips_incomplete", "below": ["rehab"]}), encoding="utf8")
    r = rs.rank_stage1(root, cands, seeds=[0, 1, 2])
    assert r["complete"] is False and not r["skipped"]
    e = next(x for x in r["incomplete"] if x["id"] == 13)
    assert "클립 부족" in e["missing"][0]["reason"]
    with pytest.raises(ValueError, match="1단계가 끝나지 않음"):
        rs.stage1_complete_check(r, allow_incomplete=False)


def test_split_file_change_rejects_resume(tmp_path, monkeypatch):
    sp = tmp_path / "split_ms.json"
    sp.write_text(json.dumps({"assign": {"a": {"train": ["1"]}}}), encoding="utf8")
    monkeypatch.setattr(rs.paths, "SPLIT_MS_JSON", sp)
    cfg = _cfg(tmp_path)
    data = _fake_data()
    cdef = _gru_cdef()
    out = tmp_path / "run"
    rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {})
    assert rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {})["skipped_done"] is True
    sp.write_text(json.dumps({"assign": {"a": {"train": ["2"]}}}), encoding="utf8")
    with pytest.raises(ValueError, match="해시"):
        rs.run_one(cdef, cdef.grid[0], 0, data, out, cfg, {})
    sp.write_text(json.dumps({"assign": {"a": {"train": ["1"]}}}), encoding="utf8")
    with pytest.raises(ValueError, match="해시"):                 # 클립 루트가 달라도 거부
        rs.run_one(cdef, cdef.grid[0], 0, data, out, {**cfg, "_clip_root": tmp_path / "other"}, {})
