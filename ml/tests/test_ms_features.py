"""후보 1·2 각도 특징(features.py) 테스트. CPU, 작은 가짜 데이터만."""
import numpy as np
import pytest

from wom_ml import features as ft
from wom_ml import select_train as st
from wom_ml.skeleton import FLIP_PAIRS, H36M
from wom_ml.sources import ALL_HEAD_LABELS

T = 64
NOFILE = "__no_split_file__.json"
J = {n: i for i, n in enumerate(H36M)}

# 서 있는 기본 자세(x 오른쪽, y 아래). 무릎·팔꿈치 180도, 몸통 수직
_BASE = {"pelvis": (0, 0), "r_hip": (-.1, 0), "r_knee": (-.1, .5), "r_ankle": (-.1, 1.), "l_hip": (.1, 0),
         "l_knee": (.1, .5), "l_ankle": (.1, 1.), "spine": (0, -.25), "neck": (0, -.5), "nose": (0, -.6),
         "head": (0, -.7), "l_shoulder": (.15, -.5), "l_elbow": (.15, -.2), "l_wrist": (.15, .1),
         "r_shoulder": (-.15, -.5), "r_elbow": (-.15, -.2), "r_wrist": (-.15, .1)}


def _pose() -> np.ndarray:
    p = np.zeros((17, 3), np.float32)
    for n, (x, y) in _BASE.items():
        p[J[n]] = (x, y, 1.0)
    return p


def _seq(n=1, bend_l_knee=0.0, rng=None) -> np.ndarray:
    """(n,64,17,3). 프레임 t마다 왼 무릎을 앞(x 방향)으로 t/63*bend_l_knee 만큼 굽힌다(+작은 잡음)."""
    X = np.repeat(_pose()[None, None], n * T, axis=1).reshape(n, T, 17, 3).copy()
    X[:, :, J["l_knee"], 0] += np.linspace(0, bend_l_knee, T)[None]
    if rng is not None:
        X[..., :2] += rng.normal(0, 0.005, X[..., :2].shape).astype(np.float32)
    return X.astype(np.float32)


def _flip(X: np.ndarray) -> np.ndarray:
    """좌우 반전: x 부호를 바꾸고 좌우 짝 관절을 맞바꾼다."""
    Y = X.copy()
    Y[..., 0] *= -1
    for a, b in FLIP_PAIRS:
        Y[:, :, [a, b]] = Y[:, :, [b, a]]
    return Y


def _col(names, key):
    return names.index(key)


# ---------------------------------------------------------------- 브리프 테스트 3개
def test_feature_dim_fixed():
    rng = np.random.default_rng(0)
    a = ft.angle_features(_seq(3, 0.2, rng), "squat")
    b = ft.angle_features(_seq(7, 0.0, rng), "squat")
    assert a.shape == (3, ft.feature_dim()) and b.shape == (7, ft.feature_dim())
    assert len(ft.FEATURE_NAMES) == ft.feature_dim() == len(set(ft.FEATURE_NAMES))
    assert ft.angle_features(np.zeros((0, T, 17, 3), np.float32), "squat").shape == (0, ft.feature_dim())
    assert a.dtype == np.float32


def test_flip_swaps_lr_features():
    rng = np.random.default_rng(1)
    X = _seq(4, 0.25, rng)
    # 네 쌍(무릎·엉덩이·팔꿈치·어깨) 모두 좌우 비대칭을 준다
    X[:, :, J["l_hip"], 1] -= np.linspace(0, .1, T)[None]
    X[:, :, J["l_elbow"], 0] += np.linspace(0, .12, T)[None]
    X[:, :, J["l_shoulder"], 0] -= np.linspace(0, .08, T)[None]
    F, G = ft.angle_features(X, "squat"), ft.angle_features(_flip(X), "squat")
    names = ft.FEATURE_NAMES
    lr = [i for i, n in enumerate(names) if n.startswith("lrdiff_")]
    assert len(lr) == 4 and (np.abs(F[:, lr]) > 1e-3).all()      # 네 쌍 모두 0이 아니어야 부호 검증이 의미 있다
    assert np.allclose(G[:, lr], -F[:, lr], atol=1e-4)           # 좌우 차이는 부호만 바뀐다
    for i, n in enumerate(names):
        if n.startswith("l_") or n.startswith("r_"):              # 좌우 각도 시계열은 서로 바뀐다
            other = names.index(("r_" if n.startswith("l_") else "l_") + n[2:])
            assert np.allclose(G[:, i], F[:, other], atol=1e-4, equal_nan=True), n
        elif not n.startswith("lrdiff_"):                         # 몸통·비율은 그대로
            assert np.allclose(G[:, i], F[:, i], atol=1e-4, equal_nan=True), n


