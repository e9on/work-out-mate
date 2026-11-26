"""test_own의 group=normal 반복만 따로 anyError 오지적을 센다(최종 리뷰 I2).

왜: test_own의 '오류 없는 반복' 28회 중 16회(kneeForward 8, heel 4, fast 4)는 실제로 틀린 자세지만 머리에
그 칸이 없어 anyError 정답이 0이다. 그래서 anyError '오지적'에는 모델이 '진짜 틀린 자세를 지적한 것'이 섞인다.
정상(normal) 12회만 따로 세면 순수한 오지적을 볼 수 있다. group별(정상·무릎 앞으로·뒤꿈치 들기·빨리 내려가기)
지적 수도 함께 남긴다.

모델·임계값은 바꾸지 않는다(재학습 없음, CPU 평가).
- 2차: runs/v2/<단계>/seed<k>/squat/의 저장 모델(small·mb2_*는 model.pt, raw_lr는 model.npz 또는 _refit/model.npz)
  + 같은 폴더 metrics_youden.json의 anyError 임계값(주 지표, 소스 균형 Youden)과 metrics_f1.json의 값(보조).
  결과: runs/v2/<단계>/seed<k>/squat/own_normal_only.json
- 1차: runs/<단계>/seed<k>/squat/model.pt, 임계값 0.5, anyError 예측 = 종류 칸 4개 지적의 OR(scripts/v1_anyerror.py와 같음).
  결과: runs/v2/v1_anyerror/<단계>/seed<k>_own_normal_only.json
검증: 전체 44회로 다시 센 anyError(2차)·앱 방식 OR(1차) 지적 수가 기존 결과 파일과 같은지 파일에 남긴다(check_*).
기존 결과 파일은 덮지 않는다(출력 파일이 이미 있으면 --force 없이는 건너뜀). 터미널에는 test 숫자를 찍지 않는다.

실행(저장소 루트, CPU): python ml/scripts/own_normal_only.py [--device cpu] [--force]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import run_all as ra  # noqa: E402  (train을 먼저 import해 CUBLAS 환경변수를 정한다)
import v1_anyerror as v1  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
import yaml  # noqa: E402

from wom_ml import paths  # noqa: E402
from wom_ml import raw_lr  # noqa: E402
from wom_ml import train as tr  # noqa: E402
from wom_ml.sources import HEAD_LABELS  # noqa: E402

CONFIG_V2 = paths.ML_ROOT / "configs" / "experiments_v2.yaml"
V2_STAGES = ("small", "raw_lr", "mb2_probe", "mb2_full")
GROUPS = ("normal", "kneeForward", "heel", "fast")
OUT_NAME = "own_normal_only.json"
NOTE = ("test_own(44회) 가운데 anyError 정답이 0인 반복을 group별로 나눠 anyError 지적 수를 센 값. "
        "normal만 '진짜 오류 없는 반복'이고, kneeForward·heel·fast는 실제로 틀린 자세지만 머리에 칸이 없어 정답 0이다.")


def own_groups(meta: list[dict]) -> np.ndarray:
    return np.asarray([str(m.get("group")) for m in meta])


def count_by_group(y_any: np.ndarray, pred_any: np.ndarray, groups: np.ndarray) -> dict:
    """정답 0인 반복을 group별로 나눠 {group: {n, flagged, rate}}, 그리고 정답 1(오류) 반복의 잡은 수."""
    out = {}
    for g in GROUPS:
        m = (groups == g) & (y_any == 0)
        n, f = int(m.sum()), int(pred_any[m].sum())
        out[g] = {"n": n, "flagged": f, "rate": (f / n) if n else None}
    m = y_any == 0
    out["all_clean"] = {"n": int(m.sum()), "flagged": int(pred_any[m].sum()),
                        "rate": float(pred_any[m].mean()) if m.any() else None}
    m = y_any == 1
    out["errors"] = {"n": int(m.sum()), "caught": int(pred_any[m].sum()),
                     "rate": float(pred_any[m].mean()) if m.any() else None}
    return out


def _v2_prob(stage: str, scfg: dict, ex_dir: Path, X: np.ndarray, weights: Path, device: str) -> tuple[np.ndarray, str]:
    if stage == "raw_lr":
        for p in (ex_dir / "model.npz", ex_dir / "_refit" / "model.npz"):
            if p.is_file():
                return raw_lr.predict_proba(raw_lr.load_model(p), X), str(p.relative_to(ex_dir))
        raise FileNotFoundError(f"{ex_dir}: raw_lr 모델(model.npz) 없음")
    heads = {e: len(c) for e, c in HEAD_LABELS.items()}
    model = ra.make_model_v2(scfg, heads, weights)
    model.load_state_dict(torch.load(ex_dir / "model.pt", map_location="cpu", weights_only=True))
    model.to(device).eval()
    return tr.predict(model, X, "squat", torch.device(device)), "model.pt"


def run_v2(runs: Path, cfg: dict, X, y, groups, device: str, force: bool) -> list[Path]:
    weights = Path(cfg["weights"])
    weights = weights if weights.is_absolute() else paths.ML_ROOT / weights
    j = HEAD_LABELS["squat"].index("anyError")
    written = []
    for stage in V2_STAGES:
        scfg = cfg["stages"][stage]
        for sd in sorted(d for d in (runs / stage).glob("seed*") if (d / "done.json").is_file()):
            ex_dir = sd / "squat"
            out = ex_dir / OUT_NAME
            if out.exists() and not force:
                print(f"[{stage}] {sd.name}: 이미 있음 — 건너뜀", flush=True)
                continue
            prob, how = _v2_prob(stage, scfg, ex_dir, X, weights, device)
            doc = {"stage": stage, "seed": int(sd.name[4:]), "split": "test_own", "model_from": how,
                   "device": device, "note": NOTE, "rules": {}}
            for rule, fname in (("youden", "metrics_youden.json"), ("f1", "metrics_f1.json")):
                old = json.loads((ex_dir / fname).read_text(encoding="utf8"))
                th = float(old["thresholds"]["anyError"])
                pred = (prob[:, j] >= th).astype(np.int8)
                c = count_by_group(y[:, j], pred, groups)
                ref = old["test_own"]["any_error"]
                check = {"recount_clean_flagged": c["all_clean"]["flagged"], "file_clean_flagged": ref["clean_flagged"],
                         "recount_errors_caught": c["errors"]["caught"], "file_errors_caught": ref["errors_caught"]}
                check["match"] = (check["recount_clean_flagged"] == check["file_clean_flagged"]
                                  and check["recount_errors_caught"] == check["file_errors_caught"])
                doc["rules"][rule] = {"threshold_anyError": th, "threshold_from": fname, "by_group": c,
                                      "check_vs_file": check}
            out.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf8")
            ok = all(r["check_vs_file"]["match"] for r in doc["rules"].values())
            print(f"[{stage}] {sd.name}: 저장(숫자는 파일에만), 기존 결과와 전체 지적 수 일치: {ok}", flush=True)
            written.append(out)
    return written


def run_v1(runs_v1: Path, out_root: Path, X, y, groups, device: str, force: bool) -> list[Path]:
    cfg = yaml.safe_load(v1.V1_CONFIG.read_text(encoding="utf8"))
    weights = Path(cfg["weights"])
    weights = weights if weights.is_absolute() else paths.ML_ROOT / weights
    j = HEAD_LABELS["squat"].index("anyError")
    dev = torch.device(device)
    written = []
    for st in v1.V1_STAGES:
        seeds = sorted(d for d in (runs_v1 / st).glob("seed*") if (d / "done.json").is_file()
                       and (d / "squat" / "model.pt").is_file()) if (runs_v1 / st).is_dir() else []
        for sd in seeds:
            seed = int(sd.name[4:])
            out = out_root / st / f"seed{seed}_{OUT_NAME}"
            if out.exists() and not force:
                print(f"[1차 {st}] seed {seed}: 이미 있음 — 건너뜀", flush=True)
                continue
            model = v1.make_v1_model(cfg["stages"][st], weights)
            model.load_state_dict(torch.load(sd / "squat" / "model.pt", map_location="cpu", weights_only=True))
            model.to(dev).eval()
            prob = tr.predict(model, X, "squat", dev)
            pred = (prob >= tr.THRESHOLD).astype(np.int8).max(axis=1)
            c = count_by_group(y[:, j], pred, groups)
            ref_p = out_root / st / f"seed{seed}.json"
            ref = json.loads(ref_p.read_text(encoding="utf8"))["exercises"]["squat"]["test_own"]["any_error"] \
                if ref_p.is_file() else None
            check = None
            if ref:
                check = {"recount_clean_flagged": c["all_clean"]["flagged"], "file_clean_flagged": ref["clean_flagged"],
                         "recount_errors_caught": c["errors"]["caught"], "file_errors_caught": ref["errors_caught"]}
                check["match"] = (check["recount_clean_flagged"] == check["file_clean_flagged"]
                                  and check["recount_errors_caught"] == check["file_errors_caught"])
            doc = {"stage": st, "seed": seed, "split": "test_own", "source_checkpoint": str(sd / "squat" / "model.pt"),
                   "device": device, "note": NOTE, "threshold": tr.THRESHOLD,
                   "any_rule": "종류 칸 4개 지적의 OR(1차 모델은 anyError 칸 없음)", "by_group": c,
                   "check_vs_file": check}
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf8")
            print(f"[1차 {st}] seed {seed}: 저장(숫자는 파일에만), 기존 결과와 일치: "
                  f"{None if check is None else check['match']}", flush=True)
            written.append(out)
    return written


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="test_own group=normal만 anyError 오지적(I2)")
    ap.add_argument("--runs", type=Path, default=paths.RUNS / "v2")
    ap.add_argument("--runs-v1", type=Path, default=paths.RUNS)
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--force", action="store_true", help="출력 파일이 있어도 다시(기존 결과 파일은 어차피 안 건드림)")
    a = ap.parse_args(argv)
    Xs, ys, ms = tr.select(v1.load_test_arrays()["test_own"], "squat")
    groups = own_groups(ms)
    cfg = ra.load_config(CONFIG_V2)
    run_v2(a.runs, cfg, Xs, ys, groups, a.device, a.force)
    run_v1(a.runs_v1, a.runs / "v1_anyerror", Xs, ys, groups, a.device, a.force)
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
