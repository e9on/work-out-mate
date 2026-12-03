"""저장된 답(raw)에 검사기를 다시 적용해 summary.json을 갱신한다(답을 다시 만들지 않음)."""
import json, sys
from pathlib import Path
from checks import check, summarize, passes
out = Path(sys.argv[1])
cases = {c["id"]: c for c in (json.loads(l) for l in open(Path(__file__).with_name("eval_cases.jsonl"), encoding="utf-8") if l.strip())}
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
