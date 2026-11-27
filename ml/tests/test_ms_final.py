"""Task 21(설계 6.7): 제대로 학습 후보 고르기(full_pick) → 제대로 학습(full_train) → 최종 관문(final) 시험.
가짜 데이터·작은 모델만 쓴다(CPU, 실데이터 없음). 결과는 tmp 폴더에만."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import run_selection as rs  # noqa: E402

from wom_ml import candidates as cd  # noqa: E402
from wom_ml.sources import ALL_HEAD_LABELS  # noqa: E402

from test_ms_runner import _cfg, _fake_split, _gru_cdef  # noqa: E402


def _screening():
    return rs.load_config(profile="screening")


# ---------------------------------------------------------------- full 프로필(설계 6.7 (3))
def test_full_profile_four_configs_three_seeds_common_epochs():
    full = rs.load_config(profile="full")
    assert full["profile"] == "full" and full["seeds"] == [0, 1, 2]
    cands = cd.load_candidates(full)
    for c in cands.values():
        if c.kind == "rules":
            continue
        assert len(c.grid) == 4 and len(set(c.conf_ids())) == 4, c.name     # 후보마다 설정 4개(같은 개수)
    ep = {}
    for cid, c in cands.items():
        if c.kind in ("nn", "pretrained"):
            for conf in c.grid:
                t = rs.train_cfg(c, conf, full)[0]
                ep.setdefault(cd.epoch_category(c, conf), set()).add((t["max_epochs"], t["patience"]))
    assert ep["scratch"] == {(60, 10)} and ep["probe"] == {(60, 10)} and ep["full"] == {(25, 6)}
    # 8GB 맞춤(머리 축소·AMP·배치)은 screening과 같다: screening이 고른 설정이 full에도 있고 학습값이 같다
    scr = _screening()
    scands = cd.load_candidates(scr)
    for cid, sc in scands.items():
        if sc.kind == "rules":
            continue
        conf = sc.grid[0]
        assert conf in cands[cid].grid, cid
        a, b = rs.train_cfg(sc, conf, scr)[0], rs.train_cfg(cands[cid], conf, full)[0]
        for k in ("batch_size", "amp", "grad_accum", "eval_batch_size"):
            assert a.get(k) == b.get(k), (cid, k)
    for conf in cands[10].grid:
        assert conf["head_hidden"] == 512
    for conf in cands[11].grid:
        if conf.get("freeze") == "full":
            assert conf["amp"] is True and conf["batch_size"] == 8 and conf["head_hidden"] == 512
    # 사전 등록 규칙 값
    fp = full.get("full_pick") or scr.get("full_pick")
    assert fp == {"top": 3, "gap": 0.05, "max_underestimated": 2}


def test_screening_unchanged_by_full_profile():
    """full 프로필을 고쳐도 screening(지금 1단계 본 실행)의 설정·폴더 번호는 그대로."""
    scr = _screening()
    raw = yaml.safe_load(cd.CONFIG.read_text(encoding="utf8"))
    pick = raw["profiles"]["screening"]["pick"]
    cands = cd.load_candidates(scr)
    for cid, c in cands.items():
        if c.kind == "rules":
            continue
        assert c.conf_ids() == [int(pick[cid])]
        assert c.grid[0] == raw["candidates"][cid]["grid"][int(pick[cid])]


# ---------------------------------------------------------------- full_pick 규칙(설계 6.7 (2))
def _entry(cid, val, gid=0, best_epochs=(5,), conf=None):
    return {"id": cid, "name": f"c{cid}", "status": "ok", "val_mean": val, "config_index": gid,
            "conf": conf or {}, "best_epochs": list(best_epochs), "complete": True}


def _pick_cands():
    j = {"batch_size": 8}
    return {1: cd.CandidateDef(1, "feat_lr", "feature", None, [{}], "feature", grid_ids=(0,)),
            3: cd.CandidateDef(3, "gru", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            4: cd.CandidateDef(4, "tcn", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            5: cd.CandidateDef(5, "transformer", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            6: cd.CandidateDef(6, "stgcn", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            7: cd.CandidateDef(7, "ctrgcn", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            8: cd.CandidateDef(8, "efficientgcn_b0", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            12: cd.CandidateDef(12, "posec3d", "heatmap", None, [{}], "nn", j, grid_ids=(0,)),
            14: cd.CandidateDef(14, "x3d_s", "video", None, [{"freeze": "full"}], "pretrained", j, grid_ids=(0,))}


def test_full_pick_rule_top3_plus_underestimated():
    cands = _pick_cands()
    cfg = {"train": {"max_epochs": 99, "patience": 9}, "_epoch_rule": {"scratch": {"max_epochs": 20, "patience": 5},
                                                                       "full": {"max_epochs": 8, "patience": 3}},
           "full_pick": {"top": 3, "gap": 0.05, "max_underestimated": 2}}
    # 1단계 val. 상한(cap) = 20-5 = 15(처음부터), 8-3 = 5(영상 full)
    rank = {"ranking": [
        _entry(3, 0.80, best_epochs=(10,)), _entry(4, 0.78, best_epochs=(9,)), _entry(6, 0.70, best_epochs=(8,)),
        _entry(7, 0.69, best_epochs=(15,)),           # (a) 상한, (b) 0.69 >= 0.70-0.05 → 과소평가 후보
        _entry(8, 0.66, best_epochs=(20,)),           # (a) (b) 0.66 >= 0.65 → 후보지만 val이 7·14·12보다 낮음
        _entry(14, 0.68, best_epochs=(5,), conf={"freeze": "full"}),   # 영상도 구분 없이: (a)(b) 만족
        _entry(12, 0.67, best_epochs=(19,)),          # (a)(b) 만족, 7·14 다음이라 최대 2개에서 밀림
        _entry(5, 0.60, best_epochs=(20,)),           # (a)만: 격차 큼 → 아님
        _entry(1, 0.75, best_epochs=(None,)),         # 특징 모델: epoch 개념 없음 → (a) 아님
    ]}
    # 2단계 상위 3 = 3, 4, 6 (loso 평균 순). 1단계 val이 가장 낮은 것은 6(0.70) → 기준 0.65
    # 공통 행(영상 클립 있는 행) fold 평균으로 관절·영상을 함께 정렬: 4 > 6 > 3 > 7 > 14
    def cr(m):
        return {"common_rows": {"folds": ["mendeley", "rehab"], "mean": m,
                                "by_fold": {"mendeley": {"mean": m}, "rehab": {"mean": m}}}}
    summ = {"candidates": {"03_gru": {"loso": {"mean": 0.71}, **cr(0.70)}, "04_tcn": {"loso": {"mean": 0.74}, **cr(0.73)},
                           "06_stgcn": {"loso": {"mean": 0.72}, **cr(0.71)}, "07_ctrgcn": {"loso": {"mean": 0.60}, **cr(0.60)},
                           "14_x3d_s": {"loso": {"mean": 0.65}, **cr(0.55)},
                           "16_ensemble": {"loso": {"mean": 0.99}, **cr(0.99)}}}
    pick = {"joint": [3, 4, 6, 7], "video": [14], "folds": ["ec3d", "mendeley", "rehab"]}
    res = rs.select_full(rank, summ, pick, cands, cfg)
    assert res["stage2_rule"] == "common_rows"
    assert [e["id"] for e in res["stage2_top"]] == [4, 6, 3]          # 16번(합치기)은 후보가 아니다
    assert res["stage2_top"][0]["common_rows_mean"] == pytest.approx(0.73)
    assert res["threshold_b"] == pytest.approx(0.65)
    assert [e["id"] for e in res["underestimated"]] == [7, 14]        # val 높은 순 최대 2개, 관절·영상 구분 없음
    assert res["picked"] == [4, 6, 3, 7, 14]
    why = {e["id"]: e for e in res["considered"]}
    assert why[8]["a_cap_hit"] and why[8]["b_small_gap"] and not why[8]["picked"]
    assert why[5]["a_cap_hit"] and not why[5]["b_small_gap"]
    assert not why[1]["a_cap_hit"]
    assert why[7]["cap"] == 15 and why[14]["cap"] == 5
    for e in res["underestimated"] + res["stage2_top"]:
        assert e["reason"]


def _world_pick(tmp_path, monkeypatch, missing_fold=False):
    """1단계(val·test·done)와 2단계(loso_test·done) 파일 세계. 해시는 지금 설정으로 계산."""
    monkeypatch.setattr(rs.paths, "SPLIT_MS_JSON", tmp_path / "no_split.json")
    runs = tmp_path / "runs"
    cfg = {**_cfg(tmp_path), "_epoch_rule": {"scratch": {"max_epochs": 20, "patience": 5}},
           "full_pick": {"top": 3, "gap": 0.05, "max_underestimated": 2}, "_attn_include": True}
    cands = {c: cd.CandidateDef(c, n, "joint", None, [{"hidden": 8}], "nn", {"batch_size": 8}, grid_ids=(0,))
             for c, n in ((3, "gru"), (4, "tcn"), (5, "transformer"), (6, "stgcn"), (7, "ctrgcn"))}
    vals = {3: (0.80, 10), 4: (0.78, 9), 5: (0.74, 15), 6: (0.70, 8), 7: (0.50, 15)}
    rng = np.random.default_rng(0)
    for cid, (v, be) in vals.items():
        c = cands[cid]
        h = rs.run_hash(c, c.grid[0], cfg)
        d = runs / "stage1" / c.dirname / "c0" / "seed0"
        rs._write(d / "val.json", {"status": "ok", "mean_any_auc": v, "conf": c.grid[0], "run_hash": h})
        rs._write(d / "test.json", {"mean_any_auc": float(rng.uniform())})
        rs._write(d / "done.json", {"status": "ok", "run_hash": h, "best_epoch": be})
    pick = {"joint": [3, 4, 6, 7], "video": [], "ensemble": None, "folds": ["a", "b"]}
    rs._write(runs / "stage2" / "stage2_pick.json", pick)
    loso = {3: 0.71, 4: 0.74, 6: 0.72, 7: 0.60}
    for cid, m in loso.items():
        c = cands[cid]
        for f in ("a", "b"):
            if missing_fold and cid == 7 and f == "b":
                continue
            d = runs / "stage2" / c.dirname / f"fold_{f}" / "seed0"
            rs._write(d / "loso_test.json", {"exercises": {"squat": {"any_auc": m}}})
            rs._write(d / "done.json", {"status": "ok", "run_hash": rs.run_hash(c, c.grid[0], cfg)})
    return runs, cfg, cands


def test_full_pick_reads_no_test_or_final(tmp_path, monkeypatch):
    runs, cfg, cands = _world_pick(tmp_path, monkeypatch)
    seen = []
    real = rs._read

    def spy(p):
        seen.append(str(p))
        return real(p)
    monkeypatch.setattr(rs, "_read", spy)
    r1 = rs.run_full_pick(cfg, cands, runs)
    assert r1["picked"] == [4, 6, 3, 5]           # 5: 상한(15)·격차(0.74 >= 0.65) → 과소평가 후보
    assert (runs / "full_pick.json").is_file()
    for p in seen:
        rel = Path(p).relative_to(runs).as_posix().lower()     # tmp 폴더 이름과 무관하게 결과 폴더 안 경로만 본다
        assert Path(p).name != "test.json" and "final" not in rel, p
    # 1단계 test 점수를 바꿔도 결과가 같다
    for p in (runs / "stage1").rglob("test.json"):
        p.write_text(json.dumps({"mean_any_auc": 0.0}), encoding="utf8")
    r2 = rs.run_full_pick(cfg, cands, runs)
    assert r1["picked"] == r2["picked"]


def test_full_pick_stops_when_stage2_incomplete(tmp_path, monkeypatch):
    runs, cfg, cands = _world_pick(tmp_path, monkeypatch, missing_fold=True)
    with pytest.raises(ValueError, match="2단계가 끝나지 않음"):
        rs.run_full_pick(cfg, cands, runs)
    r = rs.run_full_pick(cfg, cands, runs, allow_incomplete=True)
    assert r["allow_incomplete_used"] is True and r["stage2_missing"]


# ---------------------------------------------------------------- 제대로 학습 → 다시 학습(refit)
def _refit_data():
    tr_, va, te = _fake_split("train", 32, 0), _fake_split("val", 16, 1), _fake_split("test", 16, 2)
    X = np.concatenate([tr_[0], va[0], te[0]])
    Y = {k: np.concatenate([tr_[1][k], va[1][k], te[1][k]]) for k in tr_[1]}
    return {"train": (X, Y, tr_[2] + va[2] + te[2])}


def test_refit_uses_full_epochs_and_thresholds(tmp_path, monkeypatch):
    monkeypatch.setattr(rs.paths, "SPLIT_MS_JSON", tmp_path / "no_split.json")
    cfg = {**_cfg(tmp_path), "train": {**_cfg(tmp_path)["train"], "max_epochs": 3, "patience": 3}}
    data = {"train": _fake_split("train", 32, 0), "val": _fake_split("val", 16, 1), "test": _fake_split("test", 16, 2)}
    cdef = _gru_cdef()
    conf = cdef.grid[0]
    sel = tmp_path / "select" / "seed0"
    rs.run_one(cdef, conf, 0, data, sel, cfg, {"test": data["test"]}, keep_probs=True)
    done, val = json.loads((sel / "done.json").read_text("utf8")), json.loads((sel / "val.json").read_text("utf8"))
    seen = {}
    real = rs.st.fit_multi_oom

    def spy(make, d, tcfg, seed, out, sw=None, fb=None):
        seen.update(keys=set(d), epochs=tcfg.get("epochs"), allow=tcfg.get("allow_test_people"),
                    splits={m["split"] for m in d["train"][2]})
        return real(make, d, tcfg, seed, out, sw, fb)
    monkeypatch.setattr(rs.st, "fit_multi_oom", spy)
    out = tmp_path / "refit" / "seed0"
    r = rs.refit_one(cdef, conf, 0, _refit_data(), out, cfg, sel)
    assert r["status"] == "ok"
    assert seen["keys"] == {"train"} and seen["allow"] is True     # val 없음, test 사람 허용(합친 학습)
    assert seen["epochs"] == done["best_epoch"] and seen["epochs"] >= 1
    assert seen["splits"] == {"train", "val", "test"}
    rf = json.loads((out / "refit.json").read_text("utf8"))
    assert rf["thresholds"] == val["thresholds"] and rf["epochs"] == done["best_epoch"]
    assert (out / "model.pt").is_file()                            # 최종 관문이 쓴다
    # 이어하기: 같으면 건너뛰고, 고른 설정 실행이 바뀌면(임계값 등) 거부
    assert rs.refit_one(cdef, conf, 0, _refit_data(), out, cfg, sel)["skipped_done"] is True
    val["thresholds"]["squat"]["anyError"] = 0.123
    (sel / "val.json").write_text(json.dumps(val), encoding="utf8")
    with pytest.raises(ValueError, match="해시"):
        rs.refit_one(cdef, conf, 0, _refit_data(), out, cfg, sel)


def test_refit_rejects_final_people(tmp_path, monkeypatch):
    monkeypatch.setattr(rs.paths, "SPLIT_MS_JSON", tmp_path / "no_split.json")
    cfg = _cfg(tmp_path)
    data = {"train": _fake_split("train", 32, 0), "val": _fake_split("val", 16, 1)}
    cdef = _gru_cdef()
    sel = tmp_path / "select" / "seed0"
    rs.run_one(cdef, cdef.grid[0], 0, data, sel, cfg, {})
    bad = _refit_data()
    bad["train"][2][0]["split"] = "final"
    with pytest.raises(ValueError, match="평가 전용"):
        rs.refit_one(cdef, cdef.grid[0], 0, bad, tmp_path / "refit", cfg, sel)


# ---------------------------------------------------------------- 추천(full val) · 동률 → 처리 시간
def test_tie_break_by_latency():
    e = [{"id": 3, "name": "gru", "val_mean": 0.80, "val_ci": [0.75, 0.85]},
         {"id": 4, "name": "tcn", "val_mean": 0.78, "val_ci": [0.74, 0.82]},   # 1위와 겹침 → 동률
         {"id": 6, "name": "stgcn", "val_mean": 0.70, "val_ci": [0.66, 0.74]}]  # 겹치지 않음
    r = rs.choose_recommendation(e, {3: 9.0, 4: 2.0, 6: 0.5})
    assert r["recommended"] == 4 and r["tie_group"] == [3, 4] and r["top_by_val"] == 3
    r = rs.choose_recommendation(e, {3: 1.0, 4: 2.0, 6: 0.5})
    assert r["recommended"] == 3
    r = rs.choose_recommendation(e, {3: 9.0})                       # 처리 시간이 없으면 그 사실을 적고 val 1위
    assert r["recommended"] == 3 and r["latency_missing"] == [4] and "처리 시간" in r["note"]
    r = rs.choose_recommendation([{**x, "val_ci": [None, None]} for x in e], {3: 9.0, 4: 1.0, 6: 0.1})
    assert r["recommended"] == 3 and r["tie_group"] == [3]          # 구간이 없으면 동률로 보지 않는다


def test_compare_with_rules():
    m = {"recall": 0.8, "normal_false_alarm_rate": 0.1}
    assert rs.compare_with_rules(m, {"recall": 0.7, "clean_flagged_rate": 0.1})["better"] is True
    assert rs.compare_with_rules(m, {"recall": 0.8, "clean_flagged_rate": 0.2})["better"] is False   # 재현율 같음
    assert rs.compare_with_rules(m, {"recall": 0.5, "clean_flagged_rate": 0.05})["better"] is False  # 헛경보 더 많음
    assert rs.compare_with_rules(m, None)["better"] is None


# ---------------------------------------------------------------- 끝까지: full_train → final
def _fake_final(flip=False):
    """final(운동 2개, 소스 2개)·test_own·test_own2(스쿼트). flip이면 final 라벨을 뒤집는다(final 점수만 바뀐다)."""
    fin = _fake_split("final", 16, 5)
    if flip:
        for ex in ("squat", "pushup"):
            col = fin[1][ex][:, -1]
            fin[1][ex][:, -1] = np.where(col >= 0, 1 - col, col)
    own = _fake_split("test_own", 8, 6, sources=("own",))
    own2 = _fake_split("test_own2", 8, 7, sources=("own2",))
    sq = {k: [i for i, m in enumerate(s[2]) if m["exercise"] == "squat"] for k, s in (("o", own), ("o2", own2))}
    return {"final": fin, "test_own": rs.subset(own, sq["o"]), "test_own2": rs.subset(own2, sq["o2"])}


def _full_world(tmp_path, monkeypatch):
    monkeypatch.setattr(rs.paths, "SPLIT_MS_JSON", tmp_path / "no_split.json")
    runs = tmp_path / "runs"
    cfg = {**_cfg(tmp_path), "profile": "full", "seeds": [0, 1], "latency_n": 2,
           "train": {**_cfg(tmp_path)["train"], "max_epochs": 2, "patience": 2}}
    gru = _gru_cdef()
    lr = cd.CandidateDef(1, "feat_lr", "feature", None, [{"C": 0.1}, {"C": 1.0}], "feature", grid_ids=(3, 5))
    gru = cd.CandidateDef(3, "gru", "joint", cd._gru, [gru.grid[0], {**gru.grid[0], "hidden": 4}], "nn",
                          gru.train, grid_ids=(0, 1))
    cands = {1: lr, 3: gru}
    rs._write(runs / "full_pick.json", {"picked": [3, 1]})
    data = {"train": _fake_split("train", 32, 0), "val": _fake_split("val", 16, 1), "test": _fake_split("test", 16, 2)}
    monkeypatch.setattr(rs, "prepare_data", lambda reps, c, sources_out=frozenset(), attn_include=True: data)
    monkeypatch.setattr(rs, "prepare_refit_data", lambda reps, c, attn_include=True: _refit_data())
    rules = {"final_rule_rows": {"status": "ok", "squat": {"any_error": {"recall": 0.0, "clean_flagged_rate": 1.0}}},
             "test_own": {"status": "ok", "squat": {"any_error": {"recall": 0.0, "clean_flagged_rate": 1.0}}},
             "test_own2": {"status": "ok", "squat": {"any_error": {"recall": 1.0, "clean_flagged_rate": 0.0}}}}
    monkeypatch.setattr(rs, "run_final_rules", lambda ev, out: rules)
    return runs, cfg, cands


def test_full_train_then_final_once(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rank = rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    assert {e["id"] for e in rank["ranking"]} == {1, 3}
    for e in rank["ranking"]:
        assert e["n_seeds"] == 2 and len(e["val_ci"]) == 2
    for c in cands.values():
        for s in (0, 1):
            assert (runs / "full" / "refit" / c.dirname / f"seed{s}" / "done.json").is_file()
    assert not list((runs / "full").rglob("final*"))                # full_train은 final을 만들지 않는다

    monkeypatch.setattr(rs, "final_eval_data", lambda reps, c: _fake_final())
    res = rs.run_final(cfg, cands, runs, None)
    froot = runs / "final"
    assert (froot / "LOCK").is_file()
    rec = json.loads((froot / "recommendation.json").read_text("utf8"))
    assert rec["recommended"] in (1, 3) and rec["decided_before_final_scoring"] is True
    summ = json.loads((froot / "final_summary.json").read_text("utf8"))
    g = summ["candidates"]["03_gru"]
    assert g["final"]["mean_any_auc"] is not None and "by_source" in g["final"]
    assert g["test_own"]["status"] == "ok" and g["test_own2"]["status"] == "ok"
    assert summ["rules_comparison"]["03_gru"]["test_own"]["better"] in (True, False)
    assert summ["s23_latency"]["status"] == "미측정"
    assert res["recommendation"]["recommended"] == rec["recommended"]
    # LOCK이 있으면 다시 채점하지 않는다(사람이 지워야 함)
    with pytest.raises(ValueError, match="LOCK"):
        rs.run_final(cfg, cands, runs, None)


def test_final_scores_not_used_for_selection(tmp_path, monkeypatch):
    """final 라벨을 뒤집어도(=final 점수가 정반대) 추천은 같고, 추천은 채점 전에 파일로 정해진다."""
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    recs = []
    for flip in (False, True):
        monkeypatch.setattr(rs, "final_eval_data", lambda reps, c, f=flip: _fake_final(f))
        real_score = rs.st.score

        def score_after_rec(*a, **k):
            assert (runs / "final" / "recommendation.json").is_file()   # 추천이 먼저 정해져 있다
            return real_score(*a, **k)
        monkeypatch.setattr(rs.st, "score", score_after_rec)
        r = rs.run_final(cfg, cands, runs, None)
        recs.append(r["recommendation"])
        monkeypatch.setattr(rs.st, "score", real_score)
        (runs / "final" / "LOCK").unlink()                            # 시험에서만 사람이 지우는 것을 흉내
    assert recs[0] == recs[1]


def test_final_lock_prevents_rerun(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rs.run_full_train(cfg, cands, runs, None, include_attn=True)

    def boom(reps, c):
        raise RuntimeError("채점 중 실패")
    monkeypatch.setattr(rs, "final_eval_data", boom)
    with pytest.raises(RuntimeError):
        rs.run_final(cfg, cands, runs, None)
    lock = json.loads((runs / "final" / "LOCK").read_text("utf8"))
    assert lock["status"] == "started"                                # 중간에 실패해도 LOCK은 남는다(한 번만)
    monkeypatch.setattr(rs, "final_eval_data", lambda reps, c: _fake_final())
    with pytest.raises(ValueError, match="LOCK"):
        rs.run_final(cfg, cands, runs, None)


def test_final_requires_full_train_done(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    with pytest.raises(ValueError, match="full_train"):
        rs.run_final(cfg, cands, runs, None)
    assert not (runs / "final" / "LOCK").exists()                     # 시작 전 검사에서 멈추면 LOCK 없음


def test_video_candidate_scores_own2_clip_rows(tmp_path):
    """영상 후보: test_own2는 own2 클립이 있는 행으로 채점, test_own은 "영상 없음"(최종 리뷰 1, 설계 6.7 보충)."""
    fin = _fake_final()
    for k, m in enumerate(fin["test_own2"][2]):
        m["index"] = k + 1
    have = [m for k, m in enumerate(fin["test_own2"][2]) if k % 2 == 0]     # 절반만 클립이 있다
    for m in have:
        cp = rs.clips.clip_path(m, tmp_path)
        cp.parent.mkdir(parents=True, exist_ok=True)
        cp.write_bytes(b"")
    vid = cd.CandidateDef(14, "x3d_s", "video", None, [{}], "pretrained")
    r = rs.final_splits_for(vid, fin, tmp_path)
    assert r["test_own"] is None
    assert isinstance(r["test_own2"][0], rs.LazyClips)
    assert [m["index"] for m in r["test_own2"][2]] == [m["index"] for m in have]
    assert rs.final_none_status(vid, "test_own", smoke=False)[0] == "no_video"
    assert rs.final_none_status(vid, "test_own2", smoke=True)[0] == "skipped"
    # 학습·1·2단계용 clip_rows는 그대로 본인 녹화를 빼고, 본인 녹화 1(own)은 최종 관문에서도 쓰지 않는다
    assert rs.clip_rows(fin["test_own2"], tmp_path) == []
    assert "own" not in rs.FINAL_OWN_VIDEO_SOURCES
    # 스모크(본인 녹화 None)면 영상 후보도 None
    assert rs.final_splits_for(vid, {**fin, "test_own2": None}, tmp_path)["test_own2"] is None
    # 클립이 하나도 없으면 no_clips로 기록(조용히 0행 채점하지 않음)
    empty = rs.final_splits_for(vid, fin, tmp_path / "noclips")["test_own2"]
    assert rs._score_split(lambda sp: {}, empty, {})["status"] == "no_clips"
    # 관절 후보는 그대로
    assert rs.final_splits_for(_gru_cdef(), fin, tmp_path)["test_own"] is fin["test_own"]


def test_smoke_cuts_grid_ids_with_grid():
    """스모크는 설정 1개만: full 프로필(설정 4개)에서도 grid와 설정 번호(grid_ids)를 같이 자른다(스모크에서 찾은 버그)."""
    full = rs.load_config(profile="full")
    _, cands = rs.apply_smoke(full, cd.load_candidates(full))
    for c in cands.values():
        if c.kind != "rules":
            assert len(c.grid) == 1 and len(c.conf_ids()) == 1, c.name


def _s2_cands():
    j = {"batch_size": 8}
    return {3: cd.CandidateDef(3, "gru", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            4: cd.CandidateDef(4, "tcn", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            6: cd.CandidateDef(6, "stgcn", "joint", None, [{}], "nn", j, grid_ids=(0,)),
            14: cd.CandidateDef(14, "x3d_s", "video", None, [{"freeze": "full"}], "pretrained", j, grid_ids=(0,))}


def test_stage2_top_common_rows_mixes_joint_and_video():
    """공통 행 값이 모두 있으면 관절·영상을 한 줄로 정렬한다(영상이 자기 loso로는 낮아도 공통 행에서 높으면 들어간다)."""
    cands = _s2_cands()
    rank = {"ranking": [_entry(c, 0.7) for c in (3, 4, 6, 14)]}

    def c(loso, common):
        return {"loso": {"mean": loso}, "common_rows": {"folds": ["mendeley", "rehab"], "mean": common,
                                                         "by_fold": {"mendeley": {"mean": common}, "rehab": {"mean": common}}}}
    summ = {"candidates": {"03_gru": c(0.80, 0.60), "04_tcn": c(0.79, 0.70), "06_stgcn": c(0.78, 0.65),
                           "14_x3d_s": c(0.50, 0.75)}}
    pick = {"joint": [3, 4, 6], "video": [14], "folds": ["ec3d", "mendeley", "rehab"]}
    res = rs.select_full(rank, summ, pick, cands, {})
    assert res["stage2_rule"] == "common_rows"
    assert [e["id"] for e in res["stage2_top"]] == [14, 4, 6]
    assert res["stage2_values"]["14"]["common_rows_mean"] == pytest.approx(0.75)


def test_stage2_top_fallback_when_common_rows_missing():
    """공통 행 값이 없는(fold가 빠진) 후보가 있으면 관절 상위 2 + 영상 상위 1(각자 loso 평균)."""
    cands = _s2_cands()
    rank = {"ranking": [_entry(c, 0.7) for c in (3, 4, 6, 14)]}
    summ = {"candidates": {
        "03_gru": {"loso": {"mean": 0.80}, "common_rows": {"mean": 0.6, "by_fold": {"mendeley": {"mean": 0.6},
                                                                                       "rehab": {"mean": 0.6}}}},
        "04_tcn": {"loso": {"mean": 0.79}, "common_rows": {"mean": 0.7, "by_fold": {"mendeley": {"mean": 0.7}}}},  # rehab 없음
        "06_stgcn": {"loso": {"mean": 0.78}, "common_rows": {"mean": 0.9, "by_fold": {"mendeley": {"mean": 0.9},
                                                                                         "rehab": {"mean": 0.9}}}},
        "14_x3d_s": {"loso": {"mean": 0.50}, "common_rows": {"mean": 0.5, "by_fold": {"mendeley": {"mean": 0.5},
                                                                                         "rehab": {"mean": 0.5}}}}}}
    pick = {"joint": [3, 4, 6], "video": [14], "folds": ["ec3d", "mendeley", "rehab"]}
    res = rs.select_full(rank, summ, pick, cands, {})
    assert res["stage2_rule"] == "fallback_joint2_video1"
    assert [e["id"] for e in res["stage2_top"]] == [3, 4, 14]
    assert 4 in res["common_rows_missing"]


def test_summarize_stage2_records_common_row_fold_means(tmp_path):
    """2단계 요약에 공통 행 fold 평균: 관절은 loso_test_video.json, 영상은 loso_test.json(클립 행)의 운동 평균 AUC."""
    runs = tmp_path / "runs"
    for fold, jm, vm in (("mendeley", 0.6, 0.7), ("rehab", 0.8, 0.5)):
        for seed, d in ((0, 0.0), (1, 0.02)):
            base = runs / "stage2"
            rs._write(base / "04_tcn" / f"fold_{fold}" / f"seed{seed}" / "loso_test.json",
                      {"mean_any_auc": 0.99, "exercises": {"squat": {"any_auc": 0.99}}})
            rs._write(base / "04_tcn" / f"fold_{fold}" / f"seed{seed}" / "loso_test_video.json",
                      {"mean_any_auc": jm + d, "exercises": {"squat": {"any_auc": jm + d}}})
            rs._write(base / "14_x3d_s" / f"fold_{fold}" / f"seed{seed}" / "loso_test.json",
                      {"mean_any_auc": vm + d, "exercises": {"squat": {"any_auc": vm + d}}})
    rs._write(runs / "stage2" / "04_tcn" / "fold_ec3d" / "seed0" / "loso_test.json",
              {"mean_any_auc": 0.99, "exercises": {"squat": {"any_auc": 0.99}}})   # 영상 없는 fold: 공통 행 없음
    s = rs.summarize_stage2(runs, ["04_tcn", "14_x3d_s"], families={"04_tcn": "joint", "14_x3d_s": "video"})
    j, v = s["candidates"]["04_tcn"]["common_rows"], s["candidates"]["14_x3d_s"]["common_rows"]
    assert sorted(j["by_fold"]) == ["mendeley", "rehab"]
    assert j["by_fold"]["mendeley"]["mean"] == pytest.approx(0.61) and j["mean"] == pytest.approx(0.71)
    assert v["mean"] == pytest.approx(0.61)


# ---------------------------------------------------------------- 리뷰 수정(한 번뿐인 최종 관문 보호)
def test_full_train_candidates_subset_keeps_full_picked(tmp_path, monkeypatch):
    """--candidates는 학습 범위만: full_rank.json의 picked는 full_pick 전체, 빠진 후보가 있으면 final이 멈춘다."""
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rank = rs.run_full_train(cfg, cands, runs, None, include_attn=True, ids=[1])
    assert rank["picked"] == [3, 1]
    assert 3 in [e["id"] for e in rank["incomplete"]]
    assert not (runs / "full" / "refit" / "03_gru").exists()
    monkeypatch.setattr(rs, "final_eval_data", lambda reps, c: _fake_final())
    with pytest.raises(ValueError, match="full_train이 끝나지 않은"):
        rs.run_final(cfg, cands, runs, None)
    # full_rank.json의 picked가 (옛 코드처럼) 일부만 적혀 있어도 full_pick.json과 대조해 멈춘다
    fr = json.loads((runs / "full" / "full_rank.json").read_text("utf8"))
    fr["picked"], fr["incomplete"] = [1], []
    (runs / "full" / "full_rank.json").write_text(json.dumps(fr), encoding="utf8")
    with pytest.raises(ValueError, match="full_train이 끝나지 않은"):
        rs.run_final(cfg, cands, runs, None)
    assert not (runs / "final" / "LOCK").exists()


def test_final_rejects_allow_incomplete(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    with pytest.raises(ValueError, match="모든 후보가 끝난 뒤 한 번만"):
        rs.run_final(cfg, cands, runs, None, allow_incomplete=True)
    assert not (runs / "final" / "LOCK").exists()


def test_final_rejects_refit_hash_or_conf_mismatch(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    monkeypatch.setattr(rs, "final_eval_data", lambda reps, c: _fake_final())
    p = runs / "full" / "refit" / "03_gru" / "seed1" / "refit.json"
    rf = json.loads(p.read_text("utf8"))
    bad = {**rf, "select_run_hash": "0000"}
    p.write_text(json.dumps(bad), encoding="utf8")
    with pytest.raises(ValueError, match="해시"):
        rs.run_final(cfg, cands, runs, None)
    p.write_text(json.dumps({**rf, "conf": {**rf["conf"], "hidden": 99}}), encoding="utf8")
    with pytest.raises(ValueError, match="설정"):
        rs.run_final(cfg, cands, runs, None)
    # 지금 설정이 바뀌어도(AttentiveSkel 결정 등) 거부
    p.write_text(json.dumps(rf), encoding="utf8")
    with pytest.raises(ValueError, match="AttentiveSkel|해시"):
        rs.run_final({**cfg, "_attn_include": False}, cands, runs, None)
    assert not (runs / "final" / "LOCK").exists()


def test_smoke_final_does_not_request_final_split(tmp_path, monkeypatch):
    seen = {}
    fake = {"train": _fake_split("train", 8, 0), "val": _fake_split("val", 8, 1), "test": _fake_split("test", 8, 2)}

    def fake_build(**kw):
        seen.update(kw)
        if kw.get("include_final"):
            raise AssertionError("smoke가 final을 요청함")
        return fake
    monkeypatch.setattr(rs.data_ms, "build_data_ms", fake_build)
    ev = rs.final_eval_data(None, {"_smoke": True})
    assert seen.get("include_final") is False
    assert ev["test_own"] is None and ev["test_own2"] is None
    assert {m["split"] for m in ev["final"][2]} == {"test"}
    # 끝까지: smoke final 결과 파일에 "final 아님" 표시, 본인 녹화는 채점하지 않음
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    cfg = {**cfg, "_smoke": True}
    rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    summ = rs.run_final(cfg, cands, runs, None)
    assert summ["smoke"] is True and "final 아님" in summ["note"]
    assert summ["candidates"]["03_gru"]["test_own"]["status"] == "skipped"
    assert "final 아님" in json.loads((runs / "final" / "LOCK").read_text("utf8"))["note"]


def test_final_rejects_non_default_runs(tmp_path):
    with pytest.raises(ValueError, match="기본 결과 폴더"):
        rs.main(["--stage", "final", "--runs", str(tmp_path / "elsewhere")])


def test_full_pick_b_boundary_exact_gap_excluded():
    """(b)는 "0.05 이상 낮지 않다" = 차이 < 0.05. 정확히 0.05 낮으면 제외."""
    cands = _pick_cands()
    cfg = {"_epoch_rule": {"scratch": {"max_epochs": 20, "patience": 5}}, "full_pick": {"top": 1}}
    rank = {"ranking": [_entry(3, 0.70), _entry(4, 0.65, best_epochs=(20,)), _entry(6, 0.6501, best_epochs=(20,))]}
    summ = {"candidates": {"03_gru": {"loso": {"mean": 0.7}}}}
    res = rs.select_full(rank, summ, {"joint": [3], "video": []}, cands, cfg)
    why = {e["id"]: e for e in res["considered"]}
    assert why[4]["b_small_gap"] is False and why[6]["b_small_gap"] is True


# ---------------------------------------------------------------- 최종 리뷰 2: 관절·영상 공통 val 비교
def _common_world(tmp_path):
    """val: zenodo(영상 아님)·mendeley(영상 소스) 행. 관절 후보 3은 전체 val에서 높지만 mendeley 행에서는 거꾸로,
    영상 후보 14는 mendeley 행(클립 있는 부분집합)에서 완벽하다."""
    val = _fake_split("val", 16, 1, sources=("zenodo", "zenodo", "mendeley", "mendeley"))
    mend = [i for i, m in enumerate(val[2]) if m["source"] == "mendeley"]
    vval = rs.subset(val, mend)
    sel = tmp_path / "select"
    cands = {3: _gru_cdef(), 14: cd.CandidateDef(14, "x3d_s", "video", None, [{}], "pretrained", grid_ids=(0,))}

    def probs(split, good_on_mend):
        out = {}
        for ex in ("squat", "pushup"):
            rows = rs.st._rows(split, ex)
            y = split[1][ex][rows, -1].astype(float)
            mm = np.array([split[2][i]["source"] == "mendeley" for i in rows])
            p = np.where(mm, y if good_on_mend else 1 - y, y)
            pr = np.zeros((len(rows), len(ALL_HEAD_LABELS[ex])), np.float32)
            pr[:, -1] = 0.1 + 0.8 * p
            out[ex] = pr
        return out
    for cid, split, good in ((3, val, False), (14, vval, True)):
        d = sel / cands[cid].dirname / "c0" / "seed0"
        d.mkdir(parents=True)
        rs.save_probs(d / "probs_val.npz", probs(split, good), split)
    ranking = [{"id": 3, "name": "gru", "config_index": 0, "val_mean": 0.9, "val_ci": [0.85, 0.95], "complete": True},
               {"id": 14, "name": "x3d_s", "config_index": 0, "val_mean": 0.8, "val_ci": [0.7, 0.9], "complete": True}]
    return sel, cands, {"val": val}, {"val": vval}, ranking


def test_common_val_rows_decide_cross_family(tmp_path):
    sel, cands, data, vdata, ranking = _common_world(tmp_path)
    cv = rs.common_val(sel, ranking, cands, [0], data, vdata)
    assert cv["available"] and cv["rows_n_equal"]
    e3, e14 = ranking
    assert e3["common_val_n"] == e14["common_val_n"] == {"squat": 8, "pushup": 8}   # 같은 행(mendeley만)
    assert e3["common_val_mean"] == pytest.approx(0.0) and e14["common_val_mean"] == pytest.approx(1.0)
    assert e14["common_val_ci"][0] is not None
    entries = [{**e, "family": cands[e["id"]].family()} for e in ranking]
    r = rs.choose_recommendation(entries, {3: 1.0, 14: 50.0}, cv)
    assert r["mode"] == "common_val" and r["recommended"] == 14 and r["recommended_ids"] == [14]
    # 전체 val로 바로 비교했다면 3이 1위였다(행 구성 차이가 결과를 정하던 문제)
    assert max(entries, key=lambda e: e["val_mean"])["id"] == 3


def test_common_val_missing_recommends_each_family():
    entries = [{"id": 3, "name": "gru", "family": "joint", "val_mean": 0.9, "val_ci": [0.85, 0.95]},
               {"id": 4, "name": "tcn", "family": "joint", "val_mean": 0.88, "val_ci": [0.84, 0.92]},
               {"id": 14, "name": "x3d_s", "family": "video", "val_mean": 0.8, "val_ci": [0.7, 0.9],
                "common_val_mean": None}]
    r = rs.choose_recommendation(entries, {3: 9.0, 4: 1.0, 14: 5.0}, {"needed": True, "available": False})
    assert r["mode"] == "per_family" and r["recommended"] is None
    assert r["recommended_by_family"] == {"joint": 4, "video": 14}            # 관절은 동률 → 처리 시간 짧은 4
    assert r["recommended_ids"] == [4, 14]


def _fam_entries():
    return [{"id": 1, "name": "A", "family": "joint", "val_mean": 0.80, "val_ci": [0.78, 0.82],
             "common_val_mean": 0.70, "common_val_ci": [0.68, 0.72]},
            {"id": 2, "name": "B", "family": "joint", "val_mean": 0.75, "val_ci": [0.73, 0.77],
             "common_val_mean": 0.74, "common_val_ci": [0.72, 0.76]},
            {"id": 3, "name": "V", "family": "video", "val_mean": 0.79, "val_ci": [0.77, 0.81],
             "common_val_mean": 0.71, "common_val_ci": [0.69, 0.73]}]


def test_choose_recommendation_family_rank_uses_own_val():
    cv = {"needed": True, "available": True}
    r = rs.choose_recommendation(_fam_entries(), {1: 5.0, 2: 1.0, 3: 2.0}, cv)
    assert r["mode"] == "common_val"
    assert r["by_family"]["joint"] == 1                       # 관절 안 순위는 자기 val: A (B는 구간 안 겹침)
    assert r["top_by_family"] == {"joint": 1, "video": 3}
    assert r["family_tie_groups"]["joint"] == [1]
    assert sorted(r["tie_group"]) == [1, 3]                              # 묶음 대표 A·V가 공통 val로 겹침
    assert r["recommended"] == 3 and r["recommended_ids"] == [3]          # 처리 시간 짧은 V
    assert r["top_by_val"] == 3                                           # 대표 중 공통 val 1위
    assert r["recommended"] != 2                                          # B는 공통 val 최고여도 추천 안 됨
    assert "묶음" in r["note"] and "공통 val" in r["note"]
    assert r["latency_missing"] == []


def test_choose_recommendation_latency_missing_merged_without_dups():
    es = _fam_entries()
    es[1]["val_ci"] = [0.70, 0.79]                            # B가 A와 겹쳐 관절 안 동률 -> A 처리 시간 없음(1단계 누락)
    # A(1)는 관절 동률 후보라 1단계에서 누락, 대표(A 또는 B)가 공통 val 동률에 들어가면 2단계에서도 누락 -> 중복 없어야 함
    r = rs.choose_recommendation(es, {2: 1.0, 3: 2.0}, {"needed": True, "available": True})
    assert r["by_family"]["joint"] == 1                       # 처리 시간 없어 동률 규칙 못 쓰고 자기 val 1위
    assert r["latency_missing"] == [1]                        # 1단계와 2단계 모두 1이 누락이지만 한 번만


def test_choose_recommendation_nonrep_missing_common_keeps_common_mode():
    es = _fam_entries()
    es[1]["common_val_mean"] = None                           # 대표가 아닌 B
    es[1]["common_val_ci"] = None
    r = rs.choose_recommendation(es, {1: 5.0, 2: 1.0, 3: 2.0}, {"needed": True, "available": True})
    assert r["mode"] == "common_val" and r["recommended"] == 3


def test_choose_recommendation_rep_missing_common_goes_per_family():
    es = _fam_entries()
    es[0]["common_val_mean"] = None                           # 관절 대표 A
    es[0]["common_val_ci"] = None
    r = rs.choose_recommendation(es, {1: 5.0, 2: 1.0, 3: 2.0}, {"needed": True, "available": True})
    assert r["mode"] == "per_family" and r["recommended"] is None
    assert r["recommended_by_family"] == {"joint": 1, "video": 3}


def test_common_val_not_needed_for_one_family(tmp_path):
    sel, cands, data, vdata, ranking = _common_world(tmp_path)
    cv = rs.common_val(sel, ranking[:1], cands, [0], data, vdata)
    assert cv["needed"] is False


# ---------------------------------------------------------------- 최종 리뷰 3: 처리 시간은 full refit 모델로
def test_latency_measured_on_refit_model(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rs._write(runs / "aux_eval" / "03_gru" / "aux_result.json", {"latency": {"ms_p50": 0.000123, "backend": "aux"}})
    rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    for c in cands.values():
        lat = json.loads((runs / "full" / "latency" / f"{c.dirname}.json").read_text("utf8"))
        rh = json.loads((runs / "full" / "refit" / c.dirname / "seed0" / "done.json").read_text("utf8"))["refit_hash"]
        assert lat["refit_hash"] == rh and lat["latency"]["ms_p50"] > 0
        assert lat["latency"]["backend"] in ("onnxruntime", "torch", "python_predict")
    fl = rs.final_latency(runs, cands, [1, 3], 0)
    assert fl[3]["ms_p50"] != 0.000123                                  # 빠른 선별 aux 값을 쓰지 않는다
    assert fl[1]["ms_p50"] is not None
    # refit이 바뀌어 해시가 다르면 None(옛 값으로 동률 판정하지 않음)
    p = runs / "full" / "latency" / "03_gru.json"
    d = json.loads(p.read_text("utf8"))
    p.write_text(json.dumps({**d, "refit_hash": "x"}), encoding="utf8")
    assert rs.final_latency(runs, cands, [3], 0)[3]["ms_p50"] is None
    # 이어하기: 같은 refit이면 다시 재지 않는다
    calls = []
    monkeypatch.setattr(rs, "refit_latency", lambda *a, **k: calls.append(1) or {"ms_p50": 1.0})
    rs.measure_refit_latency(cands[1], cands[1].grid[0], runs / "full", cfg)
    assert not calls


# ---------------------------------------------------------------- 최종 리뷰 7: 규칙 비교는 같은 행끼리
def _rule_items():
    names = ALL_HEAD_LABELS["squat"]

    def lab(err):
        d = {c: 0 for c in names}
        d["anyError"] = int(err)
        d["kneeIn"] = int(err)
        return d
    flags = [(1, True), (1, False), (0, True), (0, False)]   # (정답 오류, 규칙 지적)
    items = [((f"f{k}.mp4", 1), lab(e), {"kneeIn": f, "shallow": False, "skipped": None}) for k, (e, f) in enumerate(flags)]
    metas = [{"source": "mendeley", "exercise": "squat", "file": f"f{k}.mp4", "rep": 1, "scorable": True} for k in range(4)]
    return items, metas


def test_rules_reaggregated_on_candidate_rows():
    items, metas = _rule_items()
    whole = rs.rules_same_rows(items, metas)
    assert whole["any_error"]["recall"] == 0.5 and whole["any_error"]["clean_flagged_rate"] == 0.5
    model = {"by_exercise": {"squat": {"recall": 0.9, "normal_false_alarm_rate": 0.5}}}
    vid = cd.CandidateDef(14, "x3d_s", "video", None, [{}], "pretrained")
    sub = (None, {}, [metas[0], metas[2]])                       # 영상 후보가 채점된 행(클립 있는 행)
    r = rs.compare_rule_rows(vid, model, sub, {"squat": {"any_error": whole["any_error"]}}, items)
    assert r["rule_rows"] == "same_rows" and r["n_rule_reps"] == 2
    assert r["rules_recall"] == 1.0 and r["rules_normal_false_alarm_rate"] == 1.0
    assert r["better"] is False                                   # 전체 값(0.5/0.5)과 비교했다면 "낫다"였다
    assert rs.compare_with_rules(model["by_exercise"]["squat"], whole["any_error"])["better"] is True
    # 반복별 규칙 출력이 없으면 영상 후보는 비교하지 않고, 관절 후보는 전체 값(표시와 함께)
    assert rs.compare_rule_rows(vid, model, sub, {"squat": {"any_error": whole["any_error"]}}, None)["better"] is None
    j = rs.compare_rule_rows(_gru_cdef(), model, sub, {"squat": {"any_error": whole["any_error"]}}, None)
    assert j["rule_rows"] == "all_rule_reps" and j["better"] is True


def test_rule_key_own2_uses_file_index():
    assert rs._rule_key({"source": "own2", "file": "a.json", "index": 3}) == ("a.json", 3)
    assert rs._rule_key({"source": "zenodo"}) is None


# ---------------------------------------------------------------- 최종 리뷰 8: full_pick 미완료 표시
def test_incomplete_full_pick_warns_in_train_and_blocks_final(tmp_path, monkeypatch):
    runs, cfg, cands = _full_world(tmp_path, monkeypatch)
    rs._write(runs / "full_pick.json", {"picked": [3, 1], "allow_incomplete_used": True, "stage1_complete": False})
    rank = rs.run_full_train(cfg, cands, runs, None, include_attn=True)
    assert len(rank["full_pick_warning"]) == 2
    monkeypatch.setattr(rs, "final_eval_data", lambda reps, c: _fake_final())
    with pytest.raises(ValueError, match="미완료"):
        rs.run_final(cfg, cands, runs, None)
    assert not (runs / "final" / "LOCK").exists()                     # LOCK 전에 거부


# ---------------------------------------------------------------- 최종 리뷰 9: report --smoke는 커밋 대상을 덮지 않음
def test_report_smoke_default_output_under_runs(tmp_path):
    runs = tmp_path / "ms_smoke"
    md, pdf = rs.report_defaults(runs, smoke=True)
    assert md.parent == runs / "report" and pdf.parent == runs / "report"
    assert rs.report_defaults(runs, smoke=False) == (rs.REPORT_MD, rs.REPORT_PDF)
    before = rs.REPORT_MD.stat().st_mtime_ns if rs.REPORT_MD.exists() else None
    assert rs.main(["--stage", "report", "--smoke", "--runs", str(runs), "--no-pdf"]) == 0
    assert (runs / "report" / rs.REPORT_MD.name).is_file()
    assert (rs.REPORT_MD.stat().st_mtime_ns if rs.REPORT_MD.exists() else None) == before
