"""checks.py의 다른 운동 말 검사(other_exercise). TS core checkAnswer의 otherExercise와 같은 규칙이다."""
import json
from pathlib import Path

import checks

VOCAB_JSON = Path(__file__).resolve().parent.parent / "vocab.json"

PUSHUP = {
    "input": {
        "운동": "푸시업",
        "오늘": {"날짜": "12/10", "세트": "3세트 12·12·10회", "덜 내려감": "34회 중 6회"},
        "지난번": {"날짜": "12/03", "세트": "3세트 12·12·10회", "덜 내려감": "34회 중 1회"},
        "좋아진 점": [],
        "나빠진 점": ["덜 내려감 반복이 1회에서 6회로 늘었습니다"],
        "결론": "다음 운동은 덜 내려감 반복을 줄이는 데 집중하시길 바랍니다",
        "근거": ["효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다"],
    },
    "forbidden": [],
    "must": ["덜 내려감"],
}
OK = ("덜 내려감 반복이 1회에서 6회로 늘었습니다. 효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다. "
      "가슴이 바닥 가까이 가도록 팔꿈치를 충분히 굽히는 것이 중요합니다. 다음 운동은 덜 내려감 반복을 줄이는 데 집중하시길 바랍니다.")


def test_vocab_is_read_from_core_export():
    data = json.loads(VOCAB_JSON.read_text(encoding="utf-8"))
    assert checks.VOCAB == data["vocab"]
    assert checks.NAMES == [tuple(x) for x in data["names"]]
    assert len(checks.VOCAB) == 32
    # 맨몸 작업 새 운동 8개도 낱말이 있다(빈 목록 없음)
    assert all(checks.VOCAB.values())


def test_variant_names_map_to_their_exercise():
    assert checks.exercise_from_name("인클라인 푸시업") == "pushup"
    assert checks.exercise_from_name("친업") == "pullup"
    assert checks.exercise_from_name("인클라인 덤벨 프레스") == "inclineDumbbellPress"
    assert checks.exercise_from_name("사이드 플랭크") == "sidePlank"


def test_pushup_answer_with_squat_word_is_caught():
    bad = OK.replace("다음 운동은", "힘들면 무릎을 굽혀 앉으시길 바랍니다. 다음 운동은")
    assert checks.check(PUSHUP, bad)["other_exercise"] == ["앉"]
    assert checks.check(PUSHUP, OK)["other_exercise"] == []


def test_squat_answer_with_sit_word_passes():
    case = json.loads(json.dumps(PUSHUP))
    case["input"]["운동"] = "맨몸 스쿼트"
    assert checks.check(case, "앉을 때 천천히 내려가십시오.")["other_exercise"] == []


def test_shared_word_in_current_vocab_is_not_checked():
    case = json.loads(json.dumps(PUSHUP))
    case["input"]["운동"] = "매달리기"
    assert checks.check(case, "조금 더 오래 버티십시오.")["other_exercise"] == []
    case["input"]["운동"] = "플랭크"
    assert checks.check(case, "철봉에 매달리십시오.")["other_exercise"] == ["매달", "철봉"]


def test_word_in_input_is_not_checked():
    case = json.loads(json.dumps(PUSHUP))
    case["input"]["근거"].append("앉는 동작과 달리 팔로 밉니다")
    assert checks.check(case, "앉는 동작이 아닙니다.")["other_exercise"] == []


def test_exercise_from_name():
    assert checks.exercise_from_name("바벨 루마니안 데드리프트") == "romanianDeadlift"
    assert checks.exercise_from_name("바벨 데드리프트") == "deadlift"
    assert checks.exercise_from_name("해머 컬") == "hammerCurl"
    assert checks.exercise_from_name("모르는 운동") is None


def test_only_nida_endings_pass_danakka():
    """2026-12-16: 모든 문장은 '다.'로 끝낸다. '~십시오'·'~니까'로 끝난 문장은 끝말 비율을 낮춘다(checkAnswer.ts와 같다)."""
    assert checks.check(PUSHUP, OK)["danakka_ratio"] == 1.0
    old = OK.replace("집중하시길 바랍니다.", "집중하십시오.")
    assert checks.check(PUSHUP, old)["danakka_ratio"] == 0.75
    ask = OK.replace("집중하시길 바랍니다.", "집중하시겠습니까?")
    assert checks.check(PUSHUP, ask)["danakka_ratio"] == 0.75


# 최종 검토 M4: 핵심어·금지어 낱말 맞춤. TS checkAnswer.test.ts와 같은 예문(coach_fabrication_cases.json termCases)을 읽는다
TERM_JSON = Path(__file__).resolve().parents[3] / "packages/core/test/fixtures/coach_fabrication_cases.json"
TERM_CASES = json.loads(TERM_JSON.read_text(encoding="utf-8"))["termCases"]


def test_has_term_cases():
    assert len(TERM_CASES) >= 10
    for c in TERM_CASES:
        assert checks.has_term(c["text"], c["term"]) == c["hit"], c["name"]


def test_check_weight_term_boundary():
    case = {**PUSHUP, "must": ["20kg"], "forbidden": ["60kg을 유지"]}
    r = checks.check(case, OK.replace("다음 운동은", "다음 운동은 120kg으로") + " 160kg을 유지하지 않습니다.")
    assert r["must_ok"] is False
    assert r["forbidden_hits"] == []
    r = checks.check(case, OK.replace("다음 운동은", "다음 운동은 20kg으로") + " 60kg을 유지합니다.")
    assert r["must_ok"] is True
    assert r["forbidden_hits"] == ["60kg을 유지"]
