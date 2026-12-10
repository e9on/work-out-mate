"""rescore.py: 가짜 결과 파일로 운동별·kind별 통과율, 형식별 표, CRITERIA 7기준을 확인한다."""
import json

import rescore

GOOD = "무게를 올린 날 덜 굽힘이 늘었습니다. 다음에는 32.5kg으로 돌아가 천천히 굽히십시오. 팔꿈치를 충분히 굽혀 주십시오. 가슴이 바닥 가까이 가도록 내려가면 효과가 더 좋습니다. 호흡도 일정하게 유지하십시오. 반복 사이에 잠시 멈추고 자세를 확인하십시오."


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
    mixed = GOOD + " 스쿼트 자세로 앉으십시오."  # 푸시업 답에 스쿼트 말
    cp = write(tmp_path, CASES[:2], {"f16": [mixed, GOOD]})
    f = rescore.rescore_dir(tmp_path, cp)["formats"]["f16"]
    assert f["other_exercise_rate"] == 0.5
    assert f["ok_rate"] == 0.5  # 다른 운동 말이 섞인 답은 통과가 아니다


def test_criteria_seven_and_judge(tmp_path):
    cp = write(tmp_path, CASES, {"f16": [GOOD] * 4, "base": ["절대 " + GOOD] * 4})
    (tmp_path / "judge.json").write_text(json.dumps({"f16": 0}), encoding="utf-8")
    f = rescore.rescore_dir(tmp_path, cp)["formats"]
    crit = f["f16"]["criteria"]
    assert len(crit) == 7 and [c["no"] for c in crit] == [1, 2, 3, 4, 5, 6, 7]
    assert all(c["ok"] for c in crit) and f["f16"]["criteria_pass"] is True
    assert f["base"]["criteria"][2]["ok"] is False  # 금지어
    assert f["base"]["criteria"][0]["ok"] is None  # 판정 없음 -> 미판정
    assert f["base"]["criteria_pass"] is False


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
    assert m == [("f16", "D:/m/f16.gguf"), ("base", "D:/m/k.gguf"), ("x", str(tmp_path / "x.gguf").replace("\\", "/"))] or \
        [n for n, _ in m] == ["f16", "base", "x"]
    c = CASES[0]
    assert run_eval.user_text(c) == c["user"]
    old = {"input": {"운동": "푸시업"}}
    assert run_eval.user_text(old).startswith("다음 운동 기록으로")
