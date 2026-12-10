"""형식별 결과(<형식>.jsonl)를 모아 다시 채점하고 eval_summary.json(운동별·kind별 통과율, 형식별 표, CRITERIA 7기준)을 낸다.

python rescore.py <결과 폴더> [--cases C:/llmtrain/data/eval_inputs.jsonl] [--ref f16] [--ts-checked-dir <폴더>]
- 결과 폴더의 <형식>.jsonl(run_eval 출력)을 모두 읽는다. 답을 다시 만들지 않는다.
- --cases를 주면 그 평가 세트로 답을 다시 검사한다(새 형식 eval_inputs.jsonl, 옛 eval_cases.jsonl 모두 가능).
  주지 않으면 저장된 check를 그대로 쓴다.
- 사실 왜곡(1번 기준)은 사람·판정자가 정한다. <결과 폴더>/judge.json {"형식": 왜곡 답 수}이 있으면 쓰고, 없으면 미판정(None).
- 답 통과(ok)의 기준은 TS coach-check 결과(<ts 폴더>/<형식>.checked.jsonl, 줄마다 {id,key,ok,reasons,text})다.
  --ts-checked-dir에 그 파일이 있으면 ok는 TS ok로 센다(방향·판정 뒤집힘 검사는 TS에만 있다).
  없으면 Python answer_ok로 대신한다. 이것은 TS보다 느슨하다: 방향어·판정 뒤집힘 검사가 없다.
- 7기준 합격(criteria_pass)은 20개 세트(eval_cases.jsonl)에서만 낸다. 그 밖(예: 170개)은 criteria_reference(floor 비례, 참고용)만 내고 합격은 None이다.
- 운동별·kind별 통과율에는 사실 왜곡 판정이 들어 있지 않다(왜곡 판정 제외).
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
    return (not c["made_up_numbers"] and not c["forbidden_hits"] and not c.get("markdown") and not c.get("citation") and c["must_ok"] and not c["han_chars"]
            and not c["latin_new"] and c["len_ok"] and c["danakka_ratio"] >= 0.95 and not c.get("other_exercise"))


def _rate(rows: list[dict], key: str, oks: list[bool]) -> dict:
    groups: dict[str, list[bool]] = {}
    for r, ok in zip(rows, oks):
        groups.setdefault(r.get(key) or "기타", []).append(ok)
    return {k: {"n": len(v), "ok": sum(v), "rate": round(sum(v) / len(v), 3)} for k, v in sorted(groups.items())}


def criteria(s: dict, distortions) -> list[dict]:
    """CRITERIA.md 7기준. 기준 숫자는 20개 기준이다. n이 20이 아니면 floor 비례(참고용, n=20이면 그대로)."""
    n = s["n"]
    k = lambda x: math.floor(n * x / 20)  # 20개에서 x개 허용 -> n개에서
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


def rescore_dir(out, cases_path=None, ref: str = "f16", ts_dir=None) -> dict:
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
                r["exercise"] = c.get("exercise")
                r["kind"] = c.get("kind")
        p.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
        s = summarize(rows)
        ts = None
        if ts_dir and (Path(ts_dir) / f"{name}.checked.jsonl").exists():
            ts = {}
            for l in open(Path(ts_dir) / f"{name}.checked.jsonl", encoding="utf-8"):
                if l.strip():
                    x = json.loads(l)
                    ts.setdefault(x["id"], bool(x["ok"]))
        oks = [ts.get(r["id"], False) if ts is not None else answer_ok(r["check"]) for r in rows]
        tps = sorted(r["gen_tps"] for r in rows if r.get("gen_tps"))
        crit = criteria(s, judge.get(name))
        n = s["n"]
        official = n == 20 and (cases_path is None or Path(cases_path).name == "eval_cases.jsonl")
        formats[name] = {
            **s,
            "ok_source": "ts" if ts is not None else "python",
            "ts_missing": sum(1 for r in rows if r["id"] not in ts) if ts is not None else None,
            "ok": sum(oks),
            "ok_rate": round(sum(oks) / n, 3),
            "other_exercise_rate": round(s["other_exercise_answers"] / n, 3),
            "by_exercise": _rate(rows, "exercise", oks),
            "by_kind": _rate(rows, "kind", oks),
            "pc_gen_tps_median": round(tps[len(tps) // 2], 1) if tps else old.get(name, {}).get("pc_gen_tps_median"),
            "python_prelim_pass": passes(s),  # 옛 초안 기준(참고). 합격 판정은 criteria_pass
            ("criteria" if official else "criteria_reference"): crit,
            "criteria_pass": all(c["ok"] is True for c in crit) if official else None,
        }
    if ref in formats:
        for v in formats.values():
            v["delta_vs_ref"] = round(v["ok_rate"] - formats[ref]["ok_rate"], 3)
            a = v.get("criteria") or v.get("criteria_reference")
            b = formats[ref].get("criteria") or formats[ref].get("criteria_reference")
            v["delta_criteria_vs_ref"] = {str(x["no"]): round(x["value"] - y["value"], 3) for x, y in zip(a, b)
                                          if x["value"] is not None and y["value"] is not None}
    res = {"ref": ref, "formats": formats}
    (out / "eval_summary.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    return res


def table(res: dict) -> str:
    lines = ["(통과율에 사실 왜곡 판정은 들어 있지 않다. 7기준 합격은 20개 세트에서만 낸다.)",
             "| 형식 | n | 통과율 | 기준대비 | 다른운동 | 7기준 | tok/s |", "|---|---|---|---|---|---|---|"]
    for name, v in res["formats"].items():
        lines.append(f"| {name} | {v['n']} | {v['ok_rate']} | {v.get('delta_vs_ref', '-')} | {v['other_exercise_rate']} | "
                     f"{ {True: '합격', False: '불합격', None: '참고만'}[v['criteria_pass']] } | {v['pc_gen_tps_median']} |")
    return "\n".join(lines)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--cases", default=None)
    ap.add_argument("--ref", default="f16")
    ap.add_argument("--ts-checked-dir", default=None, help="TS coach-check 결과 <형식>.checked.jsonl 폴더")
    a = ap.parse_args()
    res = rescore_dir(a.out, a.cases, a.ref, a.ts_checked_dir)
    print(table(res))
    print("rescored", len(res["formats"]))
