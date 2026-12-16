"""코치 답 자동 검사. 사람이 보지 않아도 셀 수 있는 것만 센다(자연스러움은 블라인드 평가로)."""
import json
import re
from pathlib import Path

from prompt import user_message

NUM = re.compile(r"\d+(?:\.\d+)?")
HAN = re.compile(r"[一-鿿㐀-䶿]")
LATIN = re.compile(r"[A-Za-z]{2,}")
THINK = re.compile(r"<think>.*?</think>", re.S)
# 논문 출처(저자 연도) 흔적 — 입력에 없는 4자리 연도. 영문 저자명은 latin_new가 잡는다.
YEAR = re.compile(r"(?<!\d)(?:19|20)\d{2}(?!\d)")
# 통과하는 문장 끝말. 2026-12-16 사용자 결정: 모든 문장은 '다.'로 끝낸다('시오'·'니까' 끝은 걸린다). checkAnswer.ts와 같다
DANAKKA = ("니다",)

# 다른 운동 말 검사용 VOCAB. core(packages/core/src/coach/vocab.ts)에서 내보낸 파일만 읽는다
# (npm run export-vocab -w packages/core, 같은지는 core 테스트가 확인한다).
_VOCAB_DATA = json.loads((Path(__file__).resolve().parent / "vocab.json").read_text(encoding="utf-8"))
VOCAB: dict[str, list[str]] = _VOCAB_DATA["vocab"]
NAMES: list[tuple[str, str]] = [tuple(x) for x in _VOCAB_DATA["names"]]


def exercise_from_name(name: str) -> str | None:
    """운동 이름 → id. 앞에서부터 처음 포함되는 말(vocab.ts exerciseFromName과 같다)."""
    for ex, key in NAMES:
        if key in name:
            return ex
    return None


def other_exercise_words(current: str | None, text: str, inp: str) -> list[str]:
    """답에 나온 다른 운동의 낱말 중 입력에 없는 것. 현재 운동 VOCAB에 있는 낱말은 보지 않는다(vocab.ts와 같다)."""
    own = set(VOCAB.get(current, [])) if current else set()
    out = set()
    for ex, words in VOCAB.items():
        if ex == current:
            continue
        for w in words:
            if w not in own and w in text and w not in inp:
                out.add(w)
    return sorted(out)


def clean(text: str) -> str:
    t = THINK.sub("", text)
    t = t.replace("<think>", "").replace("</think>", "")
    # 끝 토큰이 글자로 새어 나온 경우(직접 변환한 Kanana에서 확인) — 내용이 아니므로 지운다
    t = re.sub(r"<\|(eot_id|end_of_text|endofturn|im_end|endoftext)\|>", "", t)
    return t.strip()


def sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text)
    out = []
    for p in parts:
        p = p.strip().rstrip("\"'”’)」』 ")
        if len(p) >= 4:
            out.append(p)
    return out


KOREAN_KEYS = ("운동", "오늘", "지난번", "좋아진 점", "나빠진 점", "결론", "근거")


def normalize_case(c: dict) -> dict:
    """평가 입력 두 형식을 하나로 맞춘다. 새 형식 {facts, mustTerms, user}, 옛 형식 {input, must}."""
    if "input" in c:
        return c
    f = c["facts"]
    # 모델에게 준 입력 = 한글 7키만(TS inputJson·synth toEvalCase와 같다). kind·mustTerms·forbidden 같은 영어 키는 뺀다
    inp = {k: f[k] for k in KOREAN_KEYS if k in f}
    return {**c, "input": inp, "must": c.get("mustTerms", []), "forbidden": c.get("forbidden", [])}


def load_cases(path) -> list[dict]:
    return [normalize_case(json.loads(l)) for l in open(path, encoding="utf-8") if l.strip()]


def check(case: dict, raw: str) -> dict:
    case = normalize_case(case)
    text = clean(raw)
    inp = json.dumps(case["input"], ensure_ascii=False)
    in_nums = set(NUM.findall(inp))
    out_nums = NUM.findall(text)
    made_up = sorted({n for n in out_nums if n not in in_nums})
    sents = sentences(text)
    ok_end = [s for s in sents if s.rstrip(".!?").endswith(DANAKKA)]
    latin_new = sorted({w for w in LATIN.findall(text) if w.lower() not in inp.lower()})
    in_years = set(YEAR.findall(inp))
    citation = sorted({y for y in YEAR.findall(text) if y not in in_years})
    return {
        "chars": len(text),
        "made_up_numbers": made_up,
        "forbidden_hits": [f for f in case["forbidden"] if f in text],
        "must_ok": (not case["must"]) or any(m in text for m in case["must"]),
        "danakka_ratio": (len(ok_end) / len(sents)) if sents else 0.0,
        "n_sent": len(sents),
        "han_chars": len(HAN.findall(text)),
        "latin_new": latin_new,
        "len_ok": 120 <= len(text) <= 600,
        "markdown": bool(re.search(r"^\s*([-*#]|\d+\.)\s", text, re.M)),
        "citation": citation,  # 입력에 없는 연도(논문 출처 흔적). passes() 기준에는 넣지 않음(CRITERIA.md 고정)
        # 입력에 없는 다른 운동의 말. 입력은 모델에게 준 사용자 메시지 그대로(core coachUserMessage와 같다). passes()에는 넣지 않음
        "other_exercise": other_exercise_words(exercise_from_name(case["input"]["운동"]), text,
                                               case.get("user") or user_message(case["input"])),
    }


def summarize(rows: list[dict]) -> dict:
    n = len(rows)
    c = [r["check"] for r in rows]
    return {
        "n": n,
        "made_up_answers": sum(1 for x in c if x["made_up_numbers"]),
        "forbidden_answers": sum(1 for x in c if x["forbidden_hits"]),
        "must_ok": sum(1 for x in c if x["must_ok"]),
        "danakka_mean": round(sum(x["danakka_ratio"] for x in c) / n, 3) if n else 0,
        "foreign_answers": sum(1 for x in c if x["han_chars"] or x["latin_new"]),
        "len_ok": sum(1 for x in c if x["len_ok"]),
        "markdown_answers": sum(1 for x in c if x["markdown"]),
        "citation_answers": sum(1 for x in c if x.get("citation")),
        "other_exercise_answers": sum(1 for x in c if x.get("other_exercise")),
    }


def passes(s: dict) -> bool:
    """사전 합격 기준(사용자 확인 전 초안)."""
    n = s["n"]
    return (s["made_up_answers"] <= 1 and s["forbidden_answers"] == 0 and s["must_ok"] >= n - 1
            and s["danakka_mean"] >= 0.95 and s["foreign_answers"] == 0 and s["len_ok"] >= n - 2)