def test_all_invalid_gives_nan():
    X = _seq(2, 0.1)
    X[0, :, :, 2] = 0.0
    X[0, :, :, :2] = 0.0   # 전부 무효(전처리 규약: conf 0 관절은 좌표 0)
    F = ft.angle_features(X, "squat")
    assert np.isnan(F[0]).all()
    assert np.isfinite(F[1]).all()


# ---------------------------------------------------------------- 결정마다
def test_known_geometry_and_frame_dropping():
    F = ft.angle_features(_seq(1, 0.0), "squat")[0]
    n = ft.FEATURE_NAMES
    assert F[_col(n, "l_knee_min")] == pytest.approx(180, abs=1e-3)
    assert F[_col(n, "trunk_min")] == pytest.approx(0, abs=1e-3)
    assert F[_col(n, "ankle_hip_ratio_max")] == pytest.approx(1.0, abs=1e-4)   # 0.2/0.2
    assert F[_col(n, "knee_ankle_ratio_max")] == pytest.approx(1.0, abs=1e-4)
    assert F[_col(n, "wrist_shoulder_ratio_max")] == pytest.approx(1.0, abs=1e-4)
    assert F[_col(n, "l_knee_range")] == pytest.approx(0, abs=1e-3)
    assert F[_col(n, "l_elbow_min")] == pytest.approx(180, abs=1e-3)

    # 왼 무릎이 굽는 영상: 절반 프레임을 conf 0으로 무효화하면 그 프레임은 통계에서 빠진다
    X = _seq(1, 0.3)
    full = ft.angle_features(X, "squat")[0]
    Y = X.copy()
    Y[0, 32:, J["l_knee"], :] = 0.0   # 뒤쪽 32프레임의 왼 무릎 무효
    part = ft.angle_features(Y, "squat")[0]
    assert np.isfinite(part[_col(n, "l_knee_min")])
    assert part[_col(n, "l_knee_min")] > full[_col(n, "l_knee_min")] + 1.0   # 가장 굽은 구간이 빠졌다
    assert np.isnan(ft.angle_features(_all_but(X, "l_knee"), "squat")[0][_col(n, "l_knee_min")])


def test_extreme_moment_value_squat_signal_and_invalid():
    """squat 주 신호(pelvis_height)가 가장 큰 프레임 40의 값이 atext로 나온다. 그 프레임이 무효면 NaN(대체 없음)."""
    rng = np.random.default_rng(3)
    X = _seq(2, 0.0, rng)
    X[:, :, J["l_elbow"], 0] += np.linspace(0, .2, T)[None] ** 2      # 프레임마다 값이 다르게
    X[:, 40, J["pelvis"], 1] += 0.2                                   # 프레임 40이 가장 깊다
    X[:, 40, J["l_knee"], 0] += 0.3
    F = ft.angle_features(X, "squat")
    R = ft.angle_features(X[:, [40] * T], "squat")                    # 프레임 40만 64번 반복 = 그 프레임의 시계열 값
    n = ft.FEATURE_NAMES
    for s_ in ft.SERIES:
        assert np.allclose(F[:, _col(n, f"{s_}_atext")], R[:, _col(n, f"{s_}_min")], atol=1e-4, equal_nan=True), s_
    assert abs(F[0, _col(n, "l_knee_atext")] - F[0, _col(n, "l_knee_max")]) > 5   # 최솟값·최댓값이 아니라 그 순간 값
    Y = X.copy()
    Y[0, 40, J["l_knee"], :] = 0.0                                   # 극값 프레임의 왼 무릎만 무효
    G = ft.angle_features(Y, "squat")
    assert np.isnan(G[0, _col(n, "l_knee_atext")]) and np.isfinite(G[0, _col(n, "l_knee_min")])
    assert np.isfinite(G[1, _col(n, "l_knee_atext")])


