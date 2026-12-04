"""모델 선정 공통 학습·평가(select_train) 테스트. CPU, 작은 가짜 데이터만."""
import json

import numpy as np
import pytest
import torch
from torch import nn

from wom_ml import metrics as mt
from wom_ml import select_train as st
from wom_ml import train as tr
from wom_ml.sources import ALL_HEAD_LABELS

torch.set_num_threads(min(4, torch.get_num_threads()))

T = 64
NOFILE = "__no_split_file__.json"  # 테스트는 실제 고정 분할 파일을 읽지 않는다


def _split(rows):
    """rows: [(exercise, labels(list, 칸 수), meta dict)] → (X, Y, meta). X[:,0,:k,1]에 라벨을 심는다."""
    n = len(rows)
    X = np.zeros((n, T, 17, 3), np.float32)
    Y = {ex: np.full((n, len(c)), -1, np.int8) for ex, c in ALL_HEAD_LABELS.items()}
    meta = []
    for i, (ex, lab, m) in enumerate(rows):
        Y[ex][i] = lab
        X[i, 0, :len(lab), 1] = lab
        meta.append({"source": "zenodo", "exercise": ex, "subject": f"p{i}", "scorable": True, **m})
    return X, Y, meta


def _lab(ex, any_err, kinds=None):
    k = len(ALL_HEAD_LABELS[ex])
    lab = [0] * (k - 1) if kinds is None else list(kinds)
    return lab + [any_err]


def _probs_for(split, ex, any_p, kind_p=0.0):
    """그 운동 행 순서대로 확률 (n_ex, k). any_p: 행마다 anyError 확률 목록."""
    k = len(ALL_HEAD_LABELS[ex])
    p = np.full((len(any_p), k), kind_p, np.float64)
    p[:, -1] = any_p
    return p


def _th(ex, any_th=0.5):
    return {c: (any_th if c == "anyError" else 0.5) for c in ALL_HEAD_LABELS[ex]}


# ---------------------------------------------------------------- 브리프 테스트 5개
def test_mean_auc_equal_weight_per_exercise():
    # 스쿼트 100행 AUC 1.0, 런지 10행 AUC 0.5 → 운동 평균 0.75(행 가중이면 0.95 근처)
    sq_y = [1] * 50 + [0] * 50
    lu_y = [1] * 5 + [0] * 5
    rows = [("squat", _lab("squat", a), {}) for a in sq_y] + [("lunge", _lab("lunge", a), {}) for a in lu_y]
    rows += [("deadlift", _lab("deadlift", 1), {}) for _ in range(4)]  # 양성만 → 평균에서 빠짐
    sp = _split(rows)
    probs = {"squat": _probs_for(sp, "squat", [0.9] * 50 + [0.1] * 50),
             "lunge": _probs_for(sp, "lunge", [0.5] * 10),
             "deadlift": _probs_for(sp, "deadlift", [0.7] * 4)}
    th = {ex: _th(ex) for ex in probs}
    res = st.score(probs, sp, th)
    assert res["exercises"]["squat"]["any_auc"] == pytest.approx(1.0)
    assert res["exercises"]["lunge"]["any_auc"] == pytest.approx(0.5)
    assert res["mean_any_auc"] == pytest.approx(0.75)
    assert res["mean_over"] == ["lunge", "squat"]
    assert "deadlift" in res["excluded_from_mean"]
    assert st.mean_over_exercises({"a": 1.0, "b": 0.5, "c": None}) == (pytest.approx(0.75), ["a", "b"], ["c"])


def test_unscorable_rows_ignored():
    y = [1] * 5 + [0] * 5
    rows = [("squat", _lab("squat", a), {}) for a in y]
    # 채점 불가 행: 정답과 반대 확률 → 섞이면 AUC가 떨어진다
    rows += [("squat", _lab("squat", a), {"scorable": False}) for a in [1] * 5 + [0] * 5]
    sp = _split(rows)
    p = _probs_for(sp, "squat", [0.9] * 5 + [0.1] * 5 + [0.0] * 5 + [1.0] * 5)
    res = st.score({"squat": p}, sp, {"squat": _th("squat")})
    r = res["exercises"]["squat"]
    assert r["any_auc"] == pytest.approx(1.0)
    assert r["n"] == 10 and r["n_pos"] == 5 and r["n_neg"] == 5
    assert r["normal_false_alarm_rate"] == pytest.approx(0.0)
    assert res["n_unscorable_dropped"] == 10


