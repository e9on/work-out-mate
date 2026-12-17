"""T3: 학습·평가 답 전부에 파이썬 fabrication()이 TS fabricationReasons와 같은 판정을 내는지 본다.

사용법: python ml/llm_coach/t3_parity.py <packages/core/scripts/t3-measure.ts가 쓴 all.jsonl>
all.jsonl 한 줄 = {src, id, input(한글 7칸), text(cleanAnswer를 거친 답), ts(TS 사유 목록)}. 데이터라 커밋하지 않는다.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from checks import fabrication  # noqa: E402


def main(path: str) -> int:
    n = bad = 0
    for line in open(path, encoding="utf-8"):
        if not line.strip():
            continue
        r = json.loads(line)
        n += 1
        py = fabrication(r["input"], r["text"])
        if py != r["ts"]:
            bad += 1
            if bad <= 10:
                print(f"다름 {r['id']}: ts={r['ts']} py={py}")
    print(f"{n}줄 중 다른 줄 {bad}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
