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


def test_does_not_write_split_json_by_default(tmp_path, monkeypatch):
    monkeypatch.setattr(data_ms.paths, "DATA_INTERIM", tmp_path)
    _build()
    assert not list(tmp_path.glob("**/split_ms.json"))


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
