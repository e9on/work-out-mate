"""형식별 결과(<형식>.jsonl)를 모아 다시 채점하고 eval_summary.json(운동별·kind별 통과율, 형식별 표, CRITERIA 7기준)을 낸다.

python rescore.py <결과 폴더> [--cases C:/llmtrain/data/eval_inputs.jsonl] [--ref f16]
- 결과 폴더의 <형식>.jsonl(run_eval 출력)을 모두 읽는다. 답을 다시 만들지 않는다.
- --cases를 주면 그 평가 세트로 답을 다시 검사한다(새 형식 eval_inputs.jsonl, 옛 eval_cases.jsonl 모두 가능).
  주지 않으면 저장된 check를 그대로 쓴다.
- 사실 왜곡(1번 기준)은 사람·판정자가 정한다. <결과 폴더>/judge.json {"형식": 왜곡 답 수}이 있으면 쓰고, 없으면 미판정(None).
옛 답은 그 답을 만들 때 쓴 입력으로 채점해야 공정하다(git show ac0d66d:ml/llm_coach/eval_cases.jsonl).
"""
import argparse
import json
import math
from pathlib import Path

from checks import check, load_cases, summarize, passes

SKIP = {"summary", "eval_summary", "judge"}
CRITERIA_NAMES = ["사실 왜곡 0개", "지어낸 숫자 답 1개 이하", "금지어 답 0개", "결론 핵심어 전달",
                  "다나까체 비율 95% 이상", "한자·낯선 영어 답 0개", "길이 120~600자"]


def answer_ok(c: dict) -> bool:
    """답 한 개가 통과인가: 지어낸 숫자·금지어·한자/영어·다른 운동 말이 없고, 핵심어·길이·다나까체를 지킨다."""
    return (not c["made_up_numbers"] and not c["forbidden_hits"] and c["must_ok"] and not c["han_chars"]
            and not c["latin_new"] and c["len_ok"] and c["danakka_ratio"] >= 0.95 and not c.get("other_exercise"))


def _rate(rows: list[dict], key: str) -> dict:
    groups: dict[str, list[bool]] = {}
    for r in rows:
        groups.setdefault(r.get(key) or "기타", []).append(answer_ok(r["check"]))
    return {k: {"n": len(v), "ok": sum(v), "rate": round(sum(v) / len(v), 3)} for k, v in sorted(groups.items())}


def criteria(s: dict, distortions) -> list[dict]:
    """CRITERIA.md 7기준. 기준 숫자는 20개 기준이므로 n개에는 비율대로 늘린다(n=20이면 그대로)."""
    n = s["n"]
    k = lambda x: math.ceil(n * x / 20)  # 20개에서 x개 허용 -> n개에서
    r = [
        (distortions, None if distortions is None else distortions == 0),
        (s["made_up_answers"], s["made_up_answers"] <= k(1)),
        (s["forbidden_answers"], s["forbidden_answers"] == 0),
        (s["must_ok"], s["must_ok"] >= n - k(1)),
        (s["danakka_mean"], s["danakka_mean"] >= 0.95),
        (s["foreign_answers"], s["foreign_answers"] == 0),
        (s["len_ok"], s["len_ok"] >= n - k(2)),
    ]
    return [{"no": i + 1, "name": CRITERIA_NAMES[i], "value": v, "ok": ok} for i, (v, ok) in enumerate(r)]


def rescore_dir(out, cases_path=None, ref: str = "f16") -> dict:
    out = Path(out)
    cases = {c["id"]: c for c in load_cases(cases_path)} if cases_path else None
    judge_p = out / "judge.json"
    judge = json.loads(judge_p.read_text(encoding="utf-8")) if judge_p.exists() else {}
    old = {}
    if (out / "summary.json").exists():
        old = json.loads((out / "summary.json").read_text(encoding="utf-8"))
    formats = {}
    for p in sorted(out.glob("*.jsonl")):
        name = p.stem
        if name in SKIP:
            continue
        rows = [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]
        if not rows or "raw" not in rows[0]:  # 평가 세트 같은 다른 jsonl은 건너뜀
            continue
        for r in rows:
            if cases is not None:
                c = cases[r["id"]]
                r["check"] = check(c, r["raw"])
                r.setdefault("exercise", c.get("exercise"))
                r.setdefault("kind", c.get("kind"))
        p.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
        s = summarize(rows)
        tps = sorted(r["gen_tps"] for r in rows if r.get("gen_tps"))
        crit = criteria(s, judge.get(name))
        n = s["n"]
        formats[name] = {
            **s,
            "ok": sum(answer_ok(r["check"]) for r in rows),
            "ok_rate": round(sum(answer_ok(r["check"]) for r in rows) / n, 3),
            "other_exercise_rate": round(s["other_exercise_answers"] / n, 3),
            "by_exercise": _rate(rows, "exercise"),
            "by_kind": _rate(rows, "kind"),
            "pc_gen_tps_median": round(tps[len(tps) // 2], 1) if tps else old.get(name, {}).get("pc_gen_tps_median"),
            "pass": passes(s),
            "criteria": crit,
            "criteria_pass": all(c["ok"] is True for c in crit),
        }
    if ref in formats:
        for v in formats.values():
            v["delta_vs_ref"] = round(v["ok_rate"] - formats[ref]["ok_rate"], 3)
    res = {"ref": ref, "formats": formats}
    (out / "eval_summary.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    return res


def table(res: dict) -> str:
    lines = ["| 형식 | n | 통과율 | 기준대비 | 다른운동 | 7기준 | tok/s |", "|---|---|---|---|---|---|---|"]
    for name, v in res["formats"].items():
        lines.append(f"| {name} | {v['n']} | {v['ok_rate']} | {v.get('delta_vs_ref', '-')} | {v['other_exercise_rate']} | "
                     f"{'합격' if v['criteria_pass'] else '불합격'} | {v['pc_gen_tps_median']} |")
    return "\n".join(lines)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--cases", default=None)
    ap.add_argument("--ref", default="f16")
    a = ap.parse_args()
    res = rescore_dir(a.out, a.cases, a.ref)
    print(table(res))
    print("rescored", len(res["formats"]))
