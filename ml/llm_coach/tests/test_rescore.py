"""rescore.py: 가짜 결과 파일로 운동별·kind별 통과율, 형식별 표, CRITERIA 7기준을 확인한다."""
import json

import rescore

# 최종 검토 M8: answer_ok가 지어낸 말 검사도 보므로, 입력에 없는 권유를 덧붙이지 않은 답이어야 통과다
GOOD = ("오늘 운동은 32.5kg 무게로 기록되어 있습니다. 오늘 기록에는 무게 하나만 적혀 있습니다. 세트와 반복 수는 이번 기록에 들어 있지 않습니다. "
        "그래서 오늘은 무게 기록만 확인했습니다. 지난번 기록도 이번 입력에는 없습니다. 다음 기록이 쌓이면 더 자세히 비교할 수 있습니다.")


def case(i, ex, kind, name="푸시업"):
    return {"id": i, "exercise": ex, "kind": kind, "source": "synthetic",
            "user": "다음 운동 기록으로 코치 말을 써 주십시오.\n" + json.dumps({"운동": name, "오늘": {"무게": "32.5kg"}}, ensure_ascii=False),
            "facts": {"운동": name, "오늘": {"무게": "32.5kg"}}, "mustTerms": ["32.5kg"], "forbidden": ["절대"]}


CASES = [case("a1", "pushup", "camera"), case("a2", "pushup", "first"),
         case("b1", "squat", "camera", "스쿼트"), case("b2", "squat", "first", "스쿼트")]


def write(tmp, cases, answers):
    """answers: {형식: [답 4개]} -> 결과 파일 <형식>.jsonl"""
    cp = tmp / "cases.jsonl"
    cp.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cases), encoding="utf-8")
    for fmt, ans in answers.items():
        rows = [{"id": c["id"], "exercise": c["exercise"], "kind": c["kind"], "raw": a, "text": a,
                 "sec": 1.0, "gen_tps": 10.0 + len(fmt), "tokens": 50} for c, a in zip(cases, ans)]
        (tmp / f"{fmt}.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    return cp


def test_per_exercise_kind_and_format_table(tmp_path):
    bad = "절대 하지 마십시오."  # 금지어 + 길이 부족 + 핵심어 없음
    cp = write(tmp_path, CASES, {"f16": [GOOD, GOOD, GOOD, bad], "q4_0": [GOOD, bad, bad, bad], "base": [bad] * 4})
    res = rescore.rescore_dir(tmp_path, cp)
    f = res["formats"]
    assert set(f) == {"f16", "q4_0", "base"}
    assert f["f16"]["ok_rate"] == 0.75
    assert f["f16"]["by_exercise"]["pushup"] == {"n": 2, "ok": 2, "rate": 1.0}
    assert f["f16"]["by_exercise"]["squat"]["rate"] == 0.5
    assert f["f16"]["by_kind"]["first"]["rate"] == 0.5
    assert f["q4_0"]["by_exercise"]["pushup"]["rate"] == 0.5
    assert f["base"]["ok_rate"] == 0.0
    # 기준 형식(f16) 대비 점수 차이
    assert f["q4_0"]["delta_vs_ref"] == round(0.25 - 0.75, 3)
    assert f["f16"]["delta_vs_ref"] == 0.0
    assert (tmp_path / "eval_summary.json").exists()
    saved = json.loads((tmp_path / "eval_summary.json").read_text(encoding="utf-8"))
    assert saved["formats"]["f16"]["ok_rate"] == 0.75


def test_other_exercise_ratio(tmp_path):
    mixed = GOOD + " 스쿼트 자세로 앉으시길 바랍니다."  # 푸시업 답에 스쿼트 말
    cp = write(tmp_path, CASES[:2], {"f16": [mixed, GOOD]})
    f = rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]
    assert f["other_exercise_rate"] == 0.5
    assert f["ok_rate"] == 0.5  # 다른 운동 말이 섞인 답은 통과가 아니다


