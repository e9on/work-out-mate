"""2차 실험: anyError 라벨과 v2 분할 시험. 전부 합성 데이터(실제 데이터·개인 녹화는 열지 않는다)."""
import json

import numpy as np
import pytest

from wom_ml import dataset as ds
from wom_ml.sources import HEAD_LABELS, Rep, binary_labels, fill_any_error, make_labels
from tests.test_dataset import person2d


def test_head_labels_v2_끝칸은_anyError():
    assert HEAD_LABELS["squat"] == ["kneeIn", "shallow", "feetWide", "trunkLean", "anyError"]
    assert HEAD_LABELS["lunge"] == ["shallow", "kneeOverToe", "anyError"]
    assert HEAD_LABELS["plank"] == ["archedBack", "hunchBack", "anyError"]


def test_make_labels_anyError는_종류_칸의_OR():
    assert make_labels("squat", "kneeIn")["anyError"] == 1
    assert make_labels("lunge", "kneeOverToe")["anyError"] == 1
    assert make_labels("squat")["anyError"] == 0
    assert list(make_labels("squat", "shallow")) == HEAD_LABELS["squat"]


def test_binary_labels는_종류_칸_모름():
    good, bad = binary_labels("squat", 0), binary_labels("squat", 1)
    assert list(bad) == HEAD_LABELS["squat"]
    assert [bad[c] for c in HEAD_LABELS["squat"][:-1]] == [-1] * 4 and bad["anyError"] == 1
    assert good["anyError"] == 0 and good["kneeIn"] == -1
    with pytest.raises(ValueError):
        binary_labels("squat", 2)


def test_fill_any_error_모름이_섞이면_모름():
    lab = {"kneeIn": 0, "shallow": -1, "feetWide": 0, "trunkLean": 0, "anyError": 0}
    assert fill_any_error("squat", lab)["anyError"] == -1  # 하나가 모름이고 나머지 0
    lab["kneeIn"] = 1
    assert fill_any_error("squat", lab)["anyError"] == 1   # 하나라도 1이면 1
    assert fill_any_error("squat", {k: 0 for k in lab})["anyError"] == 0


# ---------------------------------------------------------------- 분할
def mk(source, subject, exercise="squat", n=1, kind=None):
    out = []
    for _ in range(n):
        if source in ("mendeley", "rehab"):
            lab = binary_labels(exercise, 0)
        else:
            lab = make_labels(exercise, *([kind] if kind else []))
        seq = person2d(30)
        if source == "ec3d":
            seq = np.concatenate([seq[..., :2], np.zeros((30, 17, 1)), seq[..., 2:]], axis=-1)
        out.append(Rep(source=source, exercise=exercise, subject=subject, seq=seq, labels=lab, meta={}))
    return out


def v2_reps():
    reps = mk("own", "own", n=3) + mk("own2", "own2", n=2)
    for s in "1234":
        reps += mk("ec3d", s) + mk("ec3d", s, "lunge") + mk("ec3d", s, "plank")
    for p in range(1, 6):
        reps += mk("zenodo", f"p{p:02d}", n=2)
    for m in range(1, 26):
        reps += mk("mendeley", f"m{m:03d}", n=2)
    for p in [1, 2, 3, 4, 5, 6, 7, 8, 9]:
        reps += mk("rehab", f"r{p}", n=2) + mk("rehab", f"r{p}", "lunge", n=2)
    return reps


def persons(rs):
    return {(r.source, r.subject) for r in rs}