def test_plank_sequence_majority():
    # 시퀀스 A: 창 판정 [1,1,0](섞인 순서로 넣음) → 시퀀스 1, 바뀜 1회
    # 시퀀스 B: [0,1,0] → 시퀀스 0, 바뀜 2회
    rows = []
    for (seq, lab, start, p) in [("A", 1, 64, 0.8), ("A", 1, 0, 0.9), ("A", 1, 128, 0.2),
                                 ("B", 0, 0, 0.1), ("B", 0, 64, 0.7), ("B", 0, 128, 0.3)]:
        rows.append(("plank", _lab("plank", lab), {"source": "ec3d", "subject": "3", "seq_id": seq,
                                                   "win": (start, start + 64), "yaw": 0, "flip": False, "_p": p}))
    sp = _split(rows)
    p = _probs_for(sp, "plank", [r[2]["_p"] for r in rows])
    res = st.score({"plank": p}, sp, {"plank": _th("plank")})
    r = res["exercises"]["plank"]
    assert r["n"] == 6  # 조각 점수
    s = r["sequence"]
    assert s["n_sequences"] == 2
    assert s["flips_total"] == 3
    assert s["sequences_with_flip"] == 2
    assert s["any_error"]["tp"] == 1 and s["any_error"]["fp"] == 0  # A→1(정답 1), B→0(정답 0)
    assert s["any_error"]["recall"] == pytest.approx(1.0)
    assert s["normal_false_alarm_rate"] == pytest.approx(0.0)
    # 직접 함수: 다수결과 바뀜
    out = st.sequence_votes(np.array([1, 1, 0]), np.array([0.9, 0.8, 0.2]), 0.5)
    assert out == (1, 1)
    assert st.sequence_votes(np.array([1, 0]), np.array([0.9, 0.3]), 0.5) == (1, 1)  # 동수면 평균 확률 0.6 ≥ 0.5
    assert st.sequence_votes(np.array([1, 0]), np.array([0.6, 0.3]), 0.5) == (0, 1)  # 평균 0.45 < 0.5


def test_normal_false_alarm_rate():
    # 정상 10개 중 3개가 임계값 이상 → 0.3. 오류 행의 판정은 이 비율에 들어가지 않는다.
    y = [0] * 10 + [1] * 4
    rows = [("squat", _lab("squat", a), {}) for a in y]
    sp = _split(rows)
    p = _probs_for(sp, "squat", [0.9, 0.8, 0.7] + [0.1] * 7 + [0.9, 0.9, 0.1, 0.1])
    res = st.score({"squat": p}, sp, {"squat": _th("squat")})
    r = res["exercises"]["squat"]
    assert r["normal_false_alarm_rate"] == pytest.approx(0.3)
    assert r["recall"] == pytest.approx(0.5)
    assert r["by_source"]["zenodo"]["normal_false_alarm_rate"] == pytest.approx(0.3)


def test_bootstrap_ci_contains_point():
    rng = np.random.default_rng(1)
    groups, y, p = [], [], []
    for g in range(20):
        for _ in range(10):
            lab = int(rng.random() < 0.4)
            groups.append(("zenodo", f"p{g}"))
            y.append(lab)
            p.append(float(np.clip(0.3 * lab + rng.normal(0.4, 0.2), 0, 1)))
    y, p = np.array(y), np.array(p)
    point = mt.auc(y, p)
    lo, hi = st.bootstrap_ci(y, p, groups)
    assert lo <= point <= hi and lo < hi
    assert st.bootstrap_ci(y, p, groups) == (lo, hi)  # seed=0 고정 → 같은 값
    assert st.bootstrap_ci(y, p, groups, seed=1) != (lo, hi)


# ---------------------------------------------------------------- 부트스트랩 세부
def test_fast_auc_matches_metrics_with_ties():
    rng = np.random.default_rng(0)
    y = rng.integers(0, 2, 200)
    s = np.round(rng.random(200), 1)  # 동점 많이
    assert st._auc_fast(y, s) == pytest.approx(mt.auc(y, s))
    assert st._auc_fast(np.ones(3), np.ones(3)) is None