def test_extreme_moment_none_signal_uses_middle_valid_frame():
    rng = np.random.default_rng(4)
    X = _seq(1, 0.0, rng)
    X[:, :, J["l_elbow"], 0] += np.linspace(0, .2, T)[None] ** 2
    n = ft.FEATURE_NAMES
    F = ft.angle_features(X, "plank")
    R = ft.angle_features(X[:, [32] * T], "plank")                    # 64프레임 모두 유효 → 가운데 = 32
    assert np.isclose(F[0, _col(n, "l_elbow_atext")], R[0, _col(n, "l_elbow_min")], atol=1e-4)
    Y = X.copy()
    Y[:, :10] = 0.0                                                  # 앞 10프레임 전부 무효 → 유효 54개, 가운데 = 10+27
    G = ft.angle_features(Y, "plank")
    R2 = ft.angle_features(Y[:, [37] * T], "plank")
    assert np.isclose(G[0, _col(n, "l_elbow_atext")], R2[0, _col(n, "l_elbow_min")], atol=1e-4)
    assert not np.isclose(G[0, _col(n, "l_elbow_atext")], F[0, _col(n, "l_elbow_atext")], atol=1e-3)


def test_feature_dim_independent_of_exercise():
    X = _seq(2, 0.1, np.random.default_rng(5))
    dims = {ex: ft.angle_features(X, ex).shape[1] for ex in ("squat", "plank", "curl", "fms_rotary", "bench")}
    assert set(dims.values()) == {ft.feature_dim()} and ft.feature_dim() == 88
    with pytest.raises(ValueError):
        ft.angle_features(X, "nope")


def _all_but(X, joint):
    Y = X.copy()
    Y[:, :, J[joint], :] = 0.0
    return Y


def test_velocity_uses_only_adjacent_valid_frames():
    X = _seq(1, 0.3)
    n = ft.FEATURE_NAMES
    v_full = ft.angle_features(X, "squat")[0][_col(n, "l_knee_maxvel")]
    Y = X.copy()
    Y[0, 1::2, J["l_knee"], :] = 0.0   # 짝수 프레임만 유효 → 인접한 유효 쌍이 없다
    assert np.isnan(ft.angle_features(Y, "squat")[0][_col(n, "l_knee_maxvel")])
    assert v_full > 0


def test_extremum_time_is_normalized():
    X = _seq(1, 0.3)  # 굽힘이 단조 증가: 최소 각도는 마지막 프레임, 최대는 첫 프레임
    n = ft.FEATURE_NAMES
    F = ft.angle_features(X, "squat")[0]
    assert F[_col(n, "l_knee_tmin")] == pytest.approx(1.0)
    assert F[_col(n, "l_knee_tmax")] == pytest.approx(0.0)


