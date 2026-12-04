"""2차 학습 루프: val AUC 기준 epoch 선택, 칸별 임계값(val만), 특징 캐시 probe, sample_weight. 합성 데이터만."""
import numpy as np
import pytest
import torch
from torch import nn

from wom_ml import train as tr
from wom_ml.sources import HEAD_LABELS

torch.set_num_threads(min(4, torch.get_num_threads()))

HEADS = {ex: len(c) for ex, c in HEAD_LABELS.items()}
K = HEADS["squat"]
T = 64


def _split(X, Ysq, subject="p01", source="zenodo", split="train"):
    n = len(X)
    Y = {ex: np.full((n, k), -1, np.int8) for ex, k in HEADS.items()}
    Y["squat"][:] = Ysq
    meta = [{"source": source, "exercise": "squat", "subject": subject, "split": split} for _ in range(n)]
    return X.astype(np.float32), Y, meta


class ScriptedModel(nn.Module):
    """epoch마다 정해 둔 val 출력을 내는 가짜 모델. X[:,0,j,1]에 칸 j의 정답을 심어 둔다.

    1 epoch: 순서는 완벽(AUC 1)하지만 보정이 나빠 손실이 크다(양성 로짓 1.0, 음성 0.5).
    2 epoch: 모두 같은 로짓(-2.2, 양성 비율 10% 근처) → 손실은 낮지만 AUC 0.5, '아무것도 지적 안 함'.
    """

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
        k = HEADS[exercise]
        lab = x[:, 0, :k, 1]
        if self.phase.item() <= 1:
            out = torch.where(lab > 0.5, torch.tensor(1.0), torch.tensor(0.5))
        else:
            out = torch.full_like(lab, -2.2)
        return out + self.p * 0


def _scripted_data(n=40, seed=0):
    rng = np.random.default_rng(seed)
    y = (rng.random((n, K)) < 0.1).astype(np.int8)
    y[:4, :] = 1  # 칸마다 양성이 꼭 있게
    X = np.zeros((n, T, 17, 3), np.float32)
    X[:, 0, :K, 1] = y
    return X, y


CFG = {"exercise": "squat", "device": "cpu", "batch_size": 16, "lr": 1e-3, "weight_decay": 0.0,
       "max_epochs": 2, "patience": 5, "pos_weight": None}


def test_auc_select_avoids_flag_nothing_epoch(tmp_path):
    X, y = _scripted_data()
    train, val = _split(X, y), _split(X, y, subject="p03")
    info_loss = tr.fit(ScriptedModel(), train, val, {**CFG, "select": "loss"}, 0, tmp_path / "a")
    assert info_loss["best_epoch"] == 2  # 손실 기준이면 아무것도 지적 안 하는 epoch를 고른다
    m = ScriptedModel()
    info = tr.fit(m, train, val, {**CFG, "select": "auc"}, 0, tmp_path / "b")
    assert info["best_epoch"] == 1
    assert info["history"][0]["val_auc"] == pytest.approx(1.0)
    assert info["history"][1]["val_auc"] == pytest.approx(0.5)
    assert info["val_auc"] == pytest.approx(1.0)
    # 1 epoch 상태가 올라왔고, 그 임계값으로는 val 양성을 모두 잡는다
    assert m.phase.item() == 1
    res = tr.evaluate(m, val, CFG, thresholds=info["thresholds"])
    for c in HEAD_LABELS["squat"]:
        assert res["per_error"][c]["recall"] == pytest.approx(1.0)
        assert res["per_error"][c]["precision"] == pytest.approx(1.0)


def test_auc_select_tie_keeps_earlier_epoch(tmp_path):
    class Flat(ScriptedModel):
        def forward(self, x, exercise):
            lab = x[:, 0, :HEADS[exercise], 1]
            return torch.where(lab > 0.5, 1.0, 0.0) * self.phase.float() + self.p * 0  # 매 epoch AUC 1

    X, y = _scripted_data()
    info = tr.fit(Flat(), _split(X, y), _split(X, y, subject="p03"), {**CFG, "select": "auc"}, 0, tmp_path)
    assert info["best_epoch"] == 1


def test_bad_select_raises(tmp_path):
    X, y = _scripted_data()
    with pytest.raises(ValueError):
        tr.fit(ScriptedModel(), _split(X, y), _split(X, y, subject="p03"), {**CFG, "select": "f1"}, 0, tmp_path)