def test_bootstrap_resamples_people_not_rows():
    # 사람마다 행이 모두 같으면, 사람 단위 재표본은 사람별 행 수를 바꿔도(복제) 같은 구간을 낸다.
    rng = np.random.default_rng(2)
    labs = rng.integers(0, 2, 12)
    labs[:2] = [0, 1]
    sc = rng.random(12)
    g1 = [("s", str(i)) for i in range(12)]
    y2, p2, g2 = np.repeat(labs, 3), np.repeat(sc, 3), [("s", str(i)) for i in range(12) for _ in range(3)]
    assert st.bootstrap_ci(labs, sc, g1, n=200) == pytest.approx(st.bootstrap_ci(y2, p2, g2, n=200))


def test_bootstrap_mean_ci_joint_people():
    rng = np.random.default_rng(3)
    per = {}
    for ex in ("squat", "lunge"):
        y = rng.integers(0, 2, 60)
        p = np.clip(0.3 * y + rng.random(60) * 0.7, 0, 1)
        g = [("mendeley", f"p{i % 15}") for i in range(60)]  # 같은 사람이 두 운동에
        per[ex] = (y, p, g)
    point = np.mean([mt.auc(*per[ex][:2]) for ex in per])
    lo, hi = st.bootstrap_mean_auc_ci(per, n=300)
    assert lo <= point <= hi


# ---------------------------------------------------------------- score 세부
def test_score_model_path_equals_probs_path():
    y = [1, 0, 1, 0, 0, 1]
    rows = [("squat", _lab("squat", a, [a, 0, 0, 0]), {"view": "front" if i % 2 else "side",
                                                       "source": "mendeley" if i < 3 else "mohamad"})
            for i, a in enumerate(y)]
    sp = _split(rows)
    model = LabelModel()
    th = {"squat": _th("squat")}
    by_model = st.score(model, sp, th, {"device": "cpu"})
    probs = {"squat": tr.predict(model, sp[0], "squat", torch.device("cpu"))}
    by_probs = st.score(probs, sp, th)
    assert by_model == by_probs
    r = by_model["exercises"]["squat"]
    assert set(r["by_view"]) == {"mendeley/front", "mendeley/side", "mohamad/front", "mohamad/side"}
    assert r["by_source"]["mohamad"]["person_split"] is False
    assert r["by_source"]["mendeley"]["person_split"] is True
    assert set(r["kind_f1"]) == {"kneeIn", "shallow", "feetWide", "trunkLean"}
    assert r["kind_f1"]["kneeIn"] == pytest.approx(1.0)


def test_score_probs_aligned_to_full_split():
    rows = [("squat", _lab("squat", a), {}) for a in [1, 0]] + [("lunge", _lab("lunge", a), {}) for a in [1, 0]]
    sp = _split(rows)
    full = np.zeros((4, len(ALL_HEAD_LABELS["squat"])))
    full[:, -1] = [0.9, 0.1, 0.0, 0.0]  # 런지 행 값은 무시돼야 한다
    res = st.score({"squat": full}, sp, {"squat": _th("squat")})
    assert res["exercises"]["squat"]["any_auc"] == pytest.approx(1.0)
    with pytest.raises(ValueError):
        st.score({"squat": full[:3]}, sp, {"squat": _th("squat")})


# ---------------------------------------------------------------- 학습
class LabelModel(nn.Module):
    """X[:,0,:k,1]의 라벨을 로짓으로(±2). 학습 가능한 파라미터 하나."""

    def __init__(self):
        super().__init__()
        self.p = nn.Parameter(torch.zeros(1))

    def forward(self, x, exercise):
        k = len(ALL_HEAD_LABELS[exercise])
        return (x[:, 0, :k, 1] * 4 - 2) + self.p * 0


class RecordingModel(nn.Module):
    """학습 중 들어온 (운동, 배치 크기)를 기록한다."""

    def __init__(self):
        super().__init__()
        self.lin = nn.Linear(1, 1)
        self.log = []

    def forward(self, x, exercise):
        if self.training:
            self.log.append((exercise, len(x)))
        k = len(ALL_HEAD_LABELS[exercise])
        return self.lin(x[:, 0, :k, 1:2]).squeeze(-1)