def test_split_v2_소스와_사람_수(tmp_path):
    sp = ds.split_v2(v2_reps(), seed=0, save_to=tmp_path / "a.json")
    assert tuple(sp) == ds.SPLITS_V2
    sub = lambda k, src: {r.subject for r in sp[k] if r.source == src}
    assert sub("train", "ec3d") == {"1", "2"} and sub("val", "ec3d") == {"3"} and sub("test_ec3d", "ec3d") == {"4"}
    assert sub("val", "zenodo") == {"p03"} and sub("train", "zenodo") == {"p01", "p02", "p04", "p05"}
    assert (len(sub("train", "mendeley")), len(sub("val", "mendeley")), len(sub("test_mendeley", "mendeley"))) == (17, 4, 4)
    assert (len(sub("train", "rehab")), len(sub("val", "rehab")), len(sub("test_rehab", "rehab"))) == (5, 2, 2)
    assert {r.source for r in sp["test_own"]} == {"own"} and {r.source for r in sp["test_own2"]} == {"own2"}
    assert len(sp["test_own"]) == 3 and len(sp["test_own2"]) == 2


def test_split_v2_사람_겹침_없고_test가_섞이지_않음(tmp_path):
    reps = v2_reps()
    sp = ds.split_v2(reps, seed=0, save_to=tmp_path / "a.json")
    train, val = persons(sp["train"]), persons(sp["val"])
    assert not train & val
    for k in ds.SPLITS_V2[2:]:
        assert not persons(sp[k]) & (train | val)
    assert sum(len(v) for v in sp.values()) == len(reps)  # 빠지거나 겹친 반복 없음
    assert not any(r.source in ("own", "own2") for k in ("train", "val") for r in sp[k])


def test_split_v2_시드_고정과_배정_파일(tmp_path):
    a = ds.split_v2(v2_reps(), seed=0, save_to=tmp_path / "a.json")
    b = ds.split_v2(v2_reps(), seed=0, save_to=tmp_path / "b.json")
    assert persons(a["test_mendeley"]) == persons(b["test_mendeley"])
    assert (tmp_path / "a.json").read_text(encoding="utf8") == (tmp_path / "b.json").read_text(encoding="utf8")
    doc = json.loads((tmp_path / "a.json").read_text(encoding="utf8"))
    assert doc["seed"] == 0
    assert set(doc["mendeley"]) == {"train", "val", "test"} and len(doc["mendeley"]["train"]) == 17
    assert len(doc["rehab"]["train"]) == 5
    c = ds.split_v2(v2_reps(), seed=1, save_to=tmp_path / "c.json")
    assert persons(a["test_mendeley"]) != persons(c["test_mendeley"])  # 시드가 바뀌면 배정도 바뀜


def test_split_v2_배정_저장을_끌_수_있다():
    assert ds.split_v2(v2_reps(), seed=0, save_to=None)  # 파일을 쓰지 않아도 동작


def test_split_v2_사람이_모자라면_예외(tmp_path):
    reps = [r for r in v2_reps() if not (r.source == "mendeley" and int(r.subject[1:]) > 20)]
    with pytest.raises(ValueError):
        ds.split_v2(reps, save_to=None)


def test_check_split_v2는_오염을_잡는다():
    sp = ds.split_v2(v2_reps(), save_to=None)
    ds.check_split_v2(sp)
    bad = {k: list(v) for k, v in sp.items()}
    bad["train"].append(bad["test_mendeley"][0])           # test 사람이 train에
    with pytest.raises(ValueError):
        ds.check_split_v2(bad)
    bad = {k: list(v) for k, v in sp.items()}
    bad["val"].append(mk("own2", "own2")[0])               # own2가 val에
    with pytest.raises(ValueError):
        ds.check_split_v2(bad)
    bad = {k: list(v) for k, v in sp.items()}
    bad["test_rehab"].append(mk("mendeley", "m999")[0])    # 소스가 다름
    with pytest.raises(ValueError):
        ds.check_split_v2(bad)
    bad = {k: list(v) for k, v in sp.items()}
    bad["test_ec3d"].append(mk("ec3d", "3")[0])            # EC3D 피험자 4가 아님
    with pytest.raises(ValueError):
        ds.check_split_v2(bad)


def test_check_split_v2는_val_구성을_검사한다():
    """val에는 EC3D 피험자 3과 Zenodo p03만(M5). 다른 분할에 없는 새 사람이라도 val에 들어가면 예외."""
    sp = ds.split_v2(v2_reps(), save_to=None)
    for src, sub in (("ec3d", "9"), ("zenodo", "p77")):
        bad = {k: list(v) for k, v in sp.items()}
        bad["val"].append(mk(src, sub)[0])
        with pytest.raises(ValueError, match="val에"):
            ds.check_split_v2(bad)


