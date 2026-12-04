"""Penn Action 라벨(.mat)에서 {clip, action, pose} 목록 JSON을 만든다.

사용법(받은 데이터 파일을 읽으므로 반드시 -I로 실행):
    python -I ml/scripts/penn_index.py <labels 폴더> <출력 index.json>
예:
    python -I ml/scripts/penn_index.py D:/work-out-mate-data/ml-data/raw/penn_action/Penn_Action/labels D:/work-out-mate-data/ml-data/review/penn_index.json

scipy.io.loadmat만 쓴다(새 패키지 설치 없음). 출력은 데이터셋 파생물이라 git에 넣지 않는다.
"""
import json
import sys
from pathlib import Path

from scipy.io import loadmat


def _text(v) -> str:
    # loadmat은 문자열을 배열로 감싸 돌려준다
    while hasattr(v, "shape") and getattr(v, "size", 0) >= 1 and not isinstance(v, str):
        v = v.flat[0]
    return str(v)


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 1
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    out = []
    for f in sorted(src.glob("*.mat")):
        try:
            m = loadmat(str(f))
            out.append({"clip": f.stem, "action": _text(m["action"]), "pose": _text(m["pose"])})
        except Exception as e:  # 깨진 .mat 하나가 전체를 막지 않게 건너뛴다
            print(f"건너뜀: {f.name} ({e})", file=sys.stderr)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"{len(out)}개 클립 -> {dst}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
