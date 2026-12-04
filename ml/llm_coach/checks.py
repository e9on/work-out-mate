"""코치 답 자동 검사. 사람이 보지 않아도 셀 수 있는 것만 센다(자연스러움은 블라인드 평가로)."""
import json
import re

NUM = re.compile(r"\d+(?:\.\d+)?")
HAN = re.compile(r"[一-鿿㐀-䶿]")
LATIN = re.compile(r"[A-Za-z]{2,}")
THINK = re.compile(r"<think>.*?</think>", re.S)
# 논문 출처(저자 연도) 흔적 — 입력에 없는 4자리 연도. 영문 저자명은 latin_new가 잡는다.
YEAR = re.compile(r"(?<!\d)(?:19|20)\d{2}(?!\d)")
DANAKKA = ("니다", "시오", "니까")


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


def check(case: dict, raw: str) -> dict:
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
    }


def passes(s: dict) -> bool:
    """사전 합격 기준(사용자 확인 전 초안)."""
    n = s["n"]
    return (s["made_up_answers"] <= 1 and s["forbidden_answers"] == 0 and s["must_ok"] >= n - 1
            and s["danakka_mean"] >= 0.95 and s["foreign_answers"] == 0 and s["len_ok"] >= n - 2)
