"""Mendeley 7종 반복 수 요약을 쓴다(모델 선정 비교, Task 4).

사용: python scripts/mendeley_report.py [--pose-dir 새폴더 --pose-dir 기존폴더 ...] [--raw-dir ...] [--out ...]
pose-dir은 앞에서부터 찾는다(기본: interim/pose/mendeley_mv7 먼저, interim/mendeley_pose).
출력 기본값: runs/ms/data_report/mendeley.json (운동·시점/품질별 반복 수, 제외 영상, needs_check).
추출이 덜 된 운동은 "포즈 JSON 없음"으로 제외 목록에 나온다. 몇 번 돌려도 같은 결과다.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from wom_ml.sources import mendeley as mv  # noqa: E402


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pose-dir", type=Path, action="append",
                    help="포즈 JSON 폴더(여러 번 가능, 앞이 우선)")
    ap.add_argument("--raw-dir", type=Path, default=ML / "data" / "raw" / "mendeley_mv7")
    ap.add_argument("--out", type=Path, default=ML / "runs" / "ms" / "data_report" / "mendeley.json")
    args = ap.parse_args(argv)
    dirs = args.pose_dir or [ML / "data" / "interim" / "pose" / "mendeley_mv7",
                             ML / "data" / "interim" / "mendeley_pose"]
    reps, excl, info = mv.load_mendeley_all_report([d for d in dirs if d.exists()], args.raw_dir)
    out = mv.summarize_all(reps, excl, info)
    out["pose_dirs"] = [str(d) for d in dirs]
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8")
    print(f"반복 {len(reps)}개, 제외 영상 {len(excl)}개 -> {args.out}")
    print("운동별 반복 수:", out["n_reps"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