def test_mean_auc_ignores_unusable_columns_and_handles_ties():
    from sklearn.metrics import roc_auc_score

    p = np.array([[0.1, 0.5, 0.3], [0.4, 0.5, 0.3], [0.35, 0.5, 0.3], [0.8, 0.5, 0.3]])
    y = np.array([[0, 1, 0], [0, 0, 0], [1, -1, 0], [1, 1, -1]])
    want = np.mean([roc_auc_score(y[:, 0], p[:, 0]), 0.5])  # 칸 2는 양성이 없어 뺀다, 칸 1은 동점 → 0.5
    assert tr.mean_auc(y, p) == pytest.approx(want)
    assert tr.mean_auc(np.zeros((3, 2)), np.random.rand(3, 2)) is None


def test_tune_thresholds_best_f1_and_fallbacks():
    names = ["a", "b", "c"]
    p = np.array([[0.9, 0.2, 0.7], [0.8, 0.6, 0.1], [0.3, 0.4, 0.2], [0.2, 0.1, 0.9]])
    y = np.array([[1, 0, 0], [1, 0, 0], [0, 0, 0], [0, 0, -1]])
    meta = [{"source": "zenodo", "subject": "p03", "split": "val"}] * 4
    th = tr.tune_thresholds(y, p, names, meta)
    assert set(th) == set(names)
    assert 0.3 < th["a"] <= 0.8  # 0.8 이상을 양성으로 → F1 1
    assert th["b"] == 0.5 and th["c"] == 0.5  # 양성이 없는 칸은 0.5


def test_tune_thresholds_tie_prefers_near_half():
    # 후보: 0.05(최저값 아래, 전부 양성)·0.15·0.25·0.35(중점)·0.7(최고값 위).
    # 0.05와 0.35(마지막만 양성)의 F1이 둘 다 2/3 → 0.5에 더 가까운 0.35
    p = np.array([[0.1], [0.2], [0.3], [0.4]])
    y = np.array([[1], [0], [0], [1]])
    th = tr.tune_thresholds(y, p, ["a"], [{"source": "zenodo", "subject": "p03"}] * 4)
    assert th["a"] == pytest.approx(0.35)


def test_tune_thresholds_uses_midpoints_not_sample_values():
    """임계값이 val 샘플 확률에 딱 붙지 않는다(1e-6 계산 차이로 경계 샘플이 뒤집히지 않게)."""
    p = np.array([[0.9], [0.7], [0.6], [0.2]])
    y = np.array([[1], [1], [0], [0]])
    th = tr.tune_thresholds(y, p, ["a"], [{"source": "zenodo", "subject": "p03"}] * 4)["a"]
    assert th == pytest.approx(0.65)
    assert np.min(np.abs(p - th)) > 1e-3
    pred = lambda q: (q >= th).astype(int).ravel().tolist()  # noqa: E731
    assert pred(p) == pred(p + 1e-6) == pred(p - 1e-6) == [1, 1, 0, 0]


def test_threshold_candidates_cover_all_positive_and_all_negative():
    c = tr._threshold_candidates(np.array([0.2, 0.4, 0.4, 1.0]))
    assert c[0] < 0.2 and c[-1] > 1.0
    assert c[1:-1].tolist() == pytest.approx([0.3, 0.7])
    c0 = tr._threshold_candidates(np.array([0.0, 0.5]))
    assert c0[0] < 0.0


@pytest.mark.parametrize("bad", [{"source": "own", "subject": "x"}, {"source": "zenodo", "split": "test_ec3d"},
                                 {"source": "ec3d", "subject": "4"}, {"source": "own2", "subject": "y"}])
def test_thresholds_refuse_test_data(bad):
    with pytest.raises(ValueError):
        tr.tune_thresholds(np.array([[1], [0]]), np.array([[0.9], [0.1]]), ["a"], [bad, bad])


