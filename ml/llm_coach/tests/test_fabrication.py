"""T3 지어냄 검사: core 예문(coach_fabrication_cases.json)에 TS fabricationReasons와 같은 판정을 내는지 본다."""
import json
from pathlib import Path

import pytest

from checks import FABRICATION_REASONS, check, fabrication

CASES_JSON = Path(__file__).resolve().parents[3] / "packages/core/test/fixtures/coach_fabrication_cases.json"
DATA = json.loads(CASES_JSON.read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", DATA["cases"], ids=[c["name"] for c in DATA["cases"]])
def test_same_as_ts(case):
    assert fabrication(DATA["bases"][case["base"]], case["text"]) == case["expect"]


@pytest.mark.parametrize("reason", ["connective", "madeUpCause", "reversedNoPair"])
def test_contrast_sets(reason):
    """수정 3회차 대조 묶음: 잡음 25개·통과 25개 이상, check 사유가 want대로 나온다."""
    cs = [c for c in DATA["cases"] if c.get("check") == reason]
    assert sum(1 for c in cs if c["want"]) >= 25
    assert sum(1 for c in cs if not c["want"]) >= 25
    for c in cs:
        assert (reason in fabrication(DATA["bases"][c["base"]], c["text"])) == c["want"], c["name"]


def test_every_reason_has_catch_and_pass_examples():
    for r in FABRICATION_REASONS:
        assert any(r in c["expect"] for c in DATA["cases"]), r
        assert any(c["name"].startswith(f"{r}_") and r not in c["expect"] for c in DATA["cases"]), r


def test_check_has_fabrication_key():
    base = DATA["bases"]["squatUpWorse"]
    case = {"input": base, "must": [], "forbidden": []}
    text = next(c["text"] for c in DATA["cases"] if c["name"] == "madeUpCause")
    assert check(case, text)["fabrication"] == ["madeUpCause"]


def test_check_made_up_ratio():
    """입력에 "39회 중 16회"만 있는데 답이 "39회 중 39회"이면 숫자는 모두 입력에 있어도 madeUpRatio로 걸린다."""
    case = {"input": DATA["bases"]["pushupRatio39"], "must": [], "forbidden": []}
    text = next(c["text"] for c in DATA["cases"] if c["name"] == "madeUpRatio")
    r = check(case, text)
    assert r["made_up_numbers"] == []
    assert "madeUpRatio" in r["fabrication"]
    good = next(c["text"] for c in DATA["cases"] if c["name"] == "madeUpRatio_ok_same")
    assert "madeUpRatio" not in check(case, good)["fabrication"]