def test_check_split_v2_키가_다르면_예외():
    with pytest.raises(ValueError):
        ds.check_split_v2({"train": [], "val": []})


def test_build_arrays는_모름_칸을_그대로_Y에_넣는다():
    reps = mk("mendeley", "m001", n=1) + mk("zenodo", "p01", n=1, kind="shallow")
    X, Y, meta = ds.build_arrays(reps, train=False)
    assert Y["squat"].shape == (2, 5)
    assert Y["squat"][0].tolist() == [-1, -1, -1, -1, 0]
    assert Y["squat"][1].tolist() == [0, 1, 0, 0, 1]
    assert (Y["lunge"] == -1).all()


def test_v1_split은_그대로_동작():
    reps = mk("own", "own") + mk("ec3d", "4") + mk("ec3d", "1") + mk("zenodo", "p01") + mk("zenodo", "p02")
    sp = ds.split(reps)
    assert tuple(sp) == ds.SPLITS == ("train", "val", "test_ec3d", "test_own")


def test_label_counts는_양성_음성_모름을_센다():
    reps = mk("mendeley", "m001", n=2) + mk("zenodo", "p01", n=3, kind="kneeIn")
    c = ds.label_counts(reps)["squat"]
    assert c["n"] == 5
    assert c["anyError"] == {"pos": 3, "neg": 2, "unknown": 0}
    assert c["kneeIn"] == {"pos": 3, "neg": 0, "unknown": 2}


def test_metrics는_모름_칸을_뺀다():
    from wom_ml import metrics as mt
    y = np.array([[-1, 1], [-1, 0], [1, 1]])
    p = np.array([[1, 1], [1, 0], [1, 0]])
    pe = mt.per_error(y, p, ["a", "anyError"])
    assert pe["a"]["tp"] == 1 and pe["a"]["fp"] == 0          # -1인 두 행은 a에서 빠짐
    assert pe["anyError"]["tp"] == 1 and pe["anyError"]["fn"] == 1


def test_assert_not_test는_v2_평가_전용을_막는다(tmp_path):
    from wom_ml import train as tr
    js = tmp_path / "s.json"
    js.write_text(json.dumps({"seed": 0, "mendeley": {"test": ["m005"]}, "rehab": {"test": ["r5"]}}), encoding="utf8")
    ok = [{"source": "mendeley", "subject": "m001"}, {"source": "rehab", "subject": "r1"},
          {"source": "ec3d", "subject": "3"}, {"source": "zenodo", "subject": "p03"}]
    tr.assert_not_test(ok, "train", js)
    for bad in ({"source": "own2", "subject": "own2"}, {"source": "own", "subject": "own"},
                {"source": "mendeley", "subject": "m005"}, {"source": "rehab", "subject": "r5"},
                {"source": "ec3d", "subject": "4"}):
        with pytest.raises(ValueError):
            tr.assert_not_test(ok + [bad], "val", js)
    # 배정 파일이 없으면 source 규칙만(Mendeley·REHAB가 없을 때)
    tr.assert_not_test([{"source": "zenodo", "subject": "p01"}, {"source": "ec3d", "subject": "1"}],
                       "train", tmp_path / "없음.json")
    # Mendeley·REHAB 샘플이 있는데 배정 파일이 없으면 test 사람을 가려낼 수 없어 ValueError(M3)
    for src, sub in (("mendeley", "m001"), ("rehab", "r1")):
        with pytest.raises(ValueError, match="배정 파일"):
            tr.assert_not_test([{"source": src, "subject": sub}], "train", tmp_path / "없음.json")
    with pytest.raises(ValueError):
        tr.assert_not_test([{"source": "own2", "subject": "own2"}], "train", tmp_path / "없음.json")
