"""교사·판정 지시서에 v3 새 이름 규칙이 들어 있는지 본다."""
from pathlib import Path

LLM_COACH = Path(__file__).resolve().parent.parent
TEACHER = (LLM_COACH / "teacher_prompt.md").read_text(encoding="utf-8")
JUDGE = (LLM_COACH / "judge_prompt.md").read_text(encoding="utf-8")


def test_teacher_has_v3_rules():
    for needle in ("얼터네이트", "양쪽 합", "덤벨 하나에", "N세트 중 M세트", "바벨 컬", "M세트를 했다"):
        assert needle in TEACHER, needle
    # 판정 못 한 결론은 버티기 운동이면 N세트로 쓴다는 예시
    assert "N세트를 판정하지 못했습니다" in TEACHER


def test_judge_has_v3_rules():
    for needle in ("얼터네이트", "양쪽 합", "바벨 컬"):
        assert needle in JUDGE, needle


def test_teacher_has_v3b_rules():
    for needle in ("짧은 보폭보다", "올라간 만큼", "모든 항목에서 좋아졌습니다", "메모해 두십시오"):
        assert needle in TEACHER, needle


def test_judge_has_v3b_rules():
    for needle in ("짧은 보폭보다", "올라간 만큼", "모든 항목에서 좋아졌다", "메모해 두면"):
        assert needle in JUDGE, needle


def test_teacher_has_v3c_rules():
    for needle in ("입력이 붙인 항목에만", "가장 눈에 띕니다", "좋은 기준이 됩니다", "같은 수준으로 보는 것이 알맞습니다"):
        assert needle in TEACHER, needle


def test_judge_has_v3c_rules():
    for needle in ("올린 뒤\" 뒤에 다른 항목", "가장 눈에 띕니다", "좋은 기준이 됩니다", "자세는 지켜냈습니다"):
        assert needle in JUDGE, needle


def test_prompts_ban_comparison_basis_phrase():
    assert "비교의 기준이 됩니다" in TEACHER
    assert "비교의 기준이 됩니다" in JUDGE


def test_prompts_ban_filler_and_weight_down_sequence():
    for needle in ("채움 문장", "감각을 잊지 않고", "낮추고 나서"):
        assert needle in TEACHER, needle
    for needle in ("감각을 잊지 않고", "낮추고 나서", "올렸는데도"):
        assert needle in JUDGE, needle