def _cfg(**kw):
    return {"device": "cpu", "batch_size": 4, "lr": 1e-3, "weight_decay": 0.0, "max_epochs": 2, "patience": 5,
            "pos_weight": None, "split_json": NOFILE, "allow_unfrozen_split": True, **kw}


def _two_ex_data(n_sq=40, n_lu=8):
    tr_rows = [("squat", _lab("squat", i % 2), {}) for i in range(n_sq)]
    tr_rows += [("lunge", _lab("lunge", i % 2), {}) for i in range(n_lu)]
    va_rows = [("squat", _lab("squat", i % 2), {"subject": f"v{i}"}) for i in range(10)]
    va_rows += [("lunge", _lab("lunge", i % 2), {"subject": f"w{i}"}) for i in range(6)]
    return {"train": _split(tr_rows), "val": _split(va_rows)}


def test_fit_multi_interleaves_exercises(tmp_path):
    data = _two_ex_data(n_sq=40, n_lu=8)  # 스쿼트 10배치, 런지 2배치
    m = RecordingModel()
    info = st.fit_multi(m, data, _cfg(max_epochs=1), 0, tmp_path)
    log = m.log
    exs = [e for e, _ in log]
    assert exs.count("squat") == 10 and exs.count("lunge") == 2
    assert sum(b for e, b in log if e == "squat") == 40 and sum(b for e, b in log if e == "lunge") == 8
    # 첫 두 라운드에는 런지가 한 번씩 들어간다(번갈아 넣기)
    assert sorted(exs[:2]) == ["lunge", "squat"] and sorted(exs[2:4]) == ["lunge", "squat"]
    assert info["exercises"] == ["lunge", "squat"]  # 이름순
    # 운동 순서는 시드로 섞인다: 여러 시드에서 첫 운동이 다 같지는 않다
    firsts = set()
    for seed in range(6):
        m2 = RecordingModel()
        st.fit_multi(m2, data, _cfg(max_epochs=1), seed, tmp_path / str(seed))
        firsts.add(m2.log[0][0])
    assert firsts == {"lunge", "squat"}
    assert (tmp_path / "model.pt").exists()


class PhaseModel(nn.Module):
    """epoch 1: 스쿼트 완벽, 런지 상수(0.5). epoch 2: 스쿼트 X[:,0,0,2] 점수(AUC<1), 런지 완벽."""

    def __init__(self):
        super().__init__()
        self.p = nn.Parameter(torch.zeros(1))
        self.register_buffer("phase", torch.zeros((), dtype=torch.long))

    def train(self, mode=True):
        super().train(mode)
        if mode:
            self.phase += 1
        return self

    def forward(self, x, exercise):
        k = len(ALL_HEAD_LABELS[exercise])
        lab = x[:, 0, :k, 1]
        ph = self.phase.item()
        if exercise == "squat":
            out = lab * 4 - 2 if ph <= 1 else x[:, 0, 0:1, 2].expand(-1, k)
        elif exercise == "lunge":
            out = torch.zeros_like(lab) if ph <= 1 else lab * 4 - 2
        else:
            out = torch.zeros_like(lab)
        return out + self.p * 0


