"""Task 10: 데이터 묶기(load_all_ms 캐시)·build_data_ms·요약 테스트. 가짜 Rep·가짜 로더만 쓴다."""
import json

import numpy as np
import pytest

from wom_ml import data_ms
from wom_ml.dataset import build_arrays
from wom_ml.sources import ALL_HEAD_LABELS, Rep, binary_labels, make_labels


def _rep(source, exercise, subject, labels, seq=None, **meta):
    return Rep(source, exercise, subject, np.zeros((4, 17, 3)) if seq is None else seq, labels, meta)


def _ec3d_seq():
    rng = np.random.default_rng(0)
    s = rng.normal(size=(5, 17, 4))
    s[..., 3] = 1.0
    return s


def _world():
    """여러 소스가 섞인 가짜 데이터. mendeley 20명(운동 3종), zenodo 10명, ec3d 1~4, 합성·train_only·본인 녹화 포함."""
    out = []
    for s in ("1", "2", "3", "4"):
        out += [_rep("ec3d", "squat", s, make_labels("squat"), seq=_ec3d_seq()),
                _rep("ec3d", "squat", s, make_labels("squat", "kneeIn"), seq=_ec3d_seq())]
    for i in range(20):
        for ex in ("pushup", "curl", "row"):
            out += [_rep("mendeley", ex, f"m{i:03d}", binary_labels(ex, 0), view="front", file=f"a{i}.mp4"),
                    _rep("mendeley", ex, f"m{i:03d}", binary_labels(ex, 1), view="side", file=f"b{i}.mp4")]
    for i in range(10):
        p = f"p{i + 1:02d}"
        out += [_rep("zenodo", "squat", p, make_labels("squat")),
                _rep("zenodo", "squat", p, make_labels("squat", "kneeIn"))]
    for i in range(6):  # physiovision: 원본(실) + 증강(합성), 영상 묶음 단위
        v = f"vid:{i:04d}"
        out += [_rep("physiovision", "curl", v, make_labels("curl"), synthetic=False),
                _rep("physiovision", "curl", v, make_labels("curl", "swing"), synthetic=False),
                _rep("physiovision", "curl", v, make_labels("curl"), synthetic=True),
                _rep("physiovision", "curl", v, make_labels("curl", "swing"), synthetic=None)]
    for i in range(4):
        out.append(_rep("attentiveskel", "squat", f"attn:{i}", binary_labels("squat", i % 2), train_only=True))
    out += [_rep("own", "squat", "me", make_labels("squat")), _rep("own", "squat", "me", make_labels("squat", "kneeIn")),
            _rep("own2", "squat", "me2", make_labels("squat")), _rep("own2", "squat", "me2", make_labels("squat", "shallow"))]
    return out


@pytest.fixture(autouse=True)
def _no_real_split_file(tmp_path, monkeypatch):
    """실제 고정 파일(configs/split_ms.json)과 무관하게 돈다."""
    monkeypatch.setattr(data_ms.paths, "SPLIT_MS_JSON", tmp_path / "none" / "split_ms.json")


def _build(**kw):
    return data_ms.build_data_ms(reps=_world(), **kw)


def _subjects(meta, source=None):
    return {(m["source"], m["subject"]) for m in meta if source in (None, m["source"])}


# ---------------------------------------------------------------- build_data_ms
def test_default_keys_hide_final_and_own():
    d = _build()
    assert set(d) == {"train", "val", "test"}
    d = _build(include_final=True)
    assert set(d) == {"train", "val", "test", "final", "test_own", "test_own2"}


