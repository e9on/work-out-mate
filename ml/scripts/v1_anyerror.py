"""1차 체크포인트를 2차 본인 녹화 test(test_own·test_own2)로 평가한다(설계 7.3·7.4절 '1차 대비 비교').

1차 모델: ml/runs/{small,mb_probe,mb_partial,mb_full}/seed<k>/squat/model.pt(done.json 있는 시드).
- 1차 머리는 anyError 추가 전이라 칸이 스쿼트 4(kneeIn, shallow, feetWide, trunkLean)·런지 2·플랭크 2다(V1_HEADS로 명시).
- 구성은 1차 설정(configs/experiments.yaml): small은 SmallGRU(hidden), mb_*는 MotionBertClassifier(freeze,
  partial_blocks, head="mean_linear"). 체크포인트는 strict로 읽는다(칸 수가 다르면 예외).
판정: 임계값 0.5(1차와 같음). anyError 예측 = 종류 칸 4개 지적의 OR, anyError 점수(AUC용) = 종류 칸 확률의 최댓값.
정답은 2차 라벨(HEAD_LABELS squat 5칸, anyError = 종류 칸 OR).
데이터: test_own·test_own2 배열을 2차 build_data와 같은 방식(build_arrays, train=False — 무작위 없음)으로 만든다.
결과: <out>/<단계>/seed<k>.json(집계만), 모양은 run_all 시드 metrics.json과 같다({exercises: {squat: {test_own, test_own2}}}).

실행(저장소 루트, CPU): python ml/scripts/v1_anyerror.py [--out ml/runs/v2/v1_anyerror] [--device cpu]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wom_ml import train as tr  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
import yaml  # noqa: E402

from wom_ml import metrics as mt  # noqa: E402
from wom_ml import paths  # noqa: E402

V1_CONFIG = paths.ML_ROOT / "configs" / "experiments.yaml"
V1_STAGES = ("small", "mb_probe", "mb_partial", "mb_full")
V1_HEADS = {"squat": 4, "lunge": 2, "plank": 2}
V1_SQUAT = ["kneeIn", "shallow", "feetWide", "trunkLean"]
RULE = ["kneeIn", "shallow"]
SPLITS = ("test_own", "test_own2")


def load_test_arrays() -> dict:
    """{test_own, test_own2: (X, Y, meta)} — 2차 build_data의 같은 분할과 같은 배열."""
    from wom_ml import dataset as ds

    out = {}
    for k, reps in (("test_own", ds.load_own(paths.PRIVATE_OWN)), ("test_own2", ds.load_own2(paths.PRIVATE_DEPTH3D))):
        X, Y, meta = ds.build_arrays(reps, train=False, seed=0)
        out[k] = (X.astype(np.float32), Y, meta)
    return out


def make_v1_model(scfg: dict, weights: Path):
    if scfg["kind"] == "small":
        from wom_ml.models.small import SmallGRU
        return SmallGRU(V1_HEADS, hidden=scfg.get("hidden", 128))
    from wom_ml.models.motionbert import MotionBertClassifier
    return MotionBertClassifier(V1_HEADS, Path(weights), scfg["freeze"], partial_blocks=scfg.get("partial_blocks", 2),
                                head="mean_linear")


def score_v1(y5: np.ndarray, prob4: np.ndarray) -> dict:
    """y5: 2차 스쿼트 정답 (n,5), prob4: 1차 모델 확률 (n,4) → 집계(임계값 0.5)."""
    pred4 = (prob4 >= tr.THRESHOLD).astype(np.int8)
    y4 = y5[:, :4]
    any_pred = pred4.max(axis=1) if len(pred4) else np.zeros(0, np.int8)
    any_score = prob4.max(axis=1) if len(prob4) else np.zeros(0)
    return {"n": int(len(y5)), "threshold": tr.THRESHOLD, "per_error": mt.per_error(y4, pred4, V1_SQUAT),
            "app_style": mt.app_style(y4, pred4, V1_SQUAT),
            "app_style_rule_columns": mt.app_style(y4[:, :2], pred4[:, :2], RULE),
            "any_error": mt.any_error(y5[:, 4], any_score, any_pred),
            "any_error_note": "예측 = 종류 칸 4개 지적의 OR, 점수 = 종류 칸 확률 최댓값"}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="1차 체크포인트를 2차 본인 녹화 test로 평가(anyError 포함)")
    ap.add_argument("--config", type=Path, default=V1_CONFIG)
    ap.add_argument("--runs-v1", type=Path, default=paths.RUNS)
    ap.add_argument("--out", type=Path, default=paths.RUNS / "v2" / "v1_anyerror")
    ap.add_argument("--device", default="cpu")
    a = ap.parse_args(argv)
    cfg = yaml.safe_load(a.config.read_text(encoding="utf8"))
    weights = Path(cfg["weights"])
    weights = weights if weights.is_absolute() else paths.ML_ROOT / weights
    data = load_test_arrays()
    dev = torch.device(a.device)
    for st in V1_STAGES:
        seeds = sorted(d for d in (a.runs_v1 / st).glob("seed*") if (d / "done.json").is_file()
                       and (d / "squat" / "model.pt").is_file()) if (a.runs_v1 / st).is_dir() else []
        for sd in seeds:
            model = make_v1_model(cfg["stages"][st], weights)
            model.load_state_dict(torch.load(sd / "squat" / "model.pt", map_location="cpu", weights_only=True))
            model.to(dev).eval()
            blocks = {}
            for k in SPLITS:
                X, y, _ = tr.select(data[k], "squat")
                prob = tr.predict(model, X, "squat", dev)
                blocks[k] = score_v1(y, prob)
            seed = int(sd.name[4:])
            p = a.out / st / f"seed{seed}.json"
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps({"stage": st, "seed": seed, "source_checkpoint": str(sd / "squat" / "model.pt"),
                                     "exercises": {"squat": blocks}}, ensure_ascii=False, indent=2), encoding="utf8")
            print(f"[{st}] seed {seed}: 평가 끝(결과는 파일에만): {p}", flush=True)
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