# ---------------------------------------------------------------- 모델
def _toy(n_per=24, seed=0, sources=("zenodo", "mendeley"), start=0, ex="squat"):
    """왼 무릎을 굽힌 정도가 오류 라벨(anyError)을 정한다. X, Y, meta."""
    rng = np.random.default_rng(seed)
    k = len(ALL_HEAD_LABELS[ex])
    n = n_per * len(sources)
    X = np.zeros((n, T, 17, 3), np.float32)
    Y = {e: np.full((n, len(c)), -1, np.int8) for e, c in ALL_HEAD_LABELS.items()}
    meta = []
    for i in range(n):
        bad = i % 2
        X[i] = _seq(1, 0.35 if bad else 0.02, rng)[0]
        lab = np.zeros(k, np.int8)
        lab[-1] = bad
        lab[0] = bad
        Y[ex][i] = lab
        meta.append({"source": sources[(i // 2) % len(sources)], "exercise": ex, "subject": f"p{start + i}",
                     "scorable": True})
    return X, Y, meta


def _cfg(**kw):
    return {"split_json": NOFILE, "allow_unfrozen_split": True, "lr_grid": (0.1, 1.0),
            "lgbm_grid": [{"num_leaves": 4, "learning_rate": 0.1, "n_estimators": 20}], **kw}


@pytest.mark.parametrize("kind", ["lr", "lgbm"])
def test_fit_feature_model_end_to_end_score_compatible(kind):
    if kind == "lgbm":
        pytest.importorskip("lightgbm")
    data = {"train": _toy(40, 0), "val": _toy(20, 1, start=1000)}
    res = ft.fit_feature_model(kind, data, _cfg(), 0)
    assert res["status"] == "ok" and res["kind"] == kind and res["exercises"] == ["squat"]
    probs = ft.predict_probs(res, data["val"])
    assert set(probs) == {"squat"} and probs["squat"].shape == (40, 5)
    out = st.score(probs, data["val"], res["thresholds"])         # Task 12 score가 그대로 받는다
    assert out["exercises"]["squat"]["any_auc"] > 0.95
    assert res["val_score"] > 0.95
    assert res["guard"] == "unfrozen_source_rules_only"
    assert res["threshold_rule"]["squat"]["anyError"] == "youden_source_balanced"
    assert res["feature_dim"] == ft.feature_dim()


def test_constant_column_when_no_positive():
    X, Y, meta = _toy(30, 0)
    Y["squat"][:, 1] = 0           # shallow: 양성 없음
    Y["squat"][:, 2] = 1           # feetWide: 음성 없음
    vX, vY, vm = _toy(20, 1, start=1000)
    res = ft.fit_feature_model("lr", {"train": (X, Y, meta), "val": (vX, vY, vm)}, _cfg(), 0)
    assert {"shallow", "feetWide"} <= set(res["constant_columns"]["squat"])   # (trunkLean·feetWide 등 라벨이 0뿐인 칸도 상수)
    assert "kneeIn" not in res["constant_columns"]["squat"] and "anyError" not in res["constant_columns"]["squat"]
    p = ft.predict_probs(res, (vX, vY, vm))["squat"]
    assert np.allclose(p[:, 1], 0.0) and np.allclose(p[:, 2], 1.0)


def test_lr_imputes_train_median_and_lgbm_takes_nan():
    X, Y, meta = _toy(30, 0)
    X[3, :, J["l_knee"]] = 0.0     # 한 행의 왼 무릎 전부 무효 → 그 행의 l_knee 특징이 NaN
    assert np.isnan(ft.angle_features(X[3:4], "squat")).any()
    data = {"train": (X, Y, meta), "val": _toy(20, 1, start=1000)}
    res = ft.fit_feature_model("lr", data, _cfg(), 0)
    p = ft.predict_probs(res, (X, Y, meta))["squat"]
    assert np.isfinite(p).all()
    pytest.importorskip("lightgbm")
    res2 = ft.fit_feature_model("lgbm", data, _cfg(), 0)
    assert np.isfinite(ft.predict_probs(res2, (X, Y, meta))["squat"]).all()


def test_config_selected_by_val_and_recorded():
    data = {"train": _toy(30, 0), "val": _toy(20, 1, start=1000)}
    res = ft.fit_feature_model("lr", data, _cfg(), 0)
    assert res["chosen"]["squat"] in ({"C": 0.1}, {"C": 1.0})
    assert set(res["val_auc_by_config"]["squat"]) == {'{"C": 0.1}', '{"C": 1.0}'}
    # 고른 설정이 val AUC 최대
    best = max(res["val_auc_by_config"]["squat"].values())
    assert res["val_by_exercise"]["squat"]["auc"] == pytest.approx(best)


def test_refit_without_val_needs_chosen_config():
    data = {"train": _toy(30, 0)}
    with pytest.raises(ValueError):
        ft.fit_feature_model("lr", data, _cfg(), 0)
    res = ft.fit_feature_model("lr", data, _cfg(chosen={"squat": {"C": 1.0}}), 0)
    assert res["thresholds"] is None and res["chosen"]["squat"] == {"C": 1.0}
    with pytest.raises(ValueError):   # val과 chosen을 함께 주면 거부
        ft.fit_feature_model("lr", {**data, "val": _toy(10, 1, start=1000)}, _cfg(chosen={"squat": {"C": 1.0}}), 0)


def test_guard_blocks_eval_only_and_requires_split_info():
    X, Y, meta = _toy(10, 0)
    meta[0]["source"] = "own"
    with pytest.raises(ValueError):
        ft.fit_feature_model("lr", {"train": (X, Y, meta), "val": _toy(10, 1, start=1000)}, _cfg(), 0)
    data = {"train": _toy(10, 0), "val": _toy(10, 1, start=1000)}
    with pytest.raises(ValueError):   # 분할 근거 없음(fail-closed)
        ft.fit_feature_model("lr", data, _cfg(allow_unfrozen_split=False), 0)
    # val에 test 사람이 있으면 거부(meta split 근거)
    for _, _, m in data.values():
        for r in m:
            r["split"] = "train"
    data["val"][2][0]["split"] = "test"
    with pytest.raises(ValueError):
        ft.fit_feature_model("lr", data, _cfg(allow_unfrozen_split=False), 0)


def test_sample_weight_length_checked_and_used():
    data = {"train": _toy(10, 0), "val": _toy(10, 1, start=1000)}
    with pytest.raises(ValueError):
        ft.fit_feature_model("lr", data, _cfg(), 0, sample_weight=np.ones(3))
    w = st.balance_source_weights_multi(data["train"], ["squat"])
    res = ft.fit_feature_model("lr", data, _cfg(), 0, sample_weight=w)
    assert res["sample_weight"] is True


def test_lgbm_skipped_without_dependency(monkeypatch):
    monkeypatch.setattr(ft, "_import_lightgbm", lambda: None)
    res = ft.fit_feature_model("lgbm", {"train": _toy(10, 0), "val": _toy(10, 1, start=1000)}, _cfg(), 0)
    assert res == {"status": "skipped_no_dep", "kind": "lgbm", "dependency": "lightgbm"}


def test_save_load_roundtrip(tmp_path):
    data = {"train": _toy(30, 0), "val": _toy(20, 1, start=1000)}
    for kind in ("lr", "lgbm"):
        if kind == "lgbm":
            pytest.importorskip("lightgbm")
        res = ft.fit_feature_model(kind, data, _cfg(), 0)
        ft.save(res, tmp_path / kind)
        back = ft.load(tmp_path / kind)
        a = ft.predict_probs(res, data["val"])["squat"]
        b = ft.predict_probs(back, data["val"])["squat"]
        assert np.allclose(a, b)
        assert back["thresholds"] == res["thresholds"] and back["chosen"] == res["chosen"]
        assert (tmp_path / kind / "info.json").is_file()


def test_unknown_kind_rejected():
    with pytest.raises(ValueError):
        ft.fit_feature_model("svm", {"train": _toy(4, 0)}, _cfg(), 0)


def test_fit_passes_each_exercise_to_features(monkeypatch):
    """운동마다 그 운동 키로 특징을 낸다(신호 None인 plank 포함)."""
    seen = []
    real = ft.angle_features

    def spy(X, exercise, *a, **k):
        seen.append(exercise)
        return real(X, exercise, *a, **k)

    monkeypatch.setattr(ft, "angle_features", spy)
    data = {"train": _toy(20, 0, ex="plank"), "val": _toy(10, 1, start=1000, ex="plank")}
    res = ft.fit_feature_model("lr", data, _cfg(), 0)
    ft.predict_probs(res, data["val"])
    assert res["exercises"] == ["plank"] and set(seen) == {"plank"}
