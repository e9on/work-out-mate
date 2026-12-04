"""Task 9: 모델 선정 분할(final 먼저) 테스트. 가짜 Rep만 쓴다(실데이터 로딩 없음)."""
import json

import numpy as np
import pytest

from wom_ml.sources import Rep, binary_labels, make_labels
from wom_ml.split_ms import SPLITS_MS, check_split_ms, split_ms


def _rep(source, exercise, subject, labels, **meta):
    return Rep(source, exercise, subject, np.zeros((4, 17, 3)), labels, meta)


def _where(sp):
    """(source, subject) → 분할 집합."""
    w: dict[tuple[str, str], set[str]] = {}
    for k, rs in sp.items():
        for r in rs:
            w.setdefault((r.source, r.subject), set()).add(k)
    return w


def _ec3d():
    out = []
    for s in ("1", "2", "3", "4"):
        out += [_rep("ec3d", "squat", s, make_labels("squat")),
                _rep("ec3d", "squat", s, make_labels("squat", "kneeIn")),
                _rep("ec3d", "squat", s, make_labels("squat", "shallow")),
                _rep("ec3d", "plank", s, make_labels("plank", "archedBack"), seq_id=f"{s}_a")]
    return out


def _mendeley(n=20):
    """사람마다 7종 중 3종을 정상 1·오류 1씩 찍음."""
    out = []
    for i in range(n):
        for ex in ("pushup", "curl", "row"):
            out += [_rep("mendeley", ex, f"m{i:03d}", binary_labels(ex, 0)),
                    _rep("mendeley", ex, f"m{i:03d}", binary_labels(ex, 1))]
    return out


def _zenodo(n=10):
    """사람마다 정상·kneeIn. shallow·trunkLean은 일부 사람만."""
    out = []
    for i in range(n):
        p = f"p{i + 1:02d}"
        out += [_rep("zenodo", "squat", p, make_labels("squat")),
                _rep("zenodo", "squat", p, make_labels("squat", "kneeIn"))]
        if i < 4:
            out.append(_rep("zenodo", "squat", p, make_labels("squat", "shallow")))
        if i % 3 == 0:
            out.append(_rep("zenodo", "squat", p, make_labels("squat", "trunkLean")))
    return out


def _mydeadlift():
    out = []
    for i in range(7):
        s = f"dl_S{i + 1:02d}"
        out += [_rep("mydeadlift", "deadlift", s, make_labels("deadlift")),
                _rep("mydeadlift", "deadlift", s, make_labels("deadlift", "kneeForward")),
                _rep("mydeadlift", "deadlift", s, make_labels("deadlift", "roundBack"))]
    return out


def _physiovision(n=10):
    """원본(synthetic=False) 1개 + 증강(True) 2개 묶음. 마지막 묶음은 원본 없이 모름(None)만."""
    out = []
    for i in range(n):
        s = f"vid:{i:04d}"
        lab = make_labels("curl", "half") if i % 2 else make_labels("curl")
        out.append(_rep("physiovision", "curl", s, lab, synthetic=False, no_person=True))
        out += [_rep("physiovision", "curl", s, lab, synthetic=True, no_person=True) for _ in range(2)]
    out.append(_rep("physiovision", "curl", "vid:9999", make_labels("curl", "swing"), synthetic=None, no_person=True))
    return out


def _attn(n=6):
    return [_rep("attentiveskel", "squat", f"attn:{i}", make_labels("squat", "shallow"),
                 train_only=True, no_person=True) for i in range(n)]


def _own():
    return ([_rep("own", "squat", "me", make_labels("squat")) for _ in range(3)]
            + [_rep("own2", "squat", "me", make_labels("squat", "shallow")) for _ in range(2)])


def _all():
    return _ec3d() + _mendeley() + _zenodo() + _mydeadlift() + _physiovision() + _attn() + _own()


def test_person_in_one_split_across_exercises():
    sp = split_ms(_all(), save_to=None)
    assert set(sp) == set(SPLITS_MS)
    assert all(len(v) == 1 for v in _where(sp).values())
    assert sum(len(v) for v in sp.values()) == len(_all())
    check_split_ms(sp)


def test_mendeley_same_subject_across_exercises_same_split():
    sp = split_ms(_mendeley(), save_to=None)
    for k, rs in sp.items():
        subj = {r.subject for r in rs}
        for r in (r for kk, rr in sp.items() if kk != k for r in rr):
            assert r.subject not in subj
    # 20명 → final 3명(15%), 남은 17명 → val 3, test 3, train 11
    people = {k: {r.subject for r in rs} for k, rs in sp.items()}
    assert [len(people[k]) for k in ("final", "val", "test", "train")] == [3, 3, 3, 11]


