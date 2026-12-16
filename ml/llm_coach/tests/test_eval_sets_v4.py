"""coach-v4 T4: 새 평가 세트를 run_eval·checks·rescore가 그대로 읽고, build_sft가 v4 경로(따로 둔 val 몫)와 TS 지시문으로 조립하는지 본다."""
import hashlib
import json
import re
from pathlib import Path

import build_sft
import rescore
import run_eval
from checks import check, load_cases
from prompt import SYSTEM, user_message

HERE = Path(__file__).resolve().parent.parent
V4 = {"eval_cases_v4a.jsonl": 20, "eval_cases_v4b.jsonl": 20, "eval_cases_v4c.jsonl": 20, "eval_cases_v4d.jsonl": 40}


def test_v4_sets_load_and_check():
    for name, n in V4.items():
        cases = load_cases(HERE / name)
        assert len(cases) == n, name
        for c in cases:
            # run_eval이 모델에 보내는 말 = 입력으로 만든 사용자 메시지(TS coachUserMessage와 같은 모양)
            assert run_eval.user_text(c) == user_message(c["input"])
            assert c["must"] is not None and isinstance(c["forbidden"], list)
            # 결론을 그대로 옮긴 답은 핵심어 검사를 통과한다
            r = check(c, c["input"]["결론"] + ".")
            assert r["must_ok"], c["id"]
            assert not r["made_up_numbers"], c["id"]



# 옛 세트는 동결: 내용이 한 글자라도 바뀌면 걸린다(줄바꿈 \r\n은 \n으로 맞춰 센다). T4 수정 1회차에서 줄 수 검사를 해시로 바꿈.
OLD_SET_SHA1 = {
    "eval_cases.jsonl": "5c4bef49c70193e4768d0b5cb26c947161c5c9c8",
    "eval_cases_b.jsonl": "802fff1b00ab023515f9c5a2fc01544082098c02",
    "eval_cases_c.jsonl": "794da842a8c4ec99eafca124ca3770b5da85540a",
}


def test_old_sets_frozen_by_hash():
    for name, want in OLD_SET_SHA1.items():
        data = (HERE / name).read_bytes().replace(b"\r\n", b"\n")
        assert hashlib.sha1(data).hexdigest() == want, name


def test_v4_sets_are_official_in_rescore(tmp_path):
    good = ("무게를 올린 날 덜 굽힘이 늘었습니다. 다음에는 32.5kg으로 돌아가 천천히 굽히시길 바랍니다. 팔꿈치를 충분히 굽혀 주시길 바랍니다. "
            "가슴이 바닥 가까이 가도록 내려가면 효과가 더 좋습니다. 호흡도 일정하게 유지하시길 바랍니다.")
    for name, n, label in (("eval_cases_v4a.jsonl", 20, "A4"), ("eval_cases_v4d.jsonl", 40, "D4")):
        d = tmp_path / label
        d.mkdir()
        cases = [{"id": f"c{i}", "exercise": "pushup", "kind": "camera", "input": {"운동": "푸시업", "오늘": {"무게": "32.5kg"}},
                  "must": ["32.5kg"], "forbidden": []} for i in range(n)]
        cp = d / name
        cp.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cases), encoding="utf-8")
        (d / "f16.jsonl").write_text("".join(json.dumps({"id": c["id"], "raw": good, "text": good}, ensure_ascii=False) + "\n" for c in cases), encoding="utf-8")
        f = rescore.rescore_dir(d, cp)["formats"]["f16"]
        assert f["set"] == label and f["criteria_pass"] is not None and "criteria" in f
        # 개수가 다르면 공식이 아니다
        short = d / "short" / name
        short.parent.mkdir()
        short.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cases[:-1]), encoding="utf-8")
        (short.parent / "f16.jsonl").write_text("".join(json.dumps({"id": c["id"], "raw": good, "text": good}, ensure_ascii=False) + "\n" for c in cases[:-1]), encoding="utf-8")
        assert rescore.rescore_dir(short.parent, short)["formats"]["f16"]["criteria_pass"] is None
    res = lambda label, v: {"formats": {"f16": {"set": label, "criteria_pass": v}}}
    sets = rescore.combine_labels([res("A4", True), res("B4", True), res("C4", True), res("D4", False)])
    assert list(sets) == ["A4", "B4", "C4", "D4"]
    assert rescore.combine_sets(sets)["f16"]["pass"] is False
    assert list(rescore.combine_labels([res(None, True), res("A4", True), res("A4", True)])) == ["세트1", "A4", "세트3"]


def _write(p: Path, rows):
    p.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")


def test_build_sft_val_inputs(tmp_path):
    train = [{"id": f"train-{i:04d}", "exercise": "squat", "kind": "first", "user": f"학습 {i}"} for i in range(30)]
    val = [{"id": f"val-{i:04d}", "exercise": "pushup", "kind": "first", "user": f"검증 {i}"} for i in range(3)]
    rows = train + val
    _write(tmp_path / "train.jsonl", train)
    _write(tmp_path / "val.jsonl", val)
    _write(tmp_path / "chk.jsonl", [{"id": r["id"], "ok": True, "reasons": [], "text": f"답 {r['id']}"} for r in rows])
    _write(tmp_path / "jdg.jsonl", [{"id": r["id"], "key": build_sft.answer_key(f"답 {r['id']}"), "distortion": False} for r in rows])
    s = build_sft.build([tmp_path / "train.jsonl"], tmp_path / "chk.jsonl", tmp_path / "jdg.jsonl", tmp_path / "out", tmp_path / "val.jsonl")
    assert (s["train"], s["val"]) == (30, 3)
    got = [json.loads(l) for l in open(tmp_path / "out" / "sft_val.jsonl", encoding="utf-8")]
    assert sorted(x["messages"][1]["content"] for x in got) == ["검증 0", "검증 1", "검증 2"]
    assert all(x["messages"][0]["content"] == SYSTEM for x in got)
    # 같은 id가 학습 입력에도 있으면 멈춘다
    _write(tmp_path / "val2.jsonl", [train[0]])
    try:
        build_sft.build([tmp_path / "train.jsonl"], tmp_path / "chk.jsonl", tmp_path / "jdg.jsonl", tmp_path / "out2", tmp_path / "val2.jsonl")
        raise AssertionError("겹친 id를 받아들였다")
    except ValueError as e:
        assert "train-0000" in str(e)


def test_system_matches_ts_coach_system():
    """조립에 쓰는 지시문(system_prompt.txt)이 앱 TS COACH_SYSTEM과 글자 단위로 같다(새 말투 '다.' 규칙 포함)."""
    ts = (HERE.parent.parent / "packages/core/src/coach/prompt.ts").read_text(encoding="utf-8")
    m = re.search(r"export const COACH_SYSTEM = `(.*?)`;", ts, re.S)
    assert m and m.group(1) == SYSTEM == build_sft.SYSTEM
    assert "'~하시길 바랍니다'" in SYSTEM and "'다.'로 끝내십시오" in SYSTEM