def twenty(tmp, ans):
    cases = [case(f"c{i}", "pushup", "camera") for i in range(20)]
    cp = tmp / "eval_cases.jsonl"
    cp.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cases), encoding="utf-8")
    for fmt, a in ans.items():
        rows = [{"id": c["id"], "raw": a, "text": a} for c in cases]
        (tmp / f"{fmt}.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    return cp


def test_criteria_official_only_for_20(tmp_path):
    cp = twenty(tmp_path, {"f16": GOOD, "base": "절대 " + GOOD})
    (tmp_path / "judge.json").write_text(json.dumps({"f16": 0}), encoding="utf-8")
    f = rescore.rescore_dir(tmp_path, cp)["formats"]
    crit = f["f16"]["criteria"]
    assert [c["no"] for c in crit] == [1, 2, 3, 4, 5, 6, 7] and all(c["ok"] for c in crit)
    assert f["f16"]["criteria_pass"] is True and "pass" not in f["f16"]
    assert f["base"]["criteria"][2]["ok"] is False and f["base"]["criteria"][0]["ok"] is None
    assert f["base"]["criteria_pass"] is False
    assert f["f16"]["delta_criteria_vs_ref"]["3"] == 0


def test_criteria_n170_reference_only_floor():
    s = {"n": 170, "made_up_answers": 8, "forbidden_answers": 0, "must_ok": 162, "danakka_mean": 0.99,
         "foreign_answers": 0, "len_ok": 154}
    c = rescore.criteria(s, 0)
    # floor: 지어낸 숫자 <= 8, 핵심어 >= 162, 길이 >= 170-17=153
    assert c[1]["ok"] and c[3]["ok"] and c[6]["ok"]
    s20 = {**s, "n": 20, "made_up_answers": 2, "must_ok": 18, "len_ok": 17}
    c = rescore.criteria(s20, 0)
    assert not c[1]["ok"] and not c[3]["ok"] and not c[6]["ok"]


def test_n170_gives_no_pass(tmp_path):
    cp = write(tmp_path, CASES, {"f16": [GOOD] * 4})
    f = rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]
    assert f["criteria_pass"] is None and "criteria" not in f and len(f["criteria_reference"]) == 7


def test_ts_checked_decides_ok(tmp_path):
    cp = write(tmp_path, CASES, {"f16": [GOOD] * 4})
    ts = tmp_path / "ts"
    ts.mkdir()
    (ts / "f16.checked.jsonl").write_text("".join(json.dumps({"id": c["id"], "key": "k", "ok": i < 1, "reasons": [], "text": GOOD}) + "\n"
                                                 for i, c in enumerate(CASES)), encoding="utf-8")
    f = rescore.rescore_dir(tmp_path, cp, ts_dir=ts)["formats"]["f16"]
    assert f["ok_source"] == "ts" and f["ok"] == 1 and f["by_exercise"]["pushup"]["ok"] == 1


def test_python_ok_rejects_markdown_and_citation(tmp_path):
    md = GOOD + "\n- 목록 항목입니다."
    cp = write(tmp_path, CASES[:1], {"f16": [md]})
    assert rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]["ok"] == 0


def test_exercise_filled_from_cases_even_if_none(tmp_path):
    cp = write(tmp_path, CASES[:1], {"f16": [GOOD]})
    p = tmp_path / "f16.jsonl"
    r = json.loads(p.read_text(encoding="utf-8"))
    r["exercise"] = None
    p.write_text(json.dumps(r, ensure_ascii=False) + "\n", encoding="utf-8")
    assert "pushup" in rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]["by_exercise"]


def test_real_shape_facts_english_is_caught():
    import checks
    facts = {"운동": "푸시업", "오늘": {"무게": "32.5kg"}, "지난번": {}, "좋아진 점": [], "나빠진 점": [],
             "결론": "계속하십시오", "근거": [], "kind": "keepGoing", "mustTerms": ["32.5kg"], "forbidden": []}
    c = {"id": "x", "exercise": "pushup", "kind": "keepGoing", "user": "다음 운동 기록으로 코치 말을 써 주십시오.\n{}",
         "facts": facts, "mustTerms": ["32.5kg"], "forbidden": []}
    assert set(checks.normalize_case(c)["input"]) == set(checks.KOREAN_KEYS)
    r = checks.check(c, "keepGoing 하십시오. 32.5kg을 유지하십시오.")
    assert "keepGoing" in r["latin_new"]


def test_old_case_format_still_works(tmp_path):
    old = {"id": "o1", "input": {"운동": "푸시업", "오늘": {"무게": "32.5kg"}}, "must": ["32.5kg"], "forbidden": []}
    cp = tmp_path / "old.jsonl"
    cp.write_text(json.dumps(old, ensure_ascii=False) + "\n", encoding="utf-8")
    (tmp_path / "f16.jsonl").write_text(json.dumps({"id": "o1", "raw": GOOD, "text": GOOD}, ensure_ascii=False) + "\n", encoding="utf-8")
    f = rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]
    assert f["ok_rate"] == 1.0 and f["by_exercise"] == {"기타": {"n": 1, "ok": 1, "rate": 1.0}}