def test_train_model_reports_thresholds_and_loss_mode_keeps_half(tmp_path):
    X, y = _scripted_data()
    data = {"train": _split(X, y), "val": _split(X, y, subject="p03")}
    r = tr.train_model(ScriptedModel(), data, {**CFG, "select": "loss"}, 0, tmp_path / "l")
    assert r["thresholds"] == {c: 0.5 for c in HEAD_LABELS["squat"]} and r["legacy_threshold_v1"] == 0.5
    assert "threshold" not in r and tr.legacy_threshold(r) == 0.5
    assert tr.legacy_threshold({"threshold": 0.5}) == 0.5  # 예전 결과 파일 읽기 호환
    r2 = tr.train_model(ScriptedModel(), data, {**CFG, "select": "auc"}, 0, tmp_path / "a")
    assert set(r2["thresholds"]) == set(HEAD_LABELS["squat"])
    assert all(t != 0.5 for t in r2["thresholds"].values())
    assert r2["val"]["per_error"]["kneeIn"]["recall"] == pytest.approx(1.0)


def test_final_eval_uses_train_thresholds(tmp_path):
    import json

    X, y = _scripted_data()
    data = {"train": _split(X, y), "val": _split(X, y, subject="p03")}
    m = ScriptedModel()
    r = tr.train_model(m, data, {**CFG, "select": "auc"}, 0, tmp_path)
    test = _split(X, y, source="ec3d", subject="4", split="test_ec3d")
    path = tr.final_eval(m, {"test_ec3d": test, "test_own": None}, CFG, r, tmp_path)
    got = json.loads(path.read_text(encoding="utf8"))
    assert got["test_ec3d"]["per_error"]["kneeIn"]["recall"] == pytest.approx(1.0)
    # 임계값 0.5였다면 모든 샘플(로짓 0.5, 1.0 → 확률 > 0.5)을 지적해 precision이 낮았을 것
    assert got["test_ec3d"]["per_error"]["kneeIn"]["precision"] == pytest.approx(1.0)


def test_predict_with_thresholds_returns_labels():
    X, y = _scripted_data(8)
    m = ScriptedModel()
    m.phase.fill_(1)
    th = {c: 0.65 for c in HEAD_LABELS["squat"]}
    lab = tr.predict(m, X, "squat", "cpu", thresholds=th)
    assert lab.dtype == np.int8 and np.array_equal(lab, y)


# ---------------------------------------------------------------- sample_weight
def test_masked_bce_sample_weight():
    logits = torch.tensor([[0.0, 2.0], [1.0, -1.0]])
    y = torch.tensor([[1, 0], [0, -1]])
    w = torch.tensor([1.0, 0.0])
    assert torch.allclose(tr._masked_bce(logits, y, None, w), tr._masked_bce(logits[:1], y[:1]))
    assert torch.allclose(tr._masked_bce(logits, y, None, torch.ones(2)), tr._masked_bce(logits, y))


def test_fit_sample_weight_zero_rows_ignored(tmp_path):
    """가중치 0인 행은 학습에 영향이 없다(그 행 라벨을 뒤집어도 결과 같음)."""
    rng = np.random.default_rng(0)
    n = 12
    X = rng.normal(size=(n, T, 17, 3)).astype(np.float32)
    y = rng.integers(0, 2, (n, K)).astype(np.int8)
    w = np.ones(n, np.float32)
    w[:4] = 0
    y2 = y.copy()
    y2[:4] = 1 - y2[:4]

    from wom_ml.models.small import SmallGRU

    outs = []
    for yy in (y, y2):
        torch.manual_seed(0)
        m = SmallGRU(HEADS, hidden=8)
        tr.fit(m, _split(X, yy), None, {**CFG, "batch_size": 12, "fixed_epochs": {"squat": 2}}, 0, tmp_path,
               sample_weight=w)
        outs.append(torch.cat([p.detach().flatten() for p in m.parameters()]))
    assert torch.allclose(outs[0], outs[1], atol=1e-6)


def test_fit_sample_weight_wrong_length_raises(tmp_path):
    X, y = _scripted_data(10)
    with pytest.raises(ValueError):
        tr.fit(ScriptedModel(), _split(X, y), None, {**CFG, "fixed_epochs": {"squat": 1}}, 0, tmp_path,
               sample_weight=np.ones(3))