def test_final_has_pos_and_neg_per_exercise(tmp_path):
    reps = _zenodo() + _mendeley() + _mydeadlift()
    out = tmp_path / "split.json"
    sp = split_ms(reps, save_to=out)
    js = json.loads(out.read_text(encoding="utf8"))
    assert js["unmet"] == {}
    fin = sp["final"]
    for src in ("zenodo", "mendeley", "mydeadlift"):
        for ex in {r.exercise for r in fin if r.source == src}:
            anys = {r.labels["anyError"] for r in fin if r.source == src and r.exercise == ex}
            assert {0, 1} <= anys, (src, ex)
    zen = [r for r in fin if r.source == "zenodo"]
    for kind in ("kneeIn", "shallow", "trunkLean"):  # feetWide는 양성이 없어 조건 아님
        assert any(r.labels[kind] == 1 for r in zen), kind
    dl = [r for r in fin if r.source == "mydeadlift"]
    assert any(r.labels["kneeForward"] == 1 for r in dl) and any(r.labels["roundBack"] == 1 for r in dl)


def test_final_constraints_report_unmet(tmp_path):
    # 5명 중 1명만 오류 반복, 나머지는 정상만 → final 1명에 정상·오류가 함께 있을 수 없음
    reps = [_rep("fms", "pushup", "s01", binary_labels("pushup", 1))]
    reps += [_rep("fms", "pushup", f"s{i:02d}", binary_labels("pushup", 0)) for i in range(2, 6)]
    out = tmp_path / "split.json"
    sp = split_ms(reps, save_to=out)
    js = json.loads(out.read_text(encoding="utf8"))
    assert js["unmet"]["fms"]  # 빠진 조건이 기록됨
    assert js["attempts"]["fms"] == 200
    assert len({r.subject for r in sp["final"]}) == 1
    check_split_ms(sp)


def test_ec3d_fixed_assignment():
    sp = split_ms(_ec3d(), save_to=None)
    got = {k: {r.subject for r in rs} for k, rs in sp.items() if rs}
    assert got == {"final": {"4"}, "val": {"3"}, "train": {"1", "2"}}


def test_train_only_never_evaluated():
    sp = split_ms(_all(), save_to=None)
    for k, rs in sp.items():
        if k != "train":
            assert not any(r.meta.get("train_only") for r in rs), k
    assert sum(r.source == "attentiveskel" for r in sp["train"]) == 6


def test_split_deterministic(tmp_path):
    a, b, c = tmp_path / "a.json", tmp_path / "b.json", tmp_path / "c.json"
    split_ms(_all(), seed=0, save_to=a)
    split_ms(_all(), seed=0, save_to=b)
    assert a.read_text(encoding="utf8") == b.read_text(encoding="utf8")
    js = json.loads(a.read_text(encoding="utf8"))
    for key in ("seed", "seeds_used", "attempts", "assign", "counts", "unmet"):
        assert key in js
    split_ms(_all(), seed=1, save_to=c)
    assert json.loads(c.read_text(encoding="utf8"))["seed"] == 1


# ---------------------------------------------------------------- 경계
def test_own_goes_to_own_tests():
    sp = split_ms(_own() + _zenodo(), save_to=None)
    assert {r.source for r in sp["test_own"]} == {"own"} and len(sp["test_own"]) == 3
    assert {r.source for r in sp["test_own2"]} == {"own2"} and len(sp["test_own2"]) == 2


def test_mydeadlift_counts():
    sp = split_ms(_mydeadlift(), save_to=None)
    n = {k: len({r.subject for r in rs}) for k, rs in sp.items()}
    assert (n["final"], n["val"], n["test"], n["train"]) == (1, 1, 1, 4)


def test_physiovision_bundle_together_and_scorable_final():
    sp = split_ms(_physiovision(), save_to=None)
    assert all(len(v) == 1 for v in _where(sp).values())
    # 원본 없는 묶음(채점 불가)은 final 후보가 아님
    assert "vid:9999" not in {r.subject for r in sp["final"]}
    fin_subj = {r.subject for r in sp["final"]}
    assert fin_subj and all(any(r.meta["synthetic"] is False for r in sp["final"] if r.subject == s)
                            for s in fin_subj)
    # 원본이 final이면 증강도 final
    for s in fin_subj:
        assert sum(r.subject == s for r in sp["final"]) == 3


def test_small_source_no_test():
    # 3명 → final 1명, 남은 2명 → val 1, train 1, test 없음
    reps = [_rep("rehab", "rehab_armVW", f"r{i}", binary_labels("rehab_armVW", b))
            for i in range(3) for b in (0, 1)]
    sp = split_ms(reps, save_to=None)
    n = {k: len({r.subject for r in rs}) for k, rs in sp.items()}
    assert (n["final"], n["val"], n["test"], n["train"]) == (1, 1, 0, 1)


def test_check_split_ms_rejects_contamination():
    sp = split_ms(_all(), save_to=None)
    bad = {k: list(v) for k, v in sp.items()}
    bad["train"].append(sp["final"][0])  # final 사람을 train에 섞음
    with pytest.raises(ValueError):
        check_split_ms(bad)
    bad = {k: list(v) for k, v in sp.items()}
    bad["val"].append(sp["test_own"][0])
    with pytest.raises(ValueError):
        check_split_ms(bad)
    bad = {k: list(v) for k, v in sp.items()}
    bad["final"].append(sp["train"][[r.source for r in sp["train"]].index("attentiveskel")])
    with pytest.raises(ValueError):
        check_split_ms(bad)
