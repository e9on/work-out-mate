"""오류별 지표·규칙 판정 기준선 테스트 — 합성 데이터만(개인 녹화는 열지 않는다)."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

import test_dataset as td
from wom_ml import metrics as mt
from wom_ml.sources import own as own_src

REPO = Path(__file__).resolve().parents[2]
NAMES = ["kneeIn", "shallow"]


# ---------------------------------------------------------------- per_error
def test_per_error_hand_computed():
    # kneeIn: 정답 1 1 1 0 0 / 예측 1 1 0 1 0 -> tp2 fp1 fn1
    yt = np.array([[1, 0], [1, 0], [1, 0], [0, 0], [0, 1]])
    yp = np.array([[1, 0], [1, 0], [0, 0], [1, 0], [0, 1]])
    r = mt.per_error(yt, yp, NAMES)
    k = r["kneeIn"]
    assert (k["tp"], k["fp"], k["fn"]) == (2, 1, 1)
    assert k["precision"] == pytest.approx(2 / 3, abs=1e-3)
    assert k["recall"] == pytest.approx(2 / 3, abs=1e-3)
    assert k["f1"] == pytest.approx(2 / 3, abs=1e-3)
    s = r["shallow"]
    assert (s["tp"], s["fp"], s["fn"]) == (1, 0, 0) and s["f1"] == 1.0


def test_per_error_no_positives_no_division_by_zero():
    # 분모 0이면 0.0이 아니라 None(판단 불가)
    yt = np.zeros((4, 2), dtype=int)
    r = mt.per_error(yt, yt.copy(), NAMES)
    for n in NAMES:
        assert r[n]["precision"] is None and r[n]["recall"] is None and r[n]["f1"] is None
        assert r[n]["tp"] == r[n]["fp"] == r[n]["fn"] == 0


def test_per_error_ignores_masked_rows():
    yt = np.array([[1, 0], [-1, -1]])
    yp = np.array([[1, 0], [1, 1]])
    r = mt.per_error(yt, yp, NAMES)
    assert r["kneeIn"]["fp"] == 0 and r["shallow"]["fp"] == 0


def test_per_error_checks_shape():
    with pytest.raises(ValueError):
        mt.per_error(np.zeros((3, 2)), np.zeros((3, 2)), ["a"])


# ---------------------------------------------------------------- app_style
def test_app_style():
    # 오류 있는 반복 3개(1개 잡음, 1개는 다른 칸만 잡아 놓침, 1개 놓침), 오류 없는 반복 3개(1개 잘못 지적)
    yt = np.array([[1, 0], [0, 1], [1, 0], [0, 0], [0, 0], [0, 0]])
    yp = np.array([[1, 0], [1, 0], [0, 0], [0, 0], [0, 1], [0, 0]])
    a = mt.app_style(yt, yp, NAMES)
    assert a["errors_total"] == 3 and a["errors_caught"] == 1
    assert a["clean_total"] == 3 and a["clean_flagged"] == 1
    assert a["errors_caught_rate"] == pytest.approx(1 / 3)
    assert a["clean_flagged_rate"] == pytest.approx(1 / 3)


def test_app_style_empty_groups():
    a = mt.app_style(np.zeros((2, 2), dtype=int), np.zeros((2, 2), dtype=int), NAMES)
    assert a["errors_total"] == 0 and a["errors_caught_rate"] is None
    assert a["clean_total"] == 2 and a["clean_flagged_rate"] == 0.0


# ---------------------------------------------------------------- raw_sets(원본 프레임)
def test_raw_sets_matches_load_own_boundaries(tmp_path):
    td.write_own(tmp_path)
    reps = own_src.load_own(tmp_path)
    sets = own_src.raw_sets(tmp_path)
    assert [s["file"] for s in sets] == sorted({r.meta["file"] for r in reps}, key=[s["file"] for s in sets].index)
    n_raw = sum(len(s["reps"]) for s in sets)
    assert n_raw == len(reps) == 44
    assert "front.json" not in [s["file"] for s in sets]  # R7 제외도 같다
    lite = next(s for s in sets if s["file"] == "side.json")
    assert lite["kind"] == "mediapipe" and len(lite["frames"][0]["kps"]) == 33
    for r in lite["reps"]:
        assert r["startT"] <= r["bottomT"] <= r["endT"]
    vid = next(s for s in sets if s["kind"] == "halpe")
    assert len(vid["frames"][0]["kps"]) == 26 and any(f["kps"] is None for f in vid["frames"])
    json.dumps(sets)  # JSON으로 저장 가능


# ---------------------------------------------------------------- run_rules.ts
def synth_set(depth_knee_deg: float, n_stand=40):
    """Halpe26 합성 세트: 서 있다가 앉고 다시 서는 반복 하나. 다리는 정면, 무릎 각도만 조절."""
    frames = []
    T = 100  # ms 간격
    n = n_stand + 30 + n_stand
    for i in range(n):
        if i < n_stand or i >= n_stand + 30:
            deg = 175.0
        else:
            ph = (i - n_stand) / 29
            deg = 175 - (175 - depth_knee_deg) * np.sin(np.pi * ph)
        th = np.deg2rad(180 - deg)
        kps = [[0.0, 0.0, 0.0] for _ in range(26)]
        for side, x in ((11, 100.0), (12, 300.0)):
            hip, knee, ank = side, side + 2, side + 4
            kps[hip] = [x, 500.0, 0.9]
            kps[knee] = [x, 700.0, 0.9]
            kps[ank] = [x + 200 * np.sin(th), 700 + 200 * np.cos(th), 0.9]
        for j, p in ((20, 11), (21, 12), (24, 11), (25, 12)):
            kps[j] = [kps[p + 4][0], kps[p + 4][1] + 10, 0.9]
        frames.append({"t": i * T, "kps": kps})
    rep = {"index": 1, "startT": n_stand * T, "bottomT": (n_stand + 15) * T, "endT": (n_stand + 30) * T}
    return {"file": f"synth{int(depth_knee_deg)}", "kind": "halpe", "frames": frames, "reps": [rep]}


@pytest.mark.skipif(shutil.which("node") is None, reason="node 없음")
def test_run_rules_deep_vs_shallow(tmp_path):
    bundle = tmp_path / "run_rules.cjs"
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if npx is None:
        pytest.skip("npx 없음")
    subprocess.run([npx, "esbuild", str(REPO / "ml/rules/run_rules.ts"), "--bundle", "--platform=node",
                    f"--outfile={bundle}"], cwd=REPO, check=True, capture_output=True)
    inp, out = tmp_path / "in.json", tmp_path / "out.json"
    inp.write_text(json.dumps({"sets": [synth_set(80), synth_set(130)]}))
    subprocess.run(["node", str(bundle), str(inp), str(out)], check=True, capture_output=True)
    res = {s["file"]: s["reps"] for s in json.loads(out.read_text())["sets"]}
    deep, shallow = res["synth80"][0], res["synth130"][0]
    assert deep["shallow"] == 0 and deep["kneeIn"] == 0 and deep["skipped"] is None
    assert shallow["shallow"] == 1 and shallow["kneeIn"] == 0


# ---------------------------------------------------------------- rules_baseline 집계
def test_make_metrics_from_synthetic_output(tmp_path):
    import importlib.util
    spec = importlib.util.spec_from_file_location("rules_baseline", REPO / "ml/scripts/rules_baseline.py")
    rb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rb)
    td.write_own(tmp_path)
    reps = own_src.load_own(tmp_path)
    sets = {}
    for r in reps:  # 정답을 그대로 맞히는 가짜 출력 + 하나는 놓침 + 하나는 잘못 지적
        sets.setdefault(r.meta["file"], []).append(
            {"index": r.meta["index"], "kneeIn": r.labels["kneeIn"], "shallow": r.labels["shallow"], "skipped": None})
    first = sets["side.json"][0]
    first["kneeIn"] = 1  # 정상 반복을 잘못 지적
    out = {"sets": [{"file": f, "reps": v} for f, v in sets.items()]}
    m = rb.make_metrics(reps, out)
    assert m["n_reps"] == 44 and m["columns_with_rules"] == ["kneeIn", "shallow"]
    # Task 2: HEAD_LABELS에 anyError가 늘었지만 1차 기준선의 RULE_COLUMNS는 그대로라 규칙 없는 칸에 들어간다.
    assert set(m["columns_without_rules"]) == {"feetWide", "trunkLean", "anyError"}
    assert m["per_error"]["kneeIn"]["fp"] == 1 and m["per_error"]["kneeIn"]["fn"] == 0
    assert m["app_style"]["clean_flagged"] == 1
    out["sets"][0]["reps"].pop()
    with pytest.raises(ValueError):
        rb.make_metrics(reps, out)


def test_분모_0은_None_이고_0과_구분된다():
    yt = np.array([[1, 0], [1, 0]])
    yp = np.array([[0, 0], [0, 0]])  # 정답 양성이 있는데 하나도 못 잡음
    r = mt.per_error(yt, yp, NAMES)
    assert r["kneeIn"]["recall"] == 0.0 and r["kneeIn"]["precision"] is None and r["kneeIn"]["f1"] is None
    yp2 = np.array([[0, 0], [1, 0]])
    yt2 = np.array([[1, 0], [0, 0]])  # 지적은 했지만 틀림: precision 0, recall 0, f1 0.0
    r2 = mt.per_error(yt2, yp2, NAMES)
    assert r2["kneeIn"]["precision"] == 0.0 and r2["kneeIn"]["recall"] == 0.0 and r2["kneeIn"]["f1"] == 0.0
    a = mt.app_style(np.zeros((2, 2), dtype=int), np.zeros((2, 2), dtype=int), NAMES)
    assert a["errors_caught_rate"] is None and a["clean_flagged_rate"] == 0.0


def test_None을_쓰는_곳이_견딘다():
    from wom_ml import report as rp, train as tr
    assert rp.fmt_ms([None, None]) == "—" and rp.fmt_ms([None, 0.5]) == "0.50"
    s = tr._mean_std([None, 0.5, 1.0])
    assert s["mean"] == 0.75 and s["values"] == [None, 0.5, 1.0]
    assert tr._mean_std([None, None])["mean"] is None
    assert tr._fmt(None) == "n/a"


# ---------------------------------------------------------------- 2차: 행 일부 칸 -1, anyError 지표
def test_app_style_행_일부_칸이_모름이어도_알려진_칸으로_센다():
    names = ["kneeIn", "shallow", "anyError"]
    yt = np.array([[-1, -1, 1],    # Mendeley 나쁜 반복: anyError만 앎 → 오류 있는 반복
                   [-1, -1, 0],    # Mendeley 좋은 반복 → 오류 없는 반복
                   [-1, -1, 1],    # 놓침
                   [1, 0, 1],      # 전부 아는 반복: 잡음
                   [-1, -1, -1]])  # 다른 운동(전부 모름) → 뺀다
    yp = np.array([[0, 0, 1],
                   [1, 0, 0],      # 모르는 칸(kneeIn)만 지적 → 알려진 칸 기준으로 오지적 아님
                   [1, 0, 0],      # 모르는 칸만 지적 → 잡은 것 아님
                   [1, 0, 0],
                   [1, 1, 1]])
    a = mt.app_style(yt, yp, names)
    assert a["errors_total"] == 3 and a["errors_caught"] == 2
    assert a["clean_total"] == 1 and a["clean_flagged"] == 0


def test_app_style_예전_결과는_그대로():
    # 전부 아는 행만 있으면 1차와 같은 값(1차 표가 바뀌지 않는다)
    yt = np.array([[1, 0], [0, 1], [1, 0], [0, 0], [0, 0], [0, 0], [-1, -1]])
    yp = np.array([[1, 0], [1, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1]])
    a = mt.app_style(yt, yp, NAMES)
    assert (a["errors_total"], a["errors_caught"], a["clean_total"], a["clean_flagged"]) == (3, 1, 3, 1)


def test_any_error_손으로_계산한_값():
    y = np.array([1, 1, 0, 0, 0, -1])
    prob = np.array([0.9, 0.2, 0.3, 0.1, 0.8, 0.5])
    pred = (prob >= 0.5).astype(int)
    r = mt.any_error(y, prob, pred)
    assert r["n"] == 5 and r["n_pos"] == 2 and r["n_neg"] == 3
    assert r["tp"] == 1 and r["fp"] == 1 and r["fn"] == 1
    assert r["f1"] == pytest.approx(0.5)
    # AUC: 양성(0.9,0.2) vs 음성(0.3,0.1,0.8) 쌍 6개 중 0.9>0.3,0.1,0.8 / 0.2>0.1 → 4/6
    assert r["auc"] == pytest.approx(4 / 6)
    assert r["errors_caught"] == 1 and r["errors_caught_rate"] == pytest.approx(0.5)
    assert r["clean_flagged"] == 1 and r["clean_flagged_rate"] == pytest.approx(1 / 3)


def test_any_error_점수가_없거나_한쪽만_있으면_AUC_None():
    r = mt.any_error(np.array([1, 0]), None, np.array([1, 1]))
    assert r["auc"] is None and r["clean_flagged_rate"] == 1.0
    r2 = mt.any_error(np.array([0, 0]), np.array([0.1, 0.2]), np.array([0, 0]))
    assert r2["auc"] is None and r2["errors_caught_rate"] is None and r2["f1"] is None


def test_any_error_by_소스별():
    y = np.array([1, 0, 1, 0])
    pred = np.array([1, 0, 0, 1])
    r = mt.any_error_by(y, None, pred, ["mendeley", "mendeley", "rehab", "rehab"])
    assert set(r) == {"mendeley", "rehab"}
    assert r["mendeley"]["errors_caught"] == 1 and r["mendeley"]["clean_flagged"] == 0
    assert r["rehab"]["errors_caught"] == 0 and r["rehab"]["clean_flagged"] == 1
