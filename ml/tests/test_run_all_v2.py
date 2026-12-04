"""2차 단계 실행(run_all --config experiments_v2.yaml), raw_lr, 규칙 v2 입력 시험.

합성 데이터와 작은 가짜 모델만 쓴다(실제 학습·개인 녹화 없음). node가 있으면 규칙 실행 경로도 돈다.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
import torch
import yaml
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import run_all as ra  # noqa: E402

from wom_ml import paths  # noqa: E402
from wom_ml import raw_lr  # noqa: E402
from wom_ml import rules_v2 as rv  # noqa: E402
from wom_ml import train as tr  # noqa: E402
from wom_ml.sources import HEAD_LABELS, Rep, binary_labels, make_labels  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
HEADS = {ex: len(c) for ex, c in HEAD_LABELS.items()}
T = 64
V2_CONFIG = paths.ML_ROOT / "configs" / "experiments_v2.yaml"
TESTS = ("test_ec3d", "test_own", "test_own2", "test_mendeley", "test_rehab")


# ---------------------------------------------------------------- 합성 데이터(2차 모양)
def _split(n_by_ex, source, subject, seed=0, binary=False, signal=False):
    """binary=True면 Mendeley·REHAB처럼 종류 칸 -1, anyError만 0/1. signal=True면 첫 좌표에 anyError 신호."""
    rng = np.random.default_rng(seed)
    xs, metas, rows = [], [], []
    for ex, n in n_by_ex.items():
        for i in range(n):
            y = rng.integers(0, 2, HEADS[ex]).astype(np.int8)
            y[-1] = int(y[:-1].max())  # anyError = 종류 칸 OR
            if binary:
                y[:-1] = -1
                y[-1] = i % 2
            x = rng.uniform(-1, 1, (T, 17, 3))
            if signal:
                x[:, 0, 0] += 3.0 * y[-1]
            xs.append(x)
            metas.append({"source": source, "exercise": ex, "subject": f"{subject}{i % 2}", "yaw": None})
            rows.append((ex, y))
    X = np.stack(xs).astype(np.float32)
    Y = {ex: np.full((len(xs), k), -1, np.int8) for ex, k in HEADS.items()}
    for i, (ex, y) in enumerate(rows):
        Y[ex][i] = y
    return X, Y, metas


def _cat(*parts):
    return (np.concatenate([p[0] for p in parts]), {ex: np.concatenate([p[1][ex] for p in parts]) for ex in HEADS},
            sum((p[2] for p in parts), []))


def _data():
    train = _cat(_split({"squat": 10}, "zenodo", "p0", seed=1, signal=True),
                 _split({"squat": 30}, "mendeley", "m", seed=2, binary=True, signal=True),
                 _split({"squat": 6, "lunge": 10, "plank": 10}, "ec3d", "1", seed=3, signal=True),
                 _split({"lunge": 8}, "rehab", "r", seed=4, binary=True, signal=True))
    val = _cat(_split({"squat": 6, "lunge": 6, "plank": 6}, "ec3d", "3", seed=5, signal=True),
               _split({"squat": 8}, "mendeley", "mv", seed=6, binary=True, signal=True))
    return {"train": train, "val": val,
            "test_ec3d": _split({"squat": 4, "lunge": 4, "plank": 4}, "ec3d", "4", seed=7),
            "test_own": _split({"squat": 6}, "own", "own", seed=8),
            "test_own2": _split({"squat": 4}, "own2", "own2", seed=9),
            "test_mendeley": _split({"squat": 6}, "mendeley", "mt", seed=10, binary=True),
            "test_rehab": _split({"squat": 4, "lunge": 4}, "rehab", "rt", seed=11, binary=True)}


# ---------------------------------------------------------------- 가짜 모델
class TinySmall(nn.Module):
    def __init__(self, heads):
        super().__init__()
        self.body = nn.Linear(51, 8)
        self.heads = nn.ModuleDict({ex: nn.Linear(8, n) for ex, n in heads.items()})

    def forward(self, x, ex):
        return self.heads[ex](torch.tanh(self.body(x.mean(1).reshape(len(x), -1))))


class TinyMB(TinySmall):
    def __init__(self, heads, freeze, head="joint_mlp"):
        super().__init__(heads)
        self.freeze, self.head = freeze, head
        self.load_report = {"missing": [], "unexpected": ["head.weight", "head.bias"]}
        for p in self.body.parameters():
            p.requires_grad = freeze != "probe"

    def param_groups(self, lr):
        g = [{"params": list(self.heads.parameters()), "lr": lr}]
        body = [p for p in self.body.parameters() if p.requires_grad]
        if body:
            g.append({"params": body, "lr": lr * (0.1 if self.freeze == "full" else 1.0)})
        return g


def _cfg(tmp_path, **stage_over):
    cfg = yaml.safe_load(V2_CONFIG.read_text(encoding="utf8"))
    cfg["seeds"] = [0, 1]
    cfg["device"] = "cpu"
    cfg["common"].update({"max_epochs": 3, "patience": 2})
    for st in ("mb2_probe", "mb2_full"):
        cfg["stages"][st].update({"max_epochs": 3, "patience": 2})
    w = tmp_path / "w.bin"
    w.write_bytes(b"fake")
    cfg["weights"] = str(w)
    for (st, k), v in stage_over.items():
        cfg["stages"][st][k] = v
    p = tmp_path / "exp_v2.yaml"
    p.write_text(yaml.safe_dump(cfg, allow_unicode=True), encoding="utf8")
    return p


@pytest.fixture
def fake(monkeypatch):
    data = _data()
    calls = {"train": [], "make": [], "rules": 0}
    monkeypatch.setattr(ra, "load_data_v2", lambda cfg: data)

    def make_model_v2(scfg, heads, weights):
        calls["make"].append((scfg["kind"], scfg.get("freeze"), scfg.get("head")))
        return TinySmall(heads) if scfg["kind"] == "small" else TinyMB(heads, scfg["freeze"], scfg.get("head"))

    monkeypatch.setattr(ra, "make_model_v2", make_model_v2)

    def run_rules_v2(runs, data, cfg):
        calls["rules"] += 1
        (runs / "rules").mkdir(parents=True, exist_ok=True)
        (runs / "rules" / "metrics.json").write_text("{}", encoding="utf8")

    monkeypatch.setattr(ra, "run_rules_v2", run_rules_v2)
    real = ra.tr.train_model

    def spy(model, tdata, tcfg, seed, out_dir, sample_weight=None):
        calls["train"].append({"model": model, "data": tdata, "cfg": dict(tcfg), "seed": seed, "out": Path(out_dir),
                               "sw": sample_weight,
                               "start": {k: v.detach().clone() for k, v in model.state_dict().items()}})
        if calls.get("oom") and tcfg["batch_size"] in calls["oom"]:
            calls["oom"].remove(tcfg["batch_size"])
            raise torch.OutOfMemoryError("가짜 OOM")
        tcfg = {**tcfg, "use_feature_cache": False}  # 가짜 모델엔 MotionBERT 몸통이 없다(기록만 확인)
        return real(model, tdata, tcfg, seed, out_dir, sample_weight=sample_weight)

    monkeypatch.setattr(ra.tr, "train_model", spy)
    return data, calls


def _run(tmp_path, cfg_path, stages, capsys=None, extra=()):
    code = ra.main(["--config", str(cfg_path), "--runs", str(tmp_path / "runs"), "--stages", *stages, *extra])
    out = capsys.readouterr().out if capsys else ""
    return code, out


# ---------------------------------------------------------------- 설정·dry-run
def test_v2_설정을_읽고_dry_run은_아무것도_만들지_않는다(tmp_path, capsys):
    code = ra.main(["--config", str(V2_CONFIG), "--runs", str(tmp_path / "runs"), "--dry-run"])
    out = capsys.readouterr().out
    assert code == 0
    for st in ra.STAGES_V2:
        assert f"[{st}]" in out
    assert "학습: train" in out and "val AUC" in out and "소스 균형" in out
    assert "mb2_probe/seed<k>" in out  # full은 probe에서 시작
    assert not (tmp_path / "runs").exists()


def test_v2_계획은_test로_학습·선택하지_않는다():
    cfg = ra.load_config(V2_CONFIG)
    assert cfg["version"] == 2
    plan = ra.plan_v2(cfg)
    assert [p["stage"] for p in plan] == list(ra.STAGES_V2)
    by = {p["stage"]: p for p in plan}
    assert by["rules"]["exercises"][0]["eval"] == ["test_own", "test_own2", "test_mendeley", "test_rehab"]
    for p in plan:
        if p["kind"] == "rules":
            continue
        assert [e["exercise"] for e in p["exercises"]] == ["squat", "lunge", "plank"]
        for e in p["exercises"]:
            assert e["train"] == "train" and e["select"] == "val_auc"
            assert e["balance_sources"] is True
            assert e["eval"] == ["val", *TESTS]
    assert by["mb2_full"]["init_from"] == "mb2_probe"
    assert by["raw_lr"]["seeds"] == [0]  # 결정적이라 시드 하나


def test_v2_설정값은_브리프와_같다():
    cfg = ra.load_config(V2_CONFIG)
    p, f = cfg["stages"]["mb2_probe"], cfg["stages"]["mb2_full"]
    assert (p["freeze"], p["head"], p["use_feature_cache"], p["lr"], p["max_epochs"], p["patience"]) == \
        ("probe", "joint_mlp", True, 1e-3, 200, 20)
    assert (f["freeze"], f["head"], f["lr"], f["body_lr_ratio"], f["batch_size"], f["max_epochs"], f["patience"]) == \
        ("full", "joint_mlp", 1e-4, 0.1, 12, 60, 10)
    assert f["oom_fallback_batch"] == 8
    assert cfg["stages"]["raw_lr"]["C_grid"] == [0.01, 0.1, 1.0]
    for st in ("small", "raw_lr", "mb2_probe", "mb2_full"):
        assert cfg["stages"][st]["balance_sources"] is True


@pytest.mark.parametrize("stage,key,value", [
    ("small", "train_split", "test_own"),
    ("small", "select_split", "test_mendeley"),
    ("mb2_full", "batch_size", 32),
    ("mb2_full", "body_lr_ratio", None),
    ("mb2_full", "init_from", "mb2_full"),
    ("mb2_probe", "head", "whatever"),
    ("raw_lr", "C_grid", []),
    ("small", "exercises", ["squat", "pushup"]),
])
def test_v2_validate_거부(stage, key, value):
    cfg = yaml.safe_load(V2_CONFIG.read_text(encoding="utf8"))
    if value is None:
        cfg["stages"][stage].pop(key)
    else:
        cfg["stages"][stage][key] = value
    with pytest.raises(ValueError):
        ra.validate_v2(cfg)


def test_v2_단계_목록이_다르면_거부():
    cfg = yaml.safe_load(V2_CONFIG.read_text(encoding="utf8"))
    cfg["stages"]["mb_partial"] = {"kind": "mb"}
    with pytest.raises(ValueError):
        ra.validate_v2(cfg)


def test_smoke는_epoch를_줄이고_별도_폴더에_쓴다():
    cfg = ra.load_config(V2_CONFIG)
    sm = ra.apply_smoke(cfg)
    for st in ("small", "mb2_probe", "mb2_full"):
        assert ra.train_cfg_v2(sm, sm["stages"][st], "squat")["max_epochs"] == cfg["smoke"]["max_epochs"]
    assert ra.train_cfg_v2(cfg, cfg["stages"]["mb2_probe"], "squat")["max_epochs"] == 200  # 원본은 그대로
    assert ra.resolve_runs(cfg, None, smoke=True) == paths.ML_ROOT / "runs" / "v2_smoke"
    assert ra.resolve_runs(cfg, None, smoke=False) == paths.ML_ROOT / "runs" / "v2"


# ---------------------------------------------------------------- 소스 균형 가중치
def test_소스_균형_가중치는_소스별_합이_같고_평균_1():
    data = _data()
    w = tr.balance_source_weights(data["train"], "squat")
    meta = data["train"][2]
    rows = (data["train"][1]["squat"] >= 0).any(axis=1)
    assert (w[~rows] == 0).all()
    tot = {}
    for i in np.flatnonzero(rows):
        tot[meta[i]["source"]] = tot.get(meta[i]["source"], 0.0) + w[i]
    assert set(tot) == {"zenodo", "mendeley", "ec3d"}
    vals = list(tot.values())
    assert max(vals) == pytest.approx(min(vals))
    assert w[rows].mean() == pytest.approx(1.0)


# ---------------------------------------------------------------- 실행(가짜)
def test_v2_학습은_train·val만_보고_test는_파일에만(tmp_path, fake, capsys):
    data, calls = fake
    code, out = _run(tmp_path, _cfg(tmp_path), ["small", "mb2_probe", "mb2_full"], capsys)
    assert code == 0
    assert calls["train"]
    for c in calls["train"]:
        assert set(c["data"]) == {"train", "val"}
        assert c["data"]["train"] is data["train"] and c["data"]["val"] is data["val"]
        assert c["cfg"]["select"] == "auc"
        ex = c["out"].name
        assert c["sw"] is not None and np.allclose(c["sw"], tr.balance_source_weights(data["train"], ex))
    for t in TESTS:
        assert t not in out  # 터미널에 test 이름조차 안 나온다(R15)
    runs = tmp_path / "runs"
    m = json.loads((runs / "small" / "seed0" / "squat" / "metrics.json").read_text(encoding="utf8"))
    for t in TESTS:
        assert t in m
    assert m["test_mendeley"]["any_error"]["n"] == 6
    assert m["test_mendeley"]["app_style"]["errors_total"] + m["test_mendeley"]["app_style"]["clean_total"] == 6
    assert "auc" in m["test_mendeley"]["any_error"]
    s = json.loads((runs / "small" / "summary.json").read_text(encoding="utf8"))
    assert set(s) == {"squat", "lunge", "plank"}
    assert "any_error.auc" in s["squat"]["test_mendeley"]


def test_v2_probe는_관절_MLP·캐시·머리만_full은_운동마다_probe에서(tmp_path, fake, capsys):
    data, calls = fake
    code, _ = _run(tmp_path, _cfg(tmp_path), ["mb2_probe", "mb2_full"], capsys)
    assert code == 0
    runs = tmp_path / "runs"
    assert ("mb", "probe", "joint_mlp") in calls["make"] and ("mb", "full", "joint_mlp") in calls["make"]
    by = {(c["out"].parts[-3], c["seed"], c["out"].name): c for c in calls["train"]}
    for seed in (0, 1):
        p = by[("mb2_probe", seed, "squat")]
        assert p["cfg"]["use_feature_cache"] is True and p["cfg"]["head"] == "joint_mlp"
        groups = p["cfg"]["param_groups"](p["model"])
        assert {id(q) for g in groups for q in g["params"]} == {id(q) for q in p["model"].heads["squat"].parameters()}
        ck = torch.load(runs / "mb2_probe" / f"seed{seed}" / "plank" / "model.pt", weights_only=True)
        models = set()
        for ex in ("squat", "lunge", "plank"):
            c = by[("mb2_full", seed, ex)]
            assert all(torch.equal(c["start"][k], ck[k]) for k in ck), f"full {ex}가 probe 체크포인트에서 시작 안 함"
            lrs = sorted(g["lr"] for g in c["cfg"]["param_groups"](c["model"]))
            assert lrs == pytest.approx([1e-5, 1e-4])
            assert c["cfg"]["batch_size"] == 12 and c["cfg"].get("use_feature_cache") is False
            models.add(id(c["model"]))
        assert len(models) == 3  # 운동마다 새 모델
        m = json.loads((runs / "mb2_full" / f"seed{seed}" / "metrics.json").read_text(encoding="utf8"))
        assert m["init_from"].replace("\\", "/").endswith(f"mb2_probe/seed{seed}/plank/model.pt")
        assert m["pretrained"]["loaded"] is True and m["head"] == "joint_mlp"
        assert m["exercises"]["squat"]["train_info"]["select_used"] == "auc"


def test_v2_full_OOM이면_배치_8로_다시_하고_기록(tmp_path, fake, capsys):
    data, calls = fake
    calls["oom"] = [12]
    code, out = _run(tmp_path, _cfg(tmp_path), ["mb2_probe", "mb2_full"], capsys, extra=["--seeds", "0"])
    assert code == 0
    m = json.loads((tmp_path / "runs" / "mb2_full" / "seed0" / "metrics.json").read_text(encoding="utf8"))
    assert m["oom_retries"] == [{"exercise": "squat", "from": 12, "to": 8}]
    assert m["batch_size"] == 8
    assert [c["cfg"]["batch_size"] for c in calls["train"] if c["out"].parts[-3] == "mb2_full"] == [12, 8, 8, 8]
    assert "OOM" in out


def test_v2_끝난_단계는_건너뛰고_raw_lr은_시드_하나(tmp_path, fake, capsys):
    data, calls = fake
    cfg = _cfg(tmp_path)
    code, _ = _run(tmp_path, cfg, ["rules", "raw_lr"], capsys)
    assert code == 0 and calls["rules"] == 1
    runs = tmp_path / "runs"
    assert (runs / "raw_lr" / "seed0" / "done.json").exists() and not (runs / "raw_lr" / "seed1").exists()
    m = json.loads((runs / "raw_lr" / "seed0" / "squat" / "metrics.json").read_text(encoding="utf8"))
    assert m["train_info"]["C"] in (0.01, 0.1, 1.0) and m["train_info"]["select"] == "auc"
    assert m["train_info"]["sample_weight"] is True
    for t in TESTS:
        assert t in m
    code, out = _run(tmp_path, cfg, ["rules", "raw_lr"], capsys)
    assert calls["rules"] == 1 and out.count("건너뜀") >= 2
    st = json.loads((runs / "run_all_status.json").read_text(encoding="utf8"))
    assert st["raw_lr"]["status"] == "done" and st["rules"]["status"] == "done"


# ---------------------------------------------------------------- raw_lr
def test_raw_lr은_val_AUC로_C를_고르고_임계값은_val에서(tmp_path):
    data = _data()
    sw = tr.balance_source_weights(data["train"], "squat")
    r = raw_lr.train_model({"train": data["train"], "val": data["val"]},
                           {"exercise": "squat", "C_grid": [0.01, 0.1, 1.0], "max_iter": 500}, 0, tmp_path / "sq",
                           sample_weight=sw)
    info = r["train_info"]
    assert set(info["val_auc_by_C"]) == {"0.01", "0.1", "1.0"}
    best = max(info["val_auc_by_C"].items(), key=lambda kv: (kv[1], -float(kv[0])))
    assert info["C"] == float(best[0])
    assert r["val"]["any_error"]["auc"] > 0.9  # anyError에만 신호를 넣은 합성 데이터(종류 칸은 무작위)
    assert set(r["thresholds"]) == set(HEAD_LABELS["squat"])
    assert (tmp_path / "sq" / "val_metrics.json").exists()
    path = raw_lr.final_eval({k: data[k] for k in TESTS}, r, tmp_path / "sq")
    m = json.loads(path.read_text(encoding="utf8"))
    assert m["test_mendeley"]["any_error"]["auc"] is not None
    assert m["test_ec3d"]["n"] == 4


def test_raw_lr은_test_샘플이_섞이면_거부(tmp_path):
    data = _data()
    X, Y, meta = data["train"]
    bad = (X, Y, [dict(m, source="own") if i == 0 else m for i, m in enumerate(meta)])
    with pytest.raises(ValueError):
        raw_lr.train_model({"train": bad, "val": data["val"]}, {"exercise": "squat"}, 0, tmp_path / "x")


def test_raw_lr_한_클래스뿐인_칸은_상수(tmp_path):
    data = _data()
    X, Y, meta = data["train"]
    Y = {k: v.copy() for k, v in Y.items()}
    col = HEAD_LABELS["squat"].index("feetWide")
    Y["squat"][Y["squat"][:, col] >= 0, col] = 0
    r = raw_lr.train_model({"train": (X, Y, meta), "val": data["val"]}, {"exercise": "squat", "C_grid": [0.1]}, 0,
                           tmp_path / "c")
    assert r["train_info"]["constant_columns"] == ["feetWide"]


# ---------------------------------------------------------------- 규칙 v2 입력
def _halpe_doc(n_reps=2, fps=15.0):
    """골반이 내려갔다 올라오는 스쿼트 n번(Mendeley 포즈 JSON 모양)."""
    frames = []
    seq = []
    for _ in range(n_reps):
        seq += [0.0] * 10 + list(np.linspace(0, 1, 8)) + list(np.linspace(1, 0, 8))
    seq += [0.0] * 10
    for i, d in enumerate(seq):
        k = np.full((26, 2), 50.0)
        dy = 80.0 * d
        phi = np.radians(80 * d)
        for h, kn, an, x in ((11, 13, 15, 90.0), (12, 14, 16, 110.0)):
            k[h] = (x, 100.0 + dy)
            k[kn] = (x, 200.0 + dy * 0.2)
            k[an] = (x + 100 * np.sin(phi), 200.0 + dy * 0.2 + 100 * np.cos(phi))
        frames.append({"t": i * 1000.0 / fps, "k": k.tolist(), "s": [0.9] * 26})
    return {"file": "x", "fps": fps, "stride": 1, "frames": frames}


def test_mendeley_규칙_입력은_로더와_같은_반복_경계(tmp_path):
    from wom_ml.sources import mendeley as mend
    raw, pose = tmp_path / "raw", tmp_path / "pose"
    pose.mkdir()
    name = "subject_005_squat_bad_side.mp4"
    (raw / "squat" / "bad" / "side").mkdir(parents=True)
    (raw / "squat" / "bad" / "side" / name).write_bytes(b"")
    doc = _halpe_doc()
    (pose / "subject_005_squat_bad_side.json").write_text(json.dumps(doc), encoding="utf8")
    reps = mend.load_mendeley(pose, raw)
    assert len(reps) == 2
    sets = rv.mendeley_sets(reps, pose)
    assert len(sets) == 1 and sets[0]["kind"] == "halpe" and sets[0]["file"] == name
    assert len(sets[0]["frames"]) == len(doc["frames"]) and len(sets[0]["frames"][0]["kps"]) == 26
    for r, s in zip(reps, sets[0]["reps"]):
        assert s["index"] == r.meta["rep"]
        assert s["startT"] == doc["frames"][r.meta["start"]]["t"] and s["endT"] == doc["frames"][r.meta["end"]]["t"]
        assert len(r.seq) == r.meta["end"] - r.meta["start"] + 1
        assert s["startT"] <= s["bottomT"] <= s["endT"]


def _rehab_rep(vid="PM_001", cam="c17", rep=1, a=5, e=30, bad=1):
    return Rep(source="rehab", exercise="squat", subject="r5", seq=np.zeros((e - a + 1, 17, 3)),
               labels=binary_labels("squat", bad),
               meta={"video_id": vid, "cam": cam, "rep": rep, "orientation": "front", "mocap_erroneous": 0,
                     "start": a, "end": e, "bottom": 17})


def test_rehab_규칙_입력은_Halpe_자리로_옮기고_발_점은_없다():
    arr = np.arange(40 * 26 * 2, dtype=np.float64).reshape(40, 26, 2)
    arr[3, 17] = np.nan  # 왼무릎 하나 NaN → 점수 0
    sets = rv.rehab_sets([_rehab_rep()], lambda ex, vid, cam: arr)
    s = sets[0]
    assert s["file"] == "PM_001-c17" and s["kind"] == "halpe" and len(s["frames"]) == 40
    k = s["frames"][0]["kps"]
    for halpe, src in ((11, 16), (12, 21), (13, 17), (14, 22), (15, 18), (16, 23)):
        assert k[halpe][:2] == [float(arr[0, src, 0]), float(arr[0, src, 1])] and k[halpe][2] == 1.0
    for foot in (20, 21, 24, 25):
        assert k[foot][2] == 0.0  # 발 점 없음 → 뒤꿈치 판정 안 함
    assert s["frames"][3]["kps"][13][2] == 0.0
    assert s["frames"][1]["t"] == pytest.approx(1000 / 30)
    r = s["reps"][0]
    assert r["index"] == 1 and r["startT"] == pytest.approx(5000 / 30) and r["endT"] == pytest.approx(30000 / 30)
    assert r["bottomT"] == pytest.approx(17000 / 30)


def test_규칙_v2_지표는_anyError를_kneeIn_또는_shallow로():
    items = [  # (labels, 규칙 출력)
        (make_labels("squat", "kneeIn"), {"kneeIn": 1, "shallow": 0, "skipped": None}),
        (make_labels("squat", "shallow"), {"kneeIn": 0, "shallow": 0, "skipped": "noPerson"}),
        (make_labels("squat"), {"kneeIn": 0, "shallow": 1, "skipped": None}),
        (make_labels("squat"), {"kneeIn": 0, "shallow": 0, "skipped": None}),
    ]
    m = rv.split_metrics([lab for lab, _ in items], [o for _, o in items])
    assert m["n"] == 4 and m["skipped"] == {"noPerson": 1, "oneLeg": 0}
    a = m["any_error"]
    assert (a["errors_total"], a["errors_caught"], a["clean_total"], a["clean_flagged"]) == (2, 1, 2, 1)
    assert a["auc"] is None  # 규칙은 0/1 판정뿐
    assert m["per_error"]["kneeIn"]["tp"] == 1 and m["app_style_rule_columns"]["clean_flagged"] == 1
    # Mendeley처럼 종류 칸을 모르면 종류 칸 지표는 없고 anyError만
    mb = rv.split_metrics([binary_labels("squat", 1), binary_labels("squat", 0)],
                          [{"kneeIn": 1, "shallow": 0, "skipped": None}, {"kneeIn": 0, "shallow": 1, "skipped": None}])
    assert mb["per_error"] is None
    assert (mb["any_error"]["errors_caught"], mb["any_error"]["clean_flagged"]) == (1, 1)


@pytest.mark.skipif(shutil.which("node") is None, reason="node 없음")
def test_규칙_실행기가_REHAB_발_점_없는_입력을_판정한다(tmp_path):
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if npx is None:
        pytest.skip("npx 없음")
    n = 90
    arr = np.zeros((n, 26, 2))
    for i in range(n):  # 서 있다(30) → 깊이 앉음(30) → 서 있다(30). 정면, 무릎 각도만 바뀜
        d = 0.0 if i < 30 or i >= 60 else np.sin(np.pi * (i - 30) / 29)
        th = np.radians(100 * d)
        for hip, knee, ank, x in ((16, 17, 18, 100.0), (21, 22, 23, 300.0)):
            arr[i, hip] = (x, 500.0)
            arr[i, knee] = (x, 700.0)
            arr[i, ank] = (x + 200 * np.sin(th), 700 + 200 * np.cos(th))
    rep = _rehab_rep(a=30, e=59)
    rep.meta["bottom"] = 45
    sets = rv.rehab_sets([rep], lambda ex, vid, cam: arr)
    bundle = tmp_path / "run_rules.cjs"
    subprocess.run([npx, "esbuild", str(REPO / "ml/rules/run_rules.ts"), "--bundle", "--platform=node",
                    f"--outfile={bundle}"], cwd=REPO, check=True, capture_output=True, shell=False)
    inp, out = tmp_path / "in.json", tmp_path / "out.json"
    inp.write_text(json.dumps({"sets": sets}))
    subprocess.run(["node", str(bundle), str(inp), str(out)], check=True, capture_output=True)
    r = json.loads(out.read_text())["sets"][0]["reps"][0]
    assert r["skipped"] is None and r["shallow"] == 0 and r["kneeIn"] == 0


def test_raw_lr_모델은_npz로_저장되고_읽어도_같은_확률(tmp_path):
    from sklearn.linear_model import LogisticRegression
    data = _data()
    r = raw_lr.train_model({"train": data["train"], "val": data["val"]}, {"exercise": "squat", "C_grid": [0.1]}, 0,
                           tmp_path / "s")
    m = raw_lr.load_model(tmp_path / "s" / "model.npz")
    X = data["test_mendeley"][0]
    assert np.allclose(raw_lr.predict_proba(m, X), raw_lr.predict_proba(r["_model"], X))
    # sklearn predict_proba와 같은 값(배열 표현이 맞는지)
    Xtr, ytr, _ = tr.select(data["train"], "squat")
    Xs = (raw_lr.flatten(Xtr) - m["mean"]) / m["scale"]
    j = HEAD_LABELS["squat"].index("anyError")
    ok = ytr[:, j] >= 0
    sk = LogisticRegression(C=0.1, class_weight="balanced", max_iter=2000).fit(Xs[ok], ytr[ok, j])
    Xt = (raw_lr.flatten(X) - m["mean"]) / m["scale"]
    assert np.allclose(sk.predict_proba(Xt)[:, 1], raw_lr.predict_proba(m, X)[:, j], atol=1e-4)
    assert r["train_info"]["threshold_rule"]["anyError"] == "youden_source_balanced"


# ---------------------------------------------------------------- 사후 재임계값(retune_v2, 설계 7.4절)
def test_retune은_Youden_주_지표와_F1_보조를_같은_폴더에_쓴다(tmp_path, fake, capsys, monkeypatch):
    import retune_v2 as rt
    data, calls = fake
    cfg = _cfg(tmp_path)
    code, _ = _run(tmp_path, cfg, ["small", "raw_lr"], capsys, extra=["--seeds", "0"])
    assert code == 0
    runs = tmp_path / "runs"
    os_npz = runs / "raw_lr" / "seed0" / "lunge" / "model.npz"
    os_npz.unlink()  # npz 없는 예전 결과 → 기록된 C로 다시 맞춘다
    # retune이 쓰는 모델 만들기: small은 학습 때와 같은 가짜 구성으로
    monkeypatch.setattr(rt.ra, "make_model_v2", lambda scfg, heads, w: TinySmall(heads))
    assert rt.main(["--config", str(cfg), "--runs", str(runs), "--stages", "small", "raw_lr"]) == 0
    out = capsys.readouterr().out
    for t in TESTS:
        assert t not in out  # 터미널엔 val만
    for st in ("small", "raw_lr"):
        for ex in ("squat", "lunge", "plank"):
            d = runs / st / "seed0" / ex
            old = json.loads((d / "metrics.json").read_text(encoding="utf8"))
            y = json.loads((d / "metrics_youden.json").read_text(encoding="utf8"))
            f = json.loads((d / "metrics_f1.json").read_text(encoding="utf8"))
            assert y["thresholds"] == y["thresholds_youden"] and f["thresholds"] == y["thresholds_f1"]
            # 학습 때 기록과 같다(같은 val 확률 → 같은 임계값)
            assert y["thresholds_youden"] == pytest.approx(old["thresholds"])
            assert y["thresholds_f1"] == pytest.approx(old["train_info"]["thresholds_f1"])
            assert y["retune"]["f1_threshold_max_diff_vs_original"] < 1e-9
            # M4: 1차 호환 0.5는 legacy_threshold_v1로(예전 'threshold' 이름은 쓰지 않음)
            assert y["legacy_threshold_v1"] == 0.5 and "threshold" not in y
            # m1: 학습 때 임계값은 train_info 밖의 이름 밝힌 키로(판정 임계값 thresholds와 헷갈리지 않게)
            assert "thresholds" not in y["train_info"] and "thresholds_f1" not in y["train_info"]
            assert y["train_time_thresholds"]["thresholds_f1"] == old["train_info"]["thresholds_f1"]
            assert y["train_info"]["best_epoch" if st == "small" else "C"] == old["train_info"]["best_epoch" if st == "small" else "C"]
            for t in TESTS:
                assert t in y and t in f
            assert set(y["val_auc_by_column"]) == set(HEAD_LABELS[ex])
            assert all((a is None or a < 0.55) == (c in y["no_discrimination"])
                       for c, a in y["val_auc_by_column"].items())
    assert json.loads((runs / "raw_lr" / "seed0" / "lunge" / "metrics_youden.json").read_text(
        encoding="utf8"))["retune"]["model_from"].startswith("다시 맞춤")
    assert (runs / "small" / "summary_youden.json").exists() and (runs / "raw_lr" / "summary_f1.json").exists()
    # 다시 돌리면 건너뜀
    rt.main(["--config", str(cfg), "--runs", str(runs), "--stages", "small"])
    assert "건너뜀" in capsys.readouterr().out


# ---------------------------------------------------------------- 1차 체크포인트 anyError 평가(v1_anyerror)
def test_v1_anyerror는_칸_4개_체크포인트를_읽고_anyError는_종류_칸_OR(tmp_path, monkeypatch):
    import v1_anyerror as va
    from wom_ml.models.small import SmallGRU
    cfg = yaml.safe_load((paths.ML_ROOT / "configs" / "experiments.yaml").read_text(encoding="utf8"))
    cfg["stages"]["small"]["hidden"] = 8
    cfg["weights"] = str(tmp_path / "none.bin")
    cp = tmp_path / "exp.yaml"
    cp.write_text(yaml.safe_dump(cfg, allow_unicode=True), encoding="utf8")
    runs_v1 = tmp_path / "v1"
    torch.manual_seed(0)
    m = SmallGRU(va.V1_HEADS, hidden=8)
    (runs_v1 / "small" / "seed0" / "squat").mkdir(parents=True)
    torch.save(m.state_dict(), runs_v1 / "small" / "seed0" / "squat" / "model.pt")
    (runs_v1 / "small" / "seed0" / "done.json").write_text("{}", encoding="utf8")
    data = _data()
    monkeypatch.setattr(va, "load_test_arrays", lambda: {k: data[k] for k in ("test_own", "test_own2")})
    out = tmp_path / "out"
    assert va.main(["--config", str(cp), "--runs-v1", str(runs_v1), "--out", str(out)]) == 0
    r = json.loads((out / "small" / "seed0.json").read_text(encoding="utf8"))["exercises"]["squat"]
    X, y, _ = tr.select(data["test_own"], "squat")
    prob = tr.predict(m.eval(), X, "squat", torch.device("cpu"))
    assert prob.shape[1] == 4
    pred_any = (prob >= 0.5).any(axis=1).astype(int)
    a = r["test_own"]["any_error"]
    assert a["tp"] == int(((y[:, 4] == 1) & (pred_any == 1)).sum())
    assert a["fp"] == int(((y[:, 4] == 0) & (pred_any == 1)).sum())
    assert set(r["test_own"]["per_error"]) == set(va.V1_SQUAT) and "test_own2" in r
    # 칸 수가 다른 체크포인트(지금 HEAD_LABELS 5칸)는 strict 로딩에서 예외
    torch.save(SmallGRU(HEADS, hidden=8).state_dict(), runs_v1 / "small" / "seed0" / "squat" / "model.pt")
    with pytest.raises(RuntimeError):
        va.main(["--config", str(cp), "--runs-v1", str(runs_v1), "--out", str(out)])


# ---------------------------------------------------------------- test_own 정상만 anyError 오지적(own_normal_only, I2)
def test_own_normal_only는_정답_0인_반복을_group별로_센다():
    import own_normal_only as on
    groups = np.array(["normal", "normal", "kneeForward", "heel", "fast", "normal", "x"])
    y_any = np.array([0, 0, 0, 0, 0, 1, 1])
    pred = np.array([1, 0, 1, 0, 1, 1, 0])
    c = on.count_by_group(y_any, pred, groups)
    assert c["normal"] == {"n": 2, "flagged": 1, "rate": 0.5}   # 정답 1인 normal은 빠짐
    assert c["kneeForward"]["flagged"] == 1 and c["heel"]["flagged"] == 0 and c["fast"]["flagged"] == 1
    assert c["all_clean"]["n"] == 5 and c["all_clean"]["flagged"] == 3
    assert c["errors"] == {"n": 2, "caught": 1, "rate": 0.5}
