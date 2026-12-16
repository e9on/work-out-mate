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


def test_every_reason_has_catch_and_pass_examples():
    for r in FABRICATION_REASONS:
        assert any(r in c["expect"] for c in DATA["cases"]), r
        assert any(c["name"].startswith(f"{r}_") and r not in c["expect"] for c in DATA["cases"]), r


def test_check_has_fabrication_key():
    base = DATA["bases"]["squatUpWorse"]
    case = {"input": base, "must": [], "forbidden": []}
    text = next(c["text"] for c in DATA["cases"] if c["name"] == "madeUpCause")
    assert check(case, text)["fabrication"] == ["madeUpCause"]