def test_loso_moves_source_out_without_final():
    base = _build(include_final=True)
    d = _build(sources_out={"mendeley"}, include_final=True)
    assert set(d) == {"train", "val", "test", "loso_test", "final", "test_own", "test_own2"}
    for k in ("train", "val", "test", "final"):
        assert not _subjects(d[k][2], "mendeley"), k           # 그 소스는 어디에도 없다(final 포함)
    loso = d["loso_test"][2]
    assert {m["source"] for m in loso} == {"mendeley"}
    # 원래 train·val·test에 있던 그 소스의 사람이 전부 loso_test로 갔고, 원래 final 사람은 안 들어왔다
    was = set()
    for k in ("train", "val", "test"):
        was |= _subjects(base[k][2], "mendeley")
    final_people = _subjects(base["final"][2], "mendeley")
    assert final_people and not (final_people & _subjects(loso))
    assert _subjects(loso) == was
    # 다른 소스는 그대로
    assert _subjects(d["final"][2], "zenodo") == _subjects(base["final"][2], "zenodo")
    # 개수 일치: X·Y·meta 길이
    X, Y, meta = d["loso_test"]
    assert len(X) == len(meta) and all(len(y) == len(X) for y in Y.values())


def test_loso_validates_names():
    with pytest.raises(ValueError):
        _build(sources_out={"nope"})
    with pytest.raises(ValueError):
        _build(sources_out={"own"})


def test_refit_merges_val_test():
    base = _build(include_final=True)
    d = _build(refit=True, include_final=True)
    assert set(d) == {"train", "final", "test_own", "test_own2"}       # val·test 키는 없다
    want = set()
    for k in ("train", "val", "test"):
        want |= _subjects(base[k][2])
    assert _subjects(d["train"][2]) == want
    assert not (_subjects(d["train"][2]) & _subjects(d["final"][2]))   # final 사람은 학습에 안 들어간다
    assert not {m["source"] for m in d["train"][2]} & {"own", "own2"}
    assert _subjects(d["final"][2]) == _subjects(base["final"][2])
    # 학습 증강 수: train 반복마다 원본·반전 2개(ec3d는 yaw 5방향 x 2)
    assert len(d["train"][0]) > len(base["train"][0])


def test_refit_with_loso():
    d = _build(refit=True, sources_out={"zenodo"})
    assert set(d) == {"train", "loso_test"}
    assert not _subjects(d["train"][2], "zenodo")
    assert _subjects(d["loso_test"][2]) <= {("zenodo", f"p{i:02d}") for i in range(1, 11)}


def test_scorable_flags():
    d = _build(include_final=True)
    seen = {}
    for k, (X, Y, meta) in d.items():
        for m in meta:
            assert isinstance(m["scorable"], bool)
            seen.setdefault((m["source"], m.get("synthetic"), m.get("train_only")), set()).add(m["scorable"])
    assert seen[("physiovision", False, None)] == {True}
    assert seen[("physiovision", True, None)] == {False}
    assert seen[("physiovision", None, None)] == {False}          # 합성인지 모르면 채점 제외
    assert seen[("attentiveskel", None, True)] == {False}
    assert seen[("mendeley", None, None)] == {True}
    assert seen[("ec3d", None, None)] == {True}
    assert seen[("own", None, None)] == {True}


def test_scorable_unknown_source_false():
    r = _rep("kodaliyash", "squat", "x", make_labels("squat"))
    assert data_ms.is_scorable_rep(r) is False


def test_meta_has_identity_keys():
    d = _build()
    for _, (X, Y, meta) in d.items():
        for m in meta:
            for k in ("scorable", "source", "exercise", "subject"):
                assert k in m
    assert any(m.get("view") == "front" for m in d["train"][2] + d["val"][2] + d["test"][2])


def test_heads_cover_all_exercises():
    d = _build()
    X, Y, meta = d["train"]
    assert set(Y) == set(ALL_HEAD_LABELS)                       # 19개 전부(v2 세 운동만이 아님)
    assert Y["curl"].shape == (len(X), len(ALL_HEAD_LABELS["curl"]))
    cur = np.array([m["exercise"] == "curl" for m in meta])
    assert cur.any() and (Y["curl"][cur] >= 0).any() and (Y["curl"][~cur] == -1).all()


def test_build_arrays_default_heads_stay_v2():
    X, Y, _ = build_arrays([_rep("zenodo", "squat", "p01", make_labels("squat"))], train=False)
    assert set(Y) == {"squat", "lunge", "plank"}
    X, Y, _ = build_arrays([_rep("zenodo", "squat", "p01", make_labels("squat"))], train=False, heads=ALL_HEAD_LABELS)
    assert set(Y) == set(ALL_HEAD_LABELS)


