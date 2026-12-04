"""영상 클립 캐시 만들기: 모델 선정 Rep → `ml/data/interim/clips/<source>/<id>.npy` (16,224,224,3) uint8 RGB.

받은 영상은 신뢰하지 않는 데이터라 이 스크립트는 데이터 폴더 밖에 있고, 영상·포즈 경로는 wom_ml.paths(또는 --clips-root)다.
영상 디코딩은 cv2(전역 파이썬 3.11, opencv-python)를 쓴다. conda 환경은 건드리지 않는다.

  cd ml && python scripts/build_clips.py                       # 전체(수 시간). 끊겨도 같은 명령으로 이어서 돈다
  cd ml && python scripts/build_clips.py --sources rehab own2   # 일부 소스만
  cd ml && python scripts/build_clips.py --limit-videos 1 --clips-root <임시 폴더>   # 소스마다 영상 1개로 짧게 확인

- 있는 것만 만든다. 영상 또는 포즈 JSON이 없는 반복은 missing으로, 읽기 실패는 failed로 기록하고 계속 간다(Mendeley 관절 추출이
  진행 중이면 나중에 같은 명령을 다시 돌린다 — 이미 만든 클립은 건너뛴다).
- 요약: <clips-root>/_summary.json (소스별 만든 수·이미 있던 수·missing·failed·상자 방식 수·영상 끝 채움 수),
  클립별 상자 방식은 <clips-root>/<source>/_index.json.
- 본인 녹화(own, own2) 클립도 같은 캐시에 둔다(PC 밖으로 내보내지 않는다. ml/data는 git 밖).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wom_ml import clips as cl  # noqa: E402
from wom_ml import data_ms  # noqa: E402


def _video_key(rep) -> str:
    m = rep.meta
    return f"{rep.exercise}|{m.get('video_id', m.get('file'))}|{m.get('cam', '')}"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sources", nargs="*", default=list(cl.VIDEO_SOURCES), choices=cl.VIDEO_SOURCES)
    ap.add_argument("--clips-root", type=Path, help="기본 ml/data/interim/clips")
    ap.add_argument("--limit-videos", type=int, help="소스마다 앞의 영상 N개만(시험용)")
    args = ap.parse_args(argv)

    paths = cl.ClipPaths.default()
    if args.clips_root:
        paths.clips_root = args.clips_root
    specs = {k: v for k, v in data_ms.default_specs().items() if k in args.sources}
    t0 = time.time()
    reps, _ = data_ms.load_all_ms(specs)
    print(f"Rep {len(reps)}개 로드 ({time.time() - t0:.0f}초)", flush=True)
    if args.limit_videos:
        keep, seen = [], {}
        for r in reps:
            ks = seen.setdefault(r.source, [])
            k = _video_key(r)
            if k not in ks and len(ks) < args.limit_videos:
                ks.append(k)
            if k in ks:
                keep.append(r)
        reps = keep

    summary = {}
    for src in args.sources:
        rs = [r for r in reps if r.source == src]
        t1 = time.time()
        res = cl.build_clips(rs, paths, progress=lambda n, m, k: print(f"  {src} 영상 {n}/{m}", flush=True)
                             if n % 20 == 0 else None)
        res["n_reps"] = len(rs)
        res["seconds"] = round(time.time() - t1, 1)
        summary[src] = res
        print(f"{src}: Rep {len(rs)}, 만듦 {res['made']}, 이미 있음 {res['existing']}, missing {len(res['missing'])}, "
              f"failed {len(res['failed'])}, 상자 {res['box_methods']}, 끝 채움 {res['padded']}", flush=True)
    out = Path(paths.clips_root) / "_summary.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    old = json.loads(out.read_text(encoding="utf8")) if out.exists() else {}
    old.update(summary)   # 일부 소스만 돌려도 다른 소스의 앞선 요약은 남긴다
    out.write_text(json.dumps(old, ensure_ascii=False, indent=1), encoding="utf8")
    print(f"요약: {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