def test_fit_multi_selects_by_equal_weight_mean(tmp_path):
    rng = np.random.default_rng(0)
    va_sq_y = [i % 2 for i in range(100)]
    va_rows = [("squat", _lab("squat", a), {"subject": f"v{i}"}) for i, a in enumerate(va_sq_y)]
    va_rows += [("lunge", _lab("lunge", i % 2), {"subject": f"w{i}"}) for i in range(10)]
    # 채점 불가 런지 행: epoch 2 런지 완벽 판정과 반대 라벨처럼 보이게 → 섞이면 런지 AUC가 떨어진다
    va_rows += [("lunge", _lab("lunge", i % 2), {"subject": f"u{i}", "scorable": False}) for i in range(10)]
    va_rows += [("plank", _lab("plank", 0), {"subject": f"q{i}"}) for i in range(4)]  # 음성만 → 평균에서 빠짐
    val = _split(va_rows)
    noise = np.array([0.8 * a + rng.normal(0, 0.5) for a in va_sq_y])
    val[0][:100, 0, 0, 2] = noise
    for i in range(110, 120):  # 채점 불가 행의 심은 라벨을 뒤집는다(모델 출력만 반대)
        val[0][i, 0, 2, 1] = 1 - val[0][i, 0, 2, 1]
    sq_auc2 = mt.auc(np.array(va_sq_y), noise)
    assert 0.7 < sq_auc2 < 0.97
    tr_rows = [("squat", _lab("squat", i % 2), {}) for i in range(8)] + \
              [("lunge", _lab("lunge", i % 2), {}) for i in range(8)] + \
              [("plank", _lab("plank", i % 2), {}) for i in range(4)]
    data = {"train": _split(tr_rows), "val": val}
    m = PhaseModel()
    info = st.fit_multi(m, data, _cfg(max_epochs=2), 0, tmp_path)
    h = info["history"]
    assert h[0]["val_score"] == pytest.approx((1.0 + 0.5) / 2)
    assert h[1]["val_score"] == pytest.approx((sq_auc2 + 1.0) / 2)
    assert info["best_epoch"] == 2  # 행 가중(스쿼트 100행)이면 epoch 1을 골랐을 것
    assert info["val_score"] == pytest.approx((sq_auc2 + 1.0) / 2)
    assert info["val_excluded"] == {"plank": "one_class"}
    assert info["val_by_exercise"]["lunge"]["n"] == 10
    assert m.phase.item() == 2


def test_fit_multi_thresholds_balanced_youden(tmp_path):
    data = _two_ex_data()
    m = LabelModel()
    info = st.fit_multi(m, data, _cfg(max_epochs=1), 0, tmp_path)
    for ex in ("squat", "lunge"):
        X, y, meta = tr.select(data["val"], ex)
        p = tr.predict(m, X, ex, torch.device("cpu"))
        want = tr.tune_thresholds(y, p, ALL_HEAD_LABELS[ex], meta, guard=lambda *a: None)
        assert info["thresholds"][ex] == want
        assert info["threshold_rule"][ex]["anyError"] == "youden_source_balanced"
    # 런지 anyError: 라벨 그대로라 J=1이 되는 임계값(양성 확률 0.88, 음성 0.12 사이)
    assert 0.12 < info["thresholds"]["lunge"]["anyError"] < 0.88


def test_fit_multi_requires_val_or_epochs(tmp_path):
    data = _two_ex_data()
    with pytest.raises(ValueError):
        st.fit_multi(LabelModel(), {"train": data["train"]}, _cfg(), 0, tmp_path)
    info = st.fit_multi(LabelModel(), {"train": data["train"]}, _cfg(epochs=2), 0, tmp_path)
    assert info["best_epoch"] == 2 and info["thresholds"] is None and info["stopped_by"] == "fixed_epochs"


def test_fit_multi_sample_weight_length_checked(tmp_path):
    data = _two_ex_data()
    with pytest.raises(ValueError):
        st.fit_multi(LabelModel(), data, _cfg(), 0, tmp_path, sample_weight=np.ones(3))
    w = st.balance_source_weights_multi(data["train"], ["squat", "lunge"])
    assert w.shape == (48,) and np.all(w > 0)
    st.fit_multi(LabelModel(), data, _cfg(max_epochs=1), 0, tmp_path, sample_weight=w)


# ---------------------------------------------------------------- 오염 방지
def test_guard_blocks_eval_people(tmp_path):
    split_json = tmp_path / "split_ms.json"
    split_json.write_text(json.dumps({"assign": {"zenodo": {"train": ["p0"], "val": ["p1"], "test": ["p2"],
                                                            "final": ["p3"]}}}), encoding="utf8")
    ok = [{"source": "zenodo", "subject": "p0"}, {"source": "zenodo", "subject": "p1"}]
    st.assert_not_eval_ms(ok, "train", split_json)
    with pytest.raises(ValueError):
        st.assert_not_eval_ms([{"source": "zenodo", "subject": "p3"}], "train", split_json)  # final
    with pytest.raises(ValueError):
        st.assert_not_eval_ms([{"source": "zenodo", "subject": "p2"}], "train", split_json)  # test
    st.assert_not_eval_ms([{"source": "zenodo", "subject": "p2"}], "train", split_json, allow_test=True)  # refit
    with pytest.raises(ValueError):
        st.assert_not_eval_ms([{"source": "own", "subject": "x"}], "train", tmp_path / NOFILE)
    with pytest.raises(ValueError):
        st.assert_not_eval_ms([{"source": "ec3d", "subject": "4"}], "train", tmp_path / NOFILE)