def test_run_eval_helpers(tmp_path):
    import run_eval
    (tmp_path / "x.gguf").write_text("")
    m = run_eval.parse_models(["f16=D:/m/f16.gguf", "base=D:/m/k.gguf", str(tmp_path / "*.gguf").replace("\\", "/")])
    assert m[:2] == [("f16", "D:/m/f16.gguf"), ("base", "D:/m/k.gguf")]
    assert m[2][0] == "x" and m[2][1].replace("\\", "/").endswith("x.gguf")
    assert run_eval.should_skip({"cases": "A", "n": 170}, "A", 170, 0)
    assert not run_eval.should_skip({"cases": "A", "n": 3}, "A", 170, 0)
    assert not run_eval.should_skip({"cases": "B", "n": 170}, "A", 170, 0)
    assert not run_eval.should_skip({"cases": "A", "n": 170}, "A", 170, 3)
    assert not run_eval.should_skip(None, "A", 170, 0)
    c = CASES[0]
    assert run_eval.user_text(c) == c["user"]
    old = {"input": {"운동": "푸시업"}}
    assert run_eval.user_text(old).startswith("다음 운동 기록으로")


def test_official_by_file_name(tmp_path):
    """공식 합격은 파일 이름이 eval_cases.jsonl 또는 eval_cases_b.jsonl인 n=20일 때만. --cases 없으면 summary.json의 경로 이름을 본다."""
    cp = twenty(tmp_path, {"f16": GOOD})
    other = tmp_path / "mine.jsonl"
    other.write_text(cp.read_text(encoding="utf-8"), encoding="utf-8")
    assert rescore.rescore_dir(tmp_path, other)["formats"]["f16"]["criteria_pass"] is None
    b = tmp_path / "eval_cases_b.jsonl"
    b.write_text(cp.read_text(encoding="utf-8"), encoding="utf-8")
    f = rescore.rescore_dir(tmp_path, b)["formats"]["f16"]
    assert f["criteria_pass"] is not None and f["set"] == "B"
    # --cases 없이: 기록이 없으면 공식 아님, 공식 세트 경로가 기록돼 있으면 공식
    assert rescore.rescore_dir(tmp_path)["formats"]["f16"]["criteria_pass"] is None
    (tmp_path / "summary.json").write_text(json.dumps({"f16": {"cases": str(cp)}}), encoding="utf-8")
    assert rescore.rescore_dir(tmp_path)["formats"]["f16"]["set"] == "A"
    (tmp_path / "summary.json").write_text(json.dumps({"f16": {"cases": str(other)}}), encoding="utf-8")
    assert rescore.rescore_dir(tmp_path)["formats"]["f16"]["criteria_pass"] is None


def test_combine_both_sets_must_pass():
    def res(**p):
        return {"formats": {k: {"criteria_pass": v} for k, v in p.items()}}
    comb = rescore.combine_sets({"A": res(f16=True, q4=True, q5=False, q8=None), "B": res(f16=True, q4=False, q5=True, q8=True)})
    assert {k: v["pass"] for k, v in comb.items()} == {"f16": True, "q4": False, "q5": False, "q8": None}
    assert "최종" in rescore.combined_table(comb)
    assert rescore.combine_sets({"A": res(f16=True), "B": res()})["f16"]["pass"] is None


def test_limit_run_does_not_overwrite_and_is_not_a_format(tmp_path):
    import run_eval
    assert run_eval.result_stem("f16", 0) == "f16" and run_eval.result_stem("f16", 3) == "f16.limit"
    cp = twenty(tmp_path, {"f16": GOOD})
    (tmp_path / "f16.limit.jsonl").write_text(json.dumps({"id": "c0", "raw": GOOD, "text": GOOD}) + "\n", encoding="utf-8")
    assert set(rescore.rescore_dir(tmp_path, cp)["formats"]) == {"f16"}


def test_fabrication_fails_answer_ok(tmp_path):
    """최종 검토 M8: 지어낸 말(입력에 없는 권유 = extraAdvice)이 든 답은 Python 채점에서도 통과가 아니다."""
    extra = GOOD + " 다음에는 32.5kg으로 돌아가 천천히 굽히시길 바랍니다. 팔꿈치를 충분히 굽혀 주시길 바랍니다."
    assert "extraAdvice" in rescore.check(CASES[0], extra)["fabrication"]
    cp = write(tmp_path, CASES[:2], {"f16": [extra, GOOD]})
    f = rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]
    assert f["ok_rate"] == 0.5