# ---------------------------------------------------------------- 특징 캐시 probe
def test_fit_with_feature_cache_matches_uncached(tmp_path):
    """캐시 위 머리 학습 = 캐시 없이 같은 학습(같은 시드). 몸통은 캐시 계산 때만 돈다."""
    from wom_ml.models.motionbert import MotionBertClassifier

    rng = np.random.default_rng(1)
    n = 6
    X = rng.uniform(-1, 1, (n, T, 17, 3)).astype(np.float32)
    y = rng.integers(0, 2, (n, K)).astype(np.int8)
    cfg = {**CFG, "batch_size": 3, "max_epochs": 2, "select": "auc", "pos_weight": "auto",
           "feature_cache_dir": tmp_path / "cache"}
    # 머리 파라미터 자체는 비교하지 않는다: 기울기가 0 근처인 파라미터는 AdamW가 1e-7 수준 차이(배치 크기에 따른
    # 부동소수 순서 차이)를 부호 차이로 키워 lr 크기만큼 벌어질 수 있다. 대신 epoch별 손실·고른 epoch를 비교한다.
    infos, calls = [], []
    for use in (False, True):
        torch.manual_seed(0)
        m = MotionBertClassifier(HEADS, weights=None, freeze="probe", head="joint_mlp")
        n_calls = [0]
        m.backbone.register_forward_hook(lambda *a: n_calls.__setitem__(0, n_calls[0] + 1))
        tr.set_seed(0)
        info = tr.fit(m, _split(X, y), _split(X, y, subject="p03"), {**cfg, "use_feature_cache": use}, 0,
                      tmp_path / str(use))
        assert info["feature_cache"] is use
        infos.append(info)
        calls.append(n_calls[0])
    a, b = infos
    assert a["best_epoch"] == b["best_epoch"]
    for ha, hb in zip(a["history"], b["history"]):
        for k in ("train_loss", "val_loss", "val_auc"):
            assert ha[k] == pytest.approx(hb[k], abs=1e-3), k
    assert calls[1] == 1  # 캐시: 몸통은 특징 계산 한 번(배치 하나)만
    assert calls[0] > 4   # 캐시 없음: 학습 배치마다 몸통을 돈다
    assert len(list((tmp_path / "cache").glob("*.npy"))) == 1  # train·val이 같은 배열 → 같은 키 하나


def test_feature_cache_requires_probe(tmp_path):
    from wom_ml.models.motionbert import MotionBertClassifier

    X, y = _scripted_data(4)
    m = MotionBertClassifier(HEADS, weights=None, freeze="full", head="joint_mlp")
    with pytest.raises(ValueError):
        tr.fit(m, _split(X, y), None, {**CFG, "fixed_epochs": {"squat": 1}, "use_feature_cache": True,
                                       "feature_cache_dir": tmp_path}, 0, tmp_path)


def test_bn_head_all_batches_skipped_raises(tmp_path):
    """BN 머리에서 train이 1개뿐이라 모든 배치를 건너뛰면 조용히 넘어가지 않고 ValueError."""
    from wom_ml.models.motionbert import MotionBertClassifier

    X, y = _scripted_data(4)
    m = MotionBertClassifier(HEADS, weights=None, freeze="probe", head="joint_mlp")
    with pytest.raises(ValueError, match="학습한 배치가 없음"):
        tr.fit(m, _split(X[:1], y[:1]), None, {**CFG, "fixed_epochs": {"squat": 1}, "use_feature_cache": True,
                                               "feature_cache_dir": tmp_path / "c"}, 0, tmp_path)


def test_select_fallback_recorded(tmp_path):
    X, y = _scripted_data()
    info = tr.fit(ScriptedModel(), _split(X, y), None, {**CFG, "select": "auc", "fixed_epochs": {"squat": 1}},
                  0, tmp_path / "a")
    assert info["select_fallback"] == "no_val" and info["thresholds"] == {c: 0.5 for c in HEAD_LABELS["squat"]}
    yv = np.zeros_like(y)  # val에 양성이 없음 → AUC 칸 없음 → 손실 기준
    info2 = tr.fit(ScriptedModel(), _split(X, y), _split(X, yv, subject="p03"), {**CFG, "select": "auc"}, 0,
                   tmp_path / "b")
    assert info2["select_fallback"] == "no_auc_columns" and info2["select_used"] == "loss"
    info3 = tr.fit(ScriptedModel(), _split(X, y), _split(X, y, subject="p03"), {**CFG, "select": "auc"}, 0,
                   tmp_path / "c")
    assert info3["select_fallback"] is None