def test_fit_multi_rejects_own_in_train(tmp_path):
    data = _two_ex_data()
    X, Y, meta = data["train"]
    meta = [dict(m) for m in meta]
    meta[0]["source"] = "own"
    with pytest.raises(ValueError):
        st.fit_multi(LabelModel(), {"train": (X, Y, meta), "val": data["val"]}, _cfg(), 0, tmp_path)


# ---------------------------------------------------------------- OOM
class OomModel(LabelModel):
    def __init__(self, limit):
        super().__init__()
        self.limit = limit

    def forward(self, x, exercise):
        if self.training and len(x) > self.limit:
            raise torch.OutOfMemoryError("가짜 OOM")
        return super().forward(x, exercise)


def test_fit_multi_oom_fallback(tmp_path):
    data = _two_ex_data()
    made = []

    def make():
        made.append(1)
        return OomModel(limit=2)

    model, info = st.fit_multi_oom(make, data, _cfg(batch_size=4, max_epochs=1), 0, tmp_path, fallback_batch=2)
    assert len(made) == 2 and info["batch_size"] == 2
    assert info["oom_retries"] == [{"from": 4, "to": 2}]
    with pytest.raises(torch.OutOfMemoryError):
        st.fit_multi_oom(lambda: OomModel(limit=1), data, _cfg(batch_size=4, max_epochs=1), 0, tmp_path,
                         fallback_batch=2)


# ---------------------------------------------------------------- 리뷰 수정(Important 1·2, Minor a·b·c)
def test_guard_fail_closed_without_split_info(tmp_path):
    meta = [{"source": "zenodo", "subject": "p0"}]
    with pytest.raises(ValueError):  # 고정 파일도 meta split도 없음 → 막는다
        st.assert_not_eval_ms(meta, "train", tmp_path / NOFILE)
    assert st.assert_not_eval_ms(meta, "train", tmp_path / NOFILE,
                                 allow_unfrozen=True) == "unfrozen_source_rules_only"
    # build_data_ms 출력처럼 모든 행에 split이 있으면 그것으로 검사
    assert st.assert_not_eval_ms([{"source": "zenodo", "subject": "p0", "split": "train"}], "train",
                                 tmp_path / NOFILE) == "meta_split"
    for bad in ("final", "test", "test_own", "test_own2"):
        with pytest.raises(ValueError):
            st.assert_not_eval_ms([{"source": "zenodo", "subject": "p0", "split": bad}], "train", tmp_path / NOFILE)
    assert st.assert_not_eval_ms([{"source": "zenodo", "subject": "p0", "split": "test"}], "train",
                                 tmp_path / NOFILE, allow_test=True) == "meta_split"
    with pytest.raises(ValueError):  # 일부 행만 split이 있으면 근거 부족
        st.assert_not_eval_ms([{"source": "zenodo", "subject": "p0", "split": "train"},
                               {"source": "zenodo", "subject": "p1"}], "train", tmp_path / NOFILE)
    # 분할 정보를 dict로 직접 받는 경로
    doc = {"assign": {"zenodo": {"train": ["p0"], "final": ["p9"]}}}
    assert st.assert_not_eval_ms(meta, "train", doc) == "people"
    with pytest.raises(ValueError):
        st.assert_not_eval_ms([{"source": "zenodo", "subject": "p9"}], "train", doc["assign"])


def test_fit_multi_fail_closed_and_records_guard(tmp_path):
    data = _two_ex_data()
    with pytest.raises(ValueError):
        st.fit_multi(LabelModel(), data, _cfg(allow_unfrozen_split=False), 0, tmp_path)
    info = st.fit_multi(LabelModel(), data, _cfg(max_epochs=1), 0, tmp_path)
    assert info["guard"] == "unfrozen_source_rules_only"
    # meta split이 있으면 옵션 없이 돈다
    tagged = {k: (X, Y, [{**m, "split": k} for m in meta]) for k, (X, Y, meta) in data.items()}
    info = st.fit_multi(LabelModel(), tagged, _cfg(max_epochs=1, allow_unfrozen_split=False), 0, tmp_path)
    assert info["guard"] == "meta_split"