def test_n_samples_matches_build_arrays():
    reps = _world()
    tiny = [_rep("zenodo", "squat", "p01", make_labels("squat"), seq=np.zeros((2, 17, 3)))]  # 3프레임 미만
    for train in (True, False):
        X, _, _ = build_arrays(reps + tiny, train=train)
        assert data_ms.n_samples(reps + tiny, train) == len(X)


def _freeze_file(tmp_path, reps=None):
    reps = _world() if reps is None else reps
    f = tmp_path / "fixed.json"
    data_ms.split_ms(reps, save_to=f)
    return f


def test_warns_and_does_not_write_without_fixed_file(tmp_path):
    with pytest.warns(UserWarning, match="고정 분할 파일이 없어"):
        _build()
    assert not data_ms.paths.SPLIT_MS_JSON.exists()


def test_data_seed_does_not_change_split():
    a, b = _build(data_seed=0, include_final=True), _build(data_seed=7, include_final=True)
    for k in ("train", "val", "test", "final"):
        assert _subjects(a[k][2]) == _subjects(b[k][2]), k
    assert not np.array_equal(a["train"][0], b["train"][0])        # 증강만 달라진다


def test_uses_fixed_file_assignment(tmp_path):
    import warnings
    f = _freeze_file(tmp_path)
    js = json.loads(f.read_text(encoding="utf8"))
    fin = js["assign"]["zenodo"]["final"]
    js["assign"]["zenodo"]["train"] = js["assign"]["zenodo"].get("train", []) + fin   # 손으로 바꿔 final을 없앤다
    js["assign"]["zenodo"].pop("final")
    f.write_text(json.dumps(js), encoding="utf8")
    with warnings.catch_warnings():
        warnings.simplefilter("error")                              # 파일이 있으면 경고도 없다
        d = _build(include_final=True, split_file=f)
    assert not _subjects(d["final"][2], "zenodo")
    assert {("zenodo", s) for s in fin} <= _subjects(d["train"][2], "zenodo")


def test_new_person_raises(tmp_path):
    f = _freeze_file(tmp_path)
    reps = _world() + [_rep("zenodo", "squat", "p99", make_labels("squat"))]
    with pytest.raises(ValueError, match="p99"):
        data_ms.build_data_ms(reps=reps, split_file=f)


def test_missing_person_raises(tmp_path):
    f = _freeze_file(tmp_path)
    reps = [r for r in _world() if not (r.source == "zenodo" and r.subject == "p01")]
    with pytest.raises(ValueError, match="p01"):
        data_ms.build_data_ms(reps=reps, split_file=f)


def test_fixed_file_duplicate_person_raises(tmp_path):
    """고정 파일에 같은 (source, subject)가 두 분할에 적혀 있으면 조용히 덮지 않고 거부한다(최종 리뷰 5)."""
    f = _freeze_file(tmp_path)
    js = json.loads(f.read_text(encoding="utf8"))
    z = js["assign"]["zenodo"]
    who = z["train"][0]
    other = next(k for k in z if k != "train")
    z[other] = z[other] + [who]
    f.write_text(json.dumps(js), encoding="utf8")
    with pytest.raises(ValueError, match="두 번"):
        data_ms.build_data_ms(reps=_world(), split_file=f)
    # 같은 분할에 두 번 적어도 거부
    js = json.loads(_freeze_file(tmp_path).read_text(encoding="utf8"))
    js["assign"]["zenodo"]["train"] = js["assign"]["zenodo"]["train"] + [js["assign"]["zenodo"]["train"][0]]
    f.write_text(json.dumps(js), encoding="utf8")
    with pytest.raises(ValueError, match="두 번"):
        data_ms.split_fixed(_world(), js["assign"])


def test_freeze_refuses_overwrite(tmp_path):
    js = {"assign": {"a": {"train": ["x"]}}}
    t = tmp_path / "c" / "split_ms.json"
    assert data_ms.freeze_split(js, t) is True
    assert data_ms.freeze_split(js, t) is False                     # 같으면 그대로
    with pytest.raises(ValueError, match="--force"):
        data_ms.freeze_split({"assign": {"a": {"val": ["x"]}}}, t)
    assert json.loads(t.read_text(encoding="utf8")) == js
    assert data_ms.freeze_split({"assign": {"a": {"val": ["x"]}}}, t, force=True) is True