def test_bn_head_skips_single_sample_batch(tmp_path):
    """BatchNorm 머리는 크기 1 배치에서 학습 오류가 나므로 마지막 1개 배치는 건너뛴다."""
    from wom_ml.models.motionbert import MotionBertClassifier

    rng = np.random.default_rng(2)
    X = rng.uniform(-1, 1, (5, T, 17, 3)).astype(np.float32)
    y = rng.integers(0, 2, (5, K)).astype(np.int8)
    m = MotionBertClassifier(HEADS, weights=None, freeze="probe", head="joint_mlp")
    info = tr.fit(m, _split(X, y), None, {**CFG, "batch_size": 4, "fixed_epochs": {"squat": 1},
                                          "use_feature_cache": True, "feature_cache_dir": tmp_path / "c"},
                  0, tmp_path)
    assert info["epochs_run"] == 1


# ---------------------------------------------------------------- 7.4절: anyError만 소스 균형 Youden J
def test_anyError_임계값은_소스_균형_Youden이고_종류_칸은_F1():
    # 소스 A: 양성 0.9·0.85·0.8, 음성 0.6 / 소스 B: 양성 0.4·0.4, 음성 0.1.
    # 후보 0.25: A J=0, B J=1 → 평균 0.5 / 0.7: A J=1, B J=0 → 0.5 / 0.5: 둘 다 0.
    # 동점 0.25·0.7 중 0.5에 가까운 0.7. 묶은 F1은 0.25(10/11)가 0.7(6/8)보다 높다.
    p_any = np.array([0.9, 0.85, 0.8, 0.6, 0.4, 0.4, 0.1])
    y_any = np.array([1, 1, 1, 0, 1, 1, 0])
    src = ["A", "A", "A", "A", "B", "B", "B"]
    names = ["k", "anyError"]
    y, p = np.stack([y_any, y_any], axis=1), np.stack([p_any, p_any], axis=1)
    meta = [{"source": s, "subject": "x"} for s in src]
    th = tr.tune_thresholds(y, p, names, meta)
    f1 = tr.tune_thresholds(y, p, names, meta, any_rule="f1")
    assert th["anyError"] == pytest.approx(0.7) and f1["anyError"] == pytest.approx(0.25)
    assert tr.balanced_youden(y_any, p_any, src, 0.7) == pytest.approx(0.5)
    assert th["k"] == pytest.approx(0.25) == f1["k"]  # 종류 칸은 F1 그대로


def test_youden은_전부_양성을_고르지_않는다():
    # 양성 80%: F1은 전부 양성(임계값 최저값 아래)을 고르고, Youden은 판별 지점을 고른다
    p = np.array([0.30, 0.32, 0.34, 0.36, 0.38, 0.40, 0.42, 0.44, 0.37, 0.41])
    y = np.array([1, 1, 1, 1, 1, 1, 1, 1, 0, 0])
    meta = [{"source": "s", "subject": "x"}] * 10
    f1 = tr.tune_thresholds(y[:, None], p[:, None], ["anyError"], meta, any_rule="f1")["anyError"]
    yd = tr.tune_thresholds(y[:, None], p[:, None], ["anyError"], meta)["anyError"]
    assert f1 < 0.2  # 전부 양성
    assert yd > 0.2
    assert tr.balanced_youden(y, p, ["s"] * 10, f1) == pytest.approx(0.0)


def test_youden_동점은_0점5에_가깝게_한쪽_소스만_있는_소스는_뺀다():
    p = np.array([0.1, 0.2, 0.8, 0.9, 0.95])
    y = np.array([0, 0, 1, 1, 1])
    src = ["a", "a", "a", "a", "only_pos"]  # only_pos는 음성이 없어 J 평균에서 뺀다
    th = tr.tune_thresholds(y[:, None], p[:, None], ["anyError"], [{"source": s} for s in src])["anyError"]
    assert th == pytest.approx(0.5)  # 0.2와 0.8의 중점(완벽 분리 구간 중 0.5에 가장 가까운 후보)


def test_fit은_F1_규칙_임계값도_기록(tmp_path):
    X, y = _scripted_data()
    data = {"train": _split(X, y), "val": _split(X, y, subject="p03")}
    r = tr.train_model(ScriptedModel(), data, {**CFG, "select": "auc"}, 0, tmp_path)
    info = r["train_info"]
    assert set(info["thresholds_f1"]) == set(r["thresholds"])
    assert info["threshold_rule"]["anyError"] == "youden_source_balanced"
