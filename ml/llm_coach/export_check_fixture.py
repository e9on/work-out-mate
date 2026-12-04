"""TS 답 검사(packages/core/src/coach/checkAnswer.ts)가 파이썬 checks.check()와 같은지 보는 픽스처를 만든다.

eval_base 답 240개 중 60개(seed 0)를 골라 파이썬 판정과 사실 왜곡 판정(judge/result_*.jsonl)을 붙인다.
답들은 근거 출처가 있던 옛 평가 세트(커밋 ac0d66d)로 만들어졌으므로 facts·판정은 그 옛 입력으로 계산한다.

실행: python ml/llm_coach/export_check_fixture.py D:/work-out-mate-data/llm/eval_base
"""
import json
import random
import subprocess
import sys
from pathlib import Path

from checks import check

OLD_COMMIT = "ac0d66d"
HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
OUT = REPO / "packages/core/test/fixtures/coach_check_cases.json"


def old_cases() -> dict:
    txt = subprocess.run(["git", "show", f"{OLD_COMMIT}:ml/llm_coach/eval_cases.jsonl"], cwd=REPO,
                         capture_output=True, check=True).stdout.decode("utf-8")
    return {c["id"]: c for c in (json.loads(l) for l in txt.splitlines() if l.strip())}


def main(base: Path) -> None:
    cases = old_cases()
    key = json.loads((base / "judge/key.json").read_text(encoding="utf-8"))
    bid_of = {(v["model"], v["case"]): b for b, v in key.items()}
    judge = {}
    for i in range(3):
        for l in open(base / f"judge/result_{i}.jsonl", encoding="utf-8"):
            if l.strip():
                r = json.loads(l)
                judge[r["bid"]] = {"distortion": r["distortion"], "types": r["types"]}
    answers = []
    for p in sorted(base.glob("*.jsonl")):
        for l in open(p, encoding="utf-8"):
            if l.strip():
                r = json.loads(l)
                answers.append((p.stem, r["id"], r["raw"]))
    pick = random.Random(0).sample(answers, 60)
    out = []
    for model, cid, raw in pick:
        c = cases[cid]
        bid = bid_of[(model, cid)]
        out.append({
            "bid": bid, "model": model, "id": cid, "raw": raw,
            "facts": {**c["input"], "mustTerms": c["must"], "forbidden": c["forbidden"], "kind": "keepGoing"},
            "py": check(c, raw),
            "judge": judge[bid],
        })
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("wrote", len(out), OUT, "distortion", sum(1 for x in out if x["judge"]["distortion"]))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
