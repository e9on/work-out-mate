"""저장된 답(raw)에 검사기를 다시 적용해 summary.json을 갱신한다(답을 다시 만들지 않음).

--cases: 채점에 쓸 평가 세트(기본은 이 폴더의 eval_cases.jsonl).
  옛 답은 그 답을 만들 때 쓴 입력으로 채점해야 공정하다. 예(출처가 있던 옛 입력):
    git show ac0d66d:ml/llm_coach/eval_cases.jsonl > old_cases.jsonl
    python rescore.py D:/work-out-mate-data/llm/eval_base --cases old_cases.jsonl
"""
import argparse
import json
from pathlib import Path

from checks import check, summarize, passes

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--cases", default=str(Path(__file__).with_name("eval_cases.jsonl")))
args = ap.parse_args()
out = Path(args.out)
cases = {c["id"]: c for c in (json.loads(l) for l in open(args.cases, encoding="utf-8") if l.strip())}
summary = json.loads((out / "summary.json").read_text(encoding="utf-8"))
for name in list(summary):
    p = out / f"{name}.jsonl"
    rows = [json.loads(l) for l in open(p, encoding="utf-8")]
    for r in rows:
        r["check"] = check(cases[r["id"]], r["raw"])
    p.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    s = summarize(rows); s["pc_gen_tps_median"] = summary[name].get("pc_gen_tps_median"); s["pass"] = passes(s)
    summary[name] = s
(out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
print("rescored", len(summary))