# ---------------------------------------------------------------- load_all_ms 캐시
def _specs(tmp_path, calls):
    data = tmp_path / "in"
    data.mkdir(exist_ok=True)
    (data / "a.txt").write_text("aaaa")
    code = tmp_path / "loader.py"
    code.write_text("# v1")

    def load_a():
        calls.append("a")
        return [_rep("zenodo", "squat", "p01", make_labels("squat"))], [{"file": "x", "reason": "빈"}]

    def load_b():
        calls.append("b")
        return [_rep("ec3d", "squat", "1", make_labels("squat"), seq=_ec3d_seq())], []

    specs = {"zenodo": data_ms.SourceSpec("zenodo", load_a, [data], [code]),
             "ec3d": data_ms.SourceSpec("ec3d", load_b, [data / "a.txt"], [code])}
    return specs, data, code


def test_cache_hit_and_tag_excluded(tmp_path):
    calls = []
    specs, data, code = _specs(tmp_path, calls)
    cd = tmp_path / "cache"
    reps, excl = data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls == ["a", "b"] and len(reps) == 2
    assert excl == [{"file": "x", "reason": "빈", "source": "zenodo"}]
    reps2, excl2 = data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls == ["a", "b"]                                  # 캐시에서 읽음
    assert [(r.source, r.subject) for r in reps2] == [(r.source, r.subject) for r in reps]
    assert excl2 == excl
    assert (cd / "zenodo.pkl").exists() and (cd / "ec3d.pkl").exists()


def test_cache_invalidated_by_input_change(tmp_path):
    calls = []
    specs, data, code = _specs(tmp_path, calls)
    cd = tmp_path / "cache"
    data_ms.load_all_ms(specs, cache_dir=cd)
    (data / "a.txt").write_text("aaaaaa")                       # 크기 변경 -> 둘 다 이 파일을 본다
    data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls == ["a", "b", "a", "b"]
    (data / "new.txt").write_text("n")                          # 새 파일 -> zenodo(폴더)만
    data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls == ["a", "b", "a", "b", "a"]


def test_cache_invalidated_by_mtime(tmp_path):
    import os
    calls = []
    specs, data, code = _specs(tmp_path, calls)
    cd = tmp_path / "cache"
    data_ms.load_all_ms(specs, cache_dir=cd)
    st = (data / "a.txt").stat()
    os.utime(data / "a.txt", ns=(st.st_atime_ns, st.st_mtime_ns + 5_000_000_000))
    data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls == ["a", "b", "a", "b"]


def test_cache_invalidated_by_loader_code(tmp_path):
    calls = []
    specs, data, code = _specs(tmp_path, calls)
    cd = tmp_path / "cache"
    data_ms.load_all_ms(specs, cache_dir=cd)
    code.write_text("# v2 changed")
    data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls == ["a", "b", "a", "b"]


def test_cache_off_and_corrupt_cache(tmp_path):
    calls = []
    specs, data, code = _specs(tmp_path, calls)
    cd = tmp_path / "cache"
    data_ms.load_all_ms(specs, cache_dir=cd, use_cache=False)
    assert not cd.exists()
    data_ms.load_all_ms(specs, cache_dir=cd)
    (cd / "zenodo.pkl").write_bytes(b"not a pickle")             # 깨진 캐시는 다시 만든다
    data_ms.load_all_ms(specs, cache_dir=cd)
    assert calls.count("a") == 3 and calls.count("b") == 2


def test_reserved_meta_key_rejected(tmp_path):
    def bad():
        return [Rep("zenodo", "squat", "p01", np.zeros((4, 17, 3)), make_labels("squat"), {"subject": "evil"})], []
    specs = {"zenodo": data_ms.SourceSpec("zenodo", bad, [], [])}
    with pytest.raises(ValueError, match="예약"):
        data_ms.load_all_ms(specs, cache_dir=tmp_path / "c")