def test_allow_test_people_requires_fixed_epochs_no_val(tmp_path):
    data = _two_ex_data()
    with pytest.raises(ValueError):  # val 경로 + test 사람 허용 금지
        st.fit_multi(LabelModel(), data, _cfg(allow_test_people=True), 0, tmp_path)
    with pytest.raises(ValueError):  # epochs 없이 금지
        st.fit_multi(LabelModel(), {"train": data["train"]}, _cfg(allow_test_people=True), 0, tmp_path)
    X, Y, meta = data["train"]
    refit = (X, Y, [{**m, "split": "test" if i % 2 else "train"} for i, m in enumerate(meta)])
    info = st.fit_multi(LabelModel(), {"train": refit}, _cfg(allow_test_people=True, epochs=1,
                                                             allow_unfrozen_split=False), 0, tmp_path)
    assert info["thresholds"] is None and info["guard"] == "meta_split"
    with pytest.raises(ValueError):  # 같은 데이터라도 refit 표시 없이는 test 사람을 막는다
        st.fit_multi(LabelModel(), {"train": refit}, _cfg(epochs=1, allow_unfrozen_split=False), 0, tmp_path)


def test_val_always_blocks_test_people(tmp_path):
    data = _two_ex_data()
    X, Y, meta = data["val"]
    tagged = {"train": (data["train"][0], data["train"][1], [{**m, "split": "train"} for m in data["train"][2]]),
              "val": (X, Y, [{**m, "split": "test"} for m in meta])}
    with pytest.raises(ValueError):
        st.fit_multi(LabelModel(), tagged, _cfg(allow_unfrozen_split=False), 0, tmp_path)


def test_epochs_with_val_rejected(tmp_path):
    with pytest.raises(ValueError):
        st.fit_multi(LabelModel(), _two_ex_data(), _cfg(epochs=2), 0, tmp_path)


def test_score_records_no_rows_exercise():
    rows = [("squat", _lab("squat", a), {}) for a in [1, 0]]
    rows += [("lunge", _lab("lunge", a), {"scorable": False}) for a in [1, 0]]  # 채점 가능 행 0
    rows += [("deadlift", _lab("deadlift", 1), {})]                               # 한 클래스
    sp = _split(rows)
    probs = {"squat": _probs_for(sp, "squat", [0.9, 0.1]), "lunge": _probs_for(sp, "lunge", [0.9, 0.1]),
             "deadlift": _probs_for(sp, "deadlift", [0.9])}
    res = st.score(probs, sp, {ex: _th(ex) for ex in probs})
    assert res["excluded_from_mean"] == {"deadlift": "one_class", "lunge": "no_rows"}
    assert "lunge" not in res["exercises"]
    # 모델 경로도 같다
    res2 = st.score(LabelModel(), sp, {ex: _th(ex) for ex in probs}, {"device": "cpu"})
    assert res2["excluded_from_mean"] == {"deadlift": "one_class", "lunge": "no_rows"}


def test_plank_seq_id_level_merges_views():
    # 같은 seq_id, 방향 2개: yaw 0 조각 [1,1,0], yaw 90 조각 [0,0,0] → 합치면 2/6 → 0(방향별로는 1과 0)
    rows = []
    for yaw, ps in ((0, [0.9, 0.8, 0.2]), (90, [0.1, 0.2, 0.3])):
        for k, p in enumerate(ps):
            rows.append(("plank", _lab("plank", 1), {"source": "ec3d", "subject": "3", "seq_id": "A",
                                                     "win": (64 * k, 64 * k + 64), "yaw": yaw, "flip": False,
                                                     "_p": p}))
    sp = _split(rows)
    p = _probs_for(sp, "plank", [r[2]["_p"] for r in rows])
    r = st.score({"plank": p}, sp, {"plank": _th("plank")})["exercises"]["plank"]
    assert r["sequence"]["n_sequences"] == 2 and r["sequence"]["any_error"]["tp"] == 1
    m = r["sequence_seq_id"]
    assert m["unit"] == "seq_id" and m["n_sequences"] == 1
    assert m["any_error"]["tp"] == 0 and m["any_error"]["fn"] == 1  # 2/6 → 0
    assert m["flips_total"] is None
