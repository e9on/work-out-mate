"""2차 결과의 anyError 임계값을 사후에 소스 균형 Youden J로 다시 정하고 test를 한 번 다시 평가한다(설계 7.4절).

왜: 학습 중 임계값은 val F1 최대였는데(Task 3 규칙), anyError에서는 '전부 지적'을 고르기 쉽다(7.4절).
epoch 선택은 임계값과 무관한 val AUC라 다시 학습하지 않는다. 저장된 모델의 val 확률만 다시 낸다.

단계·시드·운동마다(done.json 있는 시드만)
1. 모델 읽기: small·mb는 runs/v2/<단계>/seed<k>/<운동>/model.pt(구성은 설정 파일 + 시드 metrics.json과 같은 값),
   raw_lr은 model.npz(없으면 기록된 C로 같은 데이터·가중치로 다시 맞춘다 — lbfgs는 결정적).
2. val 확률 → 임계값 두 벌: thresholds_youden(anyError만 소스 균형 Youden, 종류 칸 F1 — 주 지표),
   thresholds_f1(모든 칸 F1 — 미리 정한 보조 지표, 기존 metrics.json과 같은 규칙).
   학습 때 기록한 임계값은 train_info에서 빼서 train_time_thresholds로 옮긴다(판정 임계값 thresholds와 헷갈리지 않게).
3. val 칸별 AUC가 0.55 미만(또는 계산 불가)이면 no_discrimination에 넣는다('판별력 없음').
4. final_eval을 다시 돌려 같은 폴더에 metrics_youden.json(주)·metrics_f1.json(보조, 같은 확률로 다시 계산)을 쓴다.
   기존 metrics.json은 그대로 둔다. 단계마다 summary_youden.json·summary_f1.json.
test는 임계값 선택에 쓰지 않는다(val만). 터미널에는 val 값만 찍는다(R15).

실행(저장소 루트): python ml/scripts/retune_v2.py [--runs ml/runs/v2] [--device cpu] [--stages ...] [--force]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import run_all as ra  # noqa: E402  (train을 먼저 import해 CUBLAS 환경변수를 정한다)
import numpy as np  # noqa: E402
import torch  # noqa: E402

from wom_ml import metrics as mt  # noqa: E402
from wom_ml import paths  # noqa: E402
from wom_ml import raw_lr  # noqa: E402
from wom_ml import train as tr  # noqa: E402
from wom_ml.sources import HEAD_LABELS  # noqa: E402

CONFIG_V2 = paths.ML_ROOT / "configs" / "experiments_v2.yaml"
STAGES = ("small", "raw_lr", "mb2_probe", "mb2_full")
NO_DISCRIMINATION_AUC = 0.55
OUT_MAIN, OUT_AUX = "metrics_youden.json", "metrics_f1.json"
TEST_KEYS = ra.TEST_SPLITS_V2


def _load_torch_model(scfg: dict, path: Path, weights: Path, device: str):
    heads = {ex: len(c) for ex, c in HEAD_LABELS.items()}
    model = ra.make_model_v2(scfg, heads, weights)
    model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    return model.to(device).eval()


def _raw_lr_model(ex_dir: Path, scfg: dict, data: dict, ex: str, info: dict) -> tuple[dict, str]:
    npz = ex_dir / "model.npz"
    if npz.is_file():
        return raw_lr.load_model(npz), "model.npz"
    # npz가 없는 결과(저장 기능 추가 전 실행): 기록된 C 하나로 같은 데이터·가중치로 다시 맞춘다
    sw = tr.balance_source_weights(data["train"], ex) if scfg.get("balance_sources") else None
    r = raw_lr.train_model({"train": data["train"], "val": data["val"]},
                           {"exercise": ex, "C_grid": [info["C"]], "max_iter": scfg.get("max_iter", raw_lr.MAX_ITER)},
                           0, ex_dir / "_refit", sample_weight=sw)
    return r["_model"], f"다시 맞춤(C={info['C']})"


def retune_one(stage: str, scfg: dict, ex_dir: Path, ex: str, data: dict, weights: Path, device: str) -> dict:
    """한 (단계, 시드, 운동). 반환은 val 요약(터미널용)."""
    old = json.loads((ex_dir / "metrics.json").read_text(encoding="utf8"))
    names = HEAD_LABELS[ex]
    Xva, yva, mva = tr.select(data["val"], ex)
    if len(Xva) == 0:
        raise ValueError(f"{ex_dir}: val에 {ex} 샘플이 없어 임계값을 다시 정할 수 없음")
    if stage == "raw_lr":
        model, how = _raw_lr_model(ex_dir, scfg, data, ex, old["train_info"])
        prob = raw_lr.predict_proba(model, Xva)
    else:
        model = _load_torch_model(scfg, ex_dir / "model.pt", weights, device)
        prob = tr.predict(model, Xva, ex, torch.device(device))
        how = "model.pt"
    th_y = tr.tune_thresholds(yva, prob, names, mva)                 # 주: anyError 소스 균형 Youden
    th_f = tr.tune_thresholds(yva, prob, names, mva, any_rule="f1")  # 보조: 전부 F1
    val_auc = {c: mt.auc(yva[:, j], prob[:, j]) for j, c in enumerate(names)}
    no_disc = [c for c, a in val_auc.items() if a is None or a < NO_DISCRIMINATION_AUC]
    orig_f1 = old["train_info"].get("thresholds_f1") or old.get("thresholds") or {}
    diff = max([abs(th_f[c] - orig_f1[c]) for c in names if c in orig_f1] or [0.0])
    base = {k: v for k, v in old.items() if k not in TEST_KEYS and k not in ("val", "train_info", "threshold")}
    # 예전 결과의 'threshold'(1차 호환 0.5, 판정에 안 씀)는 새 이름으로 옮긴다(M4). 새 결과는 이미 새 이름.
    if tr.legacy_threshold(old) is not None:
        base[tr.LEGACY_THRESHOLD_KEY] = tr.legacy_threshold(old)
    # m1: 학습 때 기록한 임계값(train_info.thresholds·thresholds_f1)은 이 파일의 판정 임계값(thresholds)과 다를 수 있어
    # 헷갈린다. train_info에서 빼서 이름을 밝힌 키로 옮긴다(판정에는 쓰지 않음, 기록용).
    ti = dict(old.get("train_info") or {})
    base["train_info"] = ti
    base["train_time_thresholds"] = {k: ti.pop(k) for k in ("thresholds", "thresholds_f1") if k in ti}
    base["train_time_thresholds_note"] = ("학습 때 metrics.json에 기록한 임계값(그 시점 코드의 규칙). 이 파일의 판정에는 "
                                          "쓰지 않는다. 이 파일의 판정 임계값은 thresholds(= threshold_rule_applied 규칙).")
    common = {"thresholds_youden": th_y, "thresholds_f1": th_f, "val_auc_by_column": val_auc,
              "no_discrimination": no_disc, "no_discrimination_auc": NO_DISCRIMINATION_AUC,
              "retune": {"model_from": how, "device": device, "source_metrics": "metrics.json",
                         "f1_threshold_max_diff_vs_original": diff}}
    tests = {k: data[k] for k in TEST_KEYS if k in data}
    cfg = {"exercise": ex, "device": device}
    for th, rule, out_name in ((th_y, "youden", OUT_MAIN), (th_f, "f1", OUT_AUX)):
        res = {**base, **common, "thresholds": th, "threshold_rule_applied": rule}
        if stage == "raw_lr":
            res["val"] = raw_lr.evaluate(model, data["val"], ex, th)
            raw_lr.final_eval(tests, {**res, "_model": model}, ex_dir, name=out_name)
        else:
            res["val"] = tr.evaluate(model, data["val"], cfg, th)
            tr.final_eval(model, tests, cfg, res, ex_dir, name=out_name)
    return {"anyError_youden": th_y.get("anyError"), "anyError_f1": th_f.get("anyError"),
            "val_auc_anyError": val_auc.get("anyError"), "no_discrimination": no_disc, "f1_diff": diff}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="2차 anyError 임계값 사후 재조정(소스 균형 Youden)")
    ap.add_argument("--config", type=Path, default=CONFIG_V2)
    ap.add_argument("--runs", type=Path, default=None, help="기본: 설정의 runs_dir(ml/runs/v2)")
    ap.add_argument("--stages", nargs="+", choices=STAGES, default=list(STAGES))
    ap.add_argument("--device", default="cpu", help="cpu(기본) 또는 cuda")
    ap.add_argument("--force", action="store_true", help="metrics_youden.json이 있어도 다시")
    a = ap.parse_args(argv)
    cfg = ra.load_config(a.config)
    runs = ra.resolve_runs(cfg, a.runs, smoke=False)
    weights = Path(cfg["weights"])
    weights = weights if weights.is_absolute() else paths.ML_ROOT / weights
    data = None
    for stage in a.stages:
        scfg = cfg["stages"][stage]
        seed_dirs = sorted(d for d in (runs / stage).glob("seed*") if (d / "done.json").is_file()) \
            if (runs / stage).is_dir() else []
        if not seed_dirs:
            print(f"[{stage}] 끝난 시드 없음 — 건너뜀")
            continue
        done_seeds = []
        for sd in seed_dirs:
            for ex in scfg["exercises"]:
                ex_dir = sd / ex
                if (ex_dir / OUT_MAIN).is_file() and not a.force:
                    print(f"[{stage}] {sd.name} {ex}: 이미 있음 — 건너뜀")
                    continue
                data = data if data is not None else ra.load_data_v2(cfg)
                v = retune_one(stage, scfg, ex_dir, ex, data, weights, a.device)
                print(f"[{stage}] {sd.name} {ex}: val anyError AUC {tr._fmt(v['val_auc_anyError'])}, 임계값 "
                      f"Youden {tr._fmt(v['anyError_youden'])} / F1 {tr._fmt(v['anyError_f1'])}"
                      + (f", 판별력 없음: {', '.join(v['no_discrimination'])}" if v["no_discrimination"] else "")
                      + (f", F1 임계값이 원래와 {v['f1_diff']:.2g} 다름" if v["f1_diff"] > 1e-6 else ""), flush=True)
            done_seeds.append(int(sd.name[4:]))
        sub = {**cfg, "seeds": done_seeds}
        sub["stages"] = {**cfg["stages"], stage: {**scfg, "single_seed": False}}
        for mname, oname in ((OUT_MAIN, "summary_youden.json"), (OUT_AUX, "summary_f1.json")):
            ra.summarize_v2(stage, sub, runs, metrics_name=mname, out_name=oname)
        print(f"[{stage}] 요약 저장(test는 파일에만): summary_youden.json, summary_f1.json")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