def test_default_sources_registry():
    names = set(data_ms.default_specs())
    assert names == {"ec3d", "zenodo", "own", "own2", "mendeley", "mydeadlift", "mohamad", "physiovision",
                     "fms", "rehab", "attentiveskel"}
    assert not names & {"kodaliyash", "jeremydeane", "ramesh"}   # 출처 불명은 Task 20이 따로 읽는다


# ---------------------------------------------------------------- 요약
def test_summary_and_cli(tmp_path, monkeypatch):
    reps = _world()
    excluded = [{"file": "z.mp4", "reason": "r1", "source": "mendeley"}, {"file": "y.mp4", "reason": "r1", "source": "mendeley"}]
    monkeypatch.setattr(data_ms, "load_all_ms", lambda *a, **k: (reps, excluded))
    out, sp = tmp_path / "runs" / "ds.json", tmp_path / "sp" / "split_ms.json"
    data_ms.main(["--summary", "--out", str(out), "--split-out", str(sp)])
    assert not data_ms.paths.SPLIT_MS_JSON.exists()                 # --freeze 없이는 고정 파일을 쓰지 않는다
    data_ms.main(["--summary", "--out", str(out), "--freeze"])
    assert data_ms.paths.SPLIT_MS_JSON.exists()
    data_ms.main(["--summary", "--out", str(out), "--freeze"])      # 같은 내용이면 다시 해도 된다
    js = json.loads(out.read_text(encoding="utf8"))
    assert sp.exists() and json.loads(sp.read_text(encoding="utf8"))["seed"] == 0
    assert set(js["splits"]) == set(data_ms.SPLITS_MS)
    tr = js["splits"]["train"]
    assert "mendeley/curl" in tr["reps"] and "curl" in tr["labels"] and "swing" in tr["labels"]["curl"]
    assert tr["samples"] == data_ms.n_samples(data_ms.split_ms(reps, save_to=None)["train"], True)
    assert js["excluded"]["mendeley"] == {"n": 2, "reasons": {"r1": 2}}
    fin = js["final_by_exercise"]
    assert all({"normal", "error"} <= set(v) for v in fin.values())
    assert "unmet" in js and "people" in js["splits"]["train"]
    # 개인 녹화는 사람 이름·좌표를 내지 않고 개수만
    text = out.read_text(encoding="utf8")
    assert '"me"' not in text and '"me2"' not in text
    assert js["splits"]["test_own"]["reps"] == {"own/squat": 2}


def test_meta_split_records_origin_split():
    """meta["split"] = 그 사람의 원래 분할 이름(select_train 오염 검사가 씀). refit·loso로 옮겨도 원래 이름."""
    base = _build(include_final=True)
    for k, (X, Y, meta) in base.items():
        assert meta and all(m["split"] == k for m in meta)
    d = _build(refit=True)
    assert {m["split"] for m in d["train"][2]} == {"train", "val", "test"}
    d = _build(sources_out={"zenodo"})
    assert {m["split"] for m in d["loso_test"][2]} <= {"train", "val", "test"}
    assert "split" in data_ms.RESERVED_META
    with pytest.raises(ValueError, match="예약"):
        data_ms.check_meta([_rep("zenodo", "squat", "p01", make_labels("squat"), split="train")])


def test_build_data_ms_output_passes_select_train_guard():
    """고정 파일 없이도 build_data_ms 출력은 meta split으로 fail-closed 검사를 통과하고, test가 섞이면 막힌다."""
    from wom_ml import select_train as st

    d = _build(include_final=True)
    nofile = data_ms.paths.SPLIT_MS_JSON
    assert st.assert_not_eval_ms(d["train"][2], "train", nofile) == "meta_split"
    assert st.assert_not_eval_ms(d["val"][2], "val", nofile) == "meta_split"
    for k in ("test", "final"):
        with pytest.raises(ValueError):
            st.assert_not_eval_ms(d[k][2], k, nofile)
    r = _build(refit=True)
    assert st.assert_not_eval_ms(r["train"][2], "train", nofile, allow_test=True) == "meta_split"
    with pytest.raises(ValueError):
        st.assert_not_eval_ms(r["train"][2], "train", nofile)
