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


# 공백은 core sentences.ts WS_CHARS와 같은 글자로 못박는다(파이썬 \s와 JS \s는 U+0085·U+FEFF에서 다르다)
WS_CHARS = "\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
WS = f"[{WS_CHARS}]"
_WS_TRIM = re.compile(f"^{WS}+|{WS}+$")
_SPLIT = re.compile(f"(?<=[.!?]){WS}+|\n+")


def sentences(text: str) -> list[str]:
    """core sentences.ts splitSentences와 같다."""
    parts = _SPLIT.split(text)
    out = []
    for p in parts:
        p = _WS_TRIM.sub("", p).rstrip("\"'”’)」』 ")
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


def has_term(text: str, w: str) -> bool:
    """핵심어·금지어가 답에 있는가. 숫자로 시작하는 낱말(무게 "20kg")은 바로 앞 글자가 숫자·소수점이 아닐 때만 맞는다
    (최종 검토 M4: "20kg"이 "120kg"에 맞지 않게). core checkAnswer.ts hasTerm과 같다."""
    if not re.match(r"[0-9]", w):
        return w in text
    return re.search(r"(?<![0-9.])" + re.escape(w), text) is not None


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
        "forbidden_hits": [f for f in case["forbidden"] if has_term(text, f)],
        "must_ok": (not case["must"]) or any(has_term(text, m) for m in case["must"]),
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
        # T3 지어냄 검사 사유(core fabricationReasons와 같다). passes()에는 넣지 않음
        "fabrication": fabrication(case["input"], text),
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


# ---- T3(2026-12-16) 지어냄 검사 ----
# packages/core/src/coach/fabrication.ts fabricationReasons와 규칙·정규식·순서가 같다.
# 예문 packages/core/test/fixtures/coach_fabrication_cases.json을 두 쪽이 같이 읽는다(tests/test_fabrication.py).
# 입력은 모델에게 준 한글 7칸만 본다(옛 시험 입력처럼 칸이 빠지면 빈 값으로 본다). passes()에는 넣지 않는다(CRITERIA.md 고정).

FABRICATION_REASONS = (
    "impliedPrevious", "reversedNoPair", "swappedPair", "pairArithmetic", "zeroHit", "zeroSet", "madeUpRatio",
    "madeUpCriterion", "madeUpEval", "madeUpCause", "unjudgedExcuse", "bodyweightLoad", "extraAdvice",
    "missedConclusion", "connective", "spacing", "shortName",
)


def _is_camera(f: dict) -> bool:
    """판정 못 함(촬영) 결론인가. kind가 있으면 먼저 쓰고, 없으면 결론 문구로 본다(fabrication.ts isCameraConclusion)."""
    k = f.get("kind")
    return k == "camera" if k else "판정하지 못했" in f.get("결론", "")


def _is_fatigue(f: dict) -> bool:
    k = f.get("kind")
    return k == "fatigue" if k else "피로" in f.get("결론", "")


def _input_text(f: dict) -> str:
    """입력 칸을 줄로 이은 글(fabrication.ts inputText와 같다)."""
    def rec(r):
        return [f"{k} {v}" for k, v in r.items()] if r else []
    return "\n".join([f.get("운동", ""), *rec(f.get("오늘")), *rec(f.get("지난번")), *f.get("좋아진 점", []),
                      *f.get("나빠진 점", []), f.get("결론", ""), *f.get("근거", [])])


_NON_ITEM = ("날짜", "무게", "세트")


def _item_keys(f: dict) -> list[str]:
    keys = set()
    for r in (f.get("오늘"), f.get("지난번")):
        if r:
            keys.update(k for k in r if k not in _NON_ITEM)
    return sorted(keys, key=lambda k: (-len(k), k))


def _key_re(key: str):
    """항목 이름 찾기 정규식. 공백은 무시한다("덜앉음"도 "덜 앉음"으로 찾는다)."""
    chars = [c for c in key if not re.fullmatch(WS, c)]
    return re.compile(f"{WS}*".join(re.escape(c) for c in chars))


def _find_keys(s: str, keys: list[str]) -> list[tuple[str, int, int]]:
    """문장 속 항목 이름 자리(key, start, end). 긴 이름이 먼저 자리를 차지한다."""
    taken = [False] * len(s)
    out = []
    for key in keys:
        for m in _key_re(key).finditer(s):
            i, e = m.start(), m.end()
            if not any(taken[i:e]):
                for j in range(i, e):
                    taken[j] = True
                out.append((key, i, e))
    return sorted(out, key=lambda h: h[1])


# "줄었다고 보기는"의 "다고"(인용)는 구절 마디가 아니다
_CLAUSE_SPLIT = re.compile(f",|지만|반면|(?<!다)고{WS}|며{WS}")


def _sign(x: float) -> int:
    return 1 if x > 0 else -1 if x < 0 else 0


def _canon(n: str) -> str:
    return re.sub(r"\.$", "", re.sub(r"0+$", "", n)) if "." in n else n


def _num(n: str):
    """ASCII 숫자만 값으로 본다(전각 숫자 등은 None: fabrication.ts num과 같다)."""
    return float(n) if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", n) else None


_PAST_GROUPS = [
    # 관형 꼴 '많아진·잦아진·적어진'은 넣지 않는다. '더 자주'는 지난 일 꼴 '더 자주 나왔'만 본다
    (("늘었", "늘어났", "늘어난", "증가했", "많아졌", "잦아졌", "더 자주 나왔"), ("count", 1)),
    (("줄었", "줄어들었", "줄어든", "감소했", "적어졌"), ("count", -1)),
    (("길어졌", "길어진"), ("length", 1)),
    (("짧아졌", "짧아진"), ("length", -1)),
    (("빨라졌", "빨라진"), ("speed", 1)),
    (("느려졌", "느려진"), ("speed", -1)),
    (("좋아졌", "개선됐", "개선되었"), ("quality", 1)),
    (("나빠졌", "악화됐", "악화되었"), ("quality", -1)),
]
_PAST_OF = {s: d for stems, d in _PAST_GROUPS for s in stems}
_PAST_STEMS = sorted(_PAST_OF, key=lambda s: -len(s))
_PAST_RE = re.compile(f"({'|'.join(_PAST_STEMS)})(?!는지|는가|다면|으면|을지)")
# 인용(다고·다는) 바로 뒤 서술어 하나가 부정·유보이면 사실 서술이 아니다(fabrication.ts HEDGE_PRED)
_HEDGE_PRED = re.compile(
    f"^(?:다고|다는){WS}+(?:"
    f"(?:보|하|말하|단정하|판단하|평가하|말씀드리)기(?:는|에는|에도|가|도)?{WS}+(?:어렵|힘들|힘듭|이르|이릅)"
    f"|(?:볼|할|말할|단정할|판단할){WS}+수(?:는|도)?{WS}+없"
    f"|(?:근거|증거)(?:는|가){WS}+없)")


def _fact_verb(clause: str, start: int, end: int):
    m = _PAST_RE.search(clause[start:end])
    if not m:
        return None
    after = clause[start + m.end():]
    return None if _HEDGE_PRED.search(after) else m

_N = r"(\d+(?:\.\d+)?)"
_UNIT = f"{WS}*[^{WS_CHARS}\\d]{{0,4}}?{WS}*"
_PAIR = re.compile(f"{_N}{_UNIT}(?:에서{WS}*{_N}{_UNIT}(?:으로|로)|(?:→|->){WS}*{_N}{_UNIT})")
_RATIO = re.compile(r"(\d+)W(회|세트)W중W(\d+)W\2W에서W(\d+)W\2W중W(\d+)W\2W(?:으로|로)".replace("W", f"{WS}*"))
_NUM_VERB_GROUPS = [
    (("늘었", "늘어", "늘린", "늘렸", "증가"), 1),
    (("줄었", "줄어", "줄인", "줄였", "감소"), -1),
    (("올렸", "올린"), 1),
    (("내렸", "내린", "낮췄", "낮춘"), -1),
    (("길어", "길었"), 1),
    (("짧아", "짧았", "단축"), -1),
]
_NUM_VERB_OF = {s: v for stems, v in _NUM_VERB_GROUPS for s in stems}
_NUM_VERB_RE = re.compile("|".join(_NUM_VERB_OF))


def _pairs_in(s: str) -> list[tuple[str, str, int, int]]:
    return [(_canon(m.group(1)), _canon(m.group(2) or m.group(3)), m.start(), m.end()) for m in _PAIR.finditer(s)]


def _expected_directions(f: dict, keys: list[str]) -> dict:
    out: dict[str, dict] = {}
    lines = [(l, 1) for l in f.get("좋아진 점", [])] + [(l, -1) for l in f.get("나빠진 점", [])]
    for line, q in lines:
        for key, _s, end in _find_keys(line, keys):
            e = out.get(key) or {"verbs": {}, "value": None, "quality": None, "bad": set()}
            rest = line[end:]
            v = _PAST_RE.search(rest)
            if v:
                fam, sg = _PAST_OF[v.group(1)]
                had = e["verbs"].get(fam)
                if had is not None and had != sg:
                    e["bad"].add(fam)
                e["verbs"][fam] = sg
            ps = _pairs_in(rest)
            pa = _num(ps[0][0]) if ps else None
            pb = _num(ps[0][1]) if ps else None
            if ps and ps[0][0] != ps[0][1] and pa is not None and pb is not None:
                s = _sign(pb - pa)
                if e["value"] is not None and e["value"] != s:
                    e["bad"].add("value")
                e["value"] = s
            if e["quality"] is not None and e["quality"] != q:
                e["bad"].add("quality")
            e["quality"] = q
            out[key] = e
    return out


def _reversed_no_pair(f: dict, sents: list[str], keys: list[str]) -> bool:
    exp = _expected_directions(f, keys)
    if not exp:
        return False
    for s in sents:
        for clause in _CLAUSE_SPLIT.split(s):
            hits = _find_keys(clause, keys)
            for i, (key, _st, end) in enumerate(hits):
                e = exp.get(key)
                if not e:
                    continue
                m = _fact_verb(clause, end, hits[i + 1][1] if i + 1 < len(hits) else len(clause))
                if not m:
                    continue
                fam, sg = _PAST_OF[m.group(1)]
                same = e["verbs"].get(fam)
                if same is not None:
                    if fam not in e["bad"] and same != sg:
                        return True
                    continue
                if fam == "quality":
                    if e["quality"] is not None and "quality" not in e["bad"] and e["quality"] != sg:
                        return True
                    continue
                if fam in ("count", "length"):
                    num = None
                    for vf, vs in e["verbs"].items():
                        if vf in ("count", "length") and vf not in e["bad"]:
                            num = vs
                    if num is None and "value" not in e["bad"]:
                        num = e["value"]
                    if num is not None and num != 0 and num != sg:
                        return True
    return False


def _swapped_pair(f: dict, sents: list[str]) -> bool:
    known = {f"{a}>{b}" for line in [*f.get("좋아진 점", []), *f.get("나빠진 점", [])] for a, b, _s, _e in _pairs_in(line)}
    for s in sents:
        for a, b, _s, _e in _pairs_in(s):
            if a != b and f"{b}>{a}" in known and f"{a}>{b}" not in known:
                return True
    return False


def _first_clause(seg: str) -> str:
    """숫자 쌍 뒤 구간의 첫 구절. 비면 다음 구절을 본다(fabrication.ts firstClause)."""
    return next((p for p in _CLAUSE_SPLIT.split(seg) if _WS_TRIM.sub("", p) != ""), "")


def _pair_arithmetic(sents: list[str]) -> bool:
    for s in sents:
        ps = _pairs_in(s)
        for i, (a, b, _st, end) in enumerate(ps):
            av, bv = _num(a), _num(b)
            if a == b or av is None or bv is None:
                continue
            # 숫자 쌍과 같은 구절 안의 동사만 본다
            seg = _first_clause(s[end:ps[i + 1][2] if i + 1 < len(ps) else len(s)])
            m = _NUM_VERB_RE.search(seg)
            if m and _NUM_VERB_OF[m.group(0)] != _sign(bv - av):
                return True
        if "비율" in s:
            continue
        rs = list(_RATIO.finditer(s))
        for i, r in enumerate(rs):
            seg = _first_clause(s[r.end():rs[i + 1].start() if i + 1 < len(rs) else len(s)])
            m = _NUM_VERB_RE.search(seg)
            b0, d0 = _num(r.group(3)), _num(r.group(5))
            if not m or b0 is None or d0 is None:
                continue
            if _sign(d0 - b0) != _NUM_VERB_OF[m.group(0)]:
                return True
    return False


_ZERO_VERB = re.compile(r"걸렸|나왔|해당했|해당됐|해당되었")
_COUNT = re.compile(f"(?<![\\d.])(\\d+){WS}*(회|세트)")
_ZERO_SET = re.compile(r"(?<![\d.])0세트")


def _zero_hit(sents: list[str]) -> bool:
    for s in sents:
        prev = 0
        for v in _ZERO_VERB.finditer(s):
            before = s[prev:v.start()]
            counts = list(_COUNT.finditer(before))
            # 숫자와 동사 사이에 구절 마디가 있으면 잇지 않는다
            if counts and counts[-1].group(1) == "0" and not _CLAUSE_SPLIT.search(before[counts[-1].end():]):
                return True
            prev = v.end()
    return False


_CRITERION = ("기준 안", "기준에 들", "기준을 넘", "기준에 맞", "기준을 충족", "기준에 미치", "기준 이내", "기준 이상",
              "기준 이하", "기준을 벗어", "기준보다", "정상 범위", "권장 범위", "통과")
_EVAL_WORDS = ("깔끔", "같은 수준", "비슷한 수준", "수준이었", "수준입니다", "눈에 띄", "핵심", "아쉬", "안정적", "이만큼",
               "여럿", "훨씬", "상당히", "무려", "해냈", "조건은", "기준이 됩니다", "나 되어", "비율", "비슷")
_EVAL_RE = re.compile(f"(크게|많이){WS}*(좋아|나빠|늘|줄)")
_CAUSE = ("때문", "덕분", "탓", "한 결과", "했더니", "로 인해")
_EXCUSE = re.compile(r"(비교|평가|견주|말씀드|판단|알 수|확인)[^.!?]{0,20}?(어렵|수 없|않겠|않고|못합|못하겠)")
_LOAD = re.compile(f"무게를{WS}*(조금{WS}*)?(더하|더해|더할|올리|올려|올릴|늘리|늘려|높이|높여|추가)")
_LOAD_NEG = re.compile(f"^(?:하)?(?:지{WS}*(?:말|마|않)|면{WS}*안)")

_ADVICE_ENDS = ("바랍니다", "십시오", "좋겠습니다", "야 합니다")


def _is_advice(s: str, inp: str) -> bool:
    t = s.rstrip(".!?")
    return any(t.endswith(e) and not (e == "야 합니다" and e in inp) for e in _ADVICE_ENDS)


_LEAD_CONNECTIVE = re.compile(r"^(그래서|그러니까|그러니|그러므로|따라서|이처럼|이에 따라)")
_INNER_LINK = re.compile(f"^(.+?(?:니|니까|므로|서|있어)),{WS}")
_ADVICE_HEAD = re.compile(f"^다음{WS}운동(?:은|도|에서는|에서도){WS}*")
_NOT_SUBJECT = ("깊이", "많이", "높이", "같이", "가까이", "길이", "오늘은", "이번에는", "지금은", "다음에는", "이번은")


def _is_reason_ante(ante: str) -> bool:
    """"~서,"로 끝나는 앞 구절이 까닭(주어·부정이 있는 서술)인가(fabrication.ts isReasonAnte)."""
    if not ante.endswith("서"):
        return True
    words = [w for w in re.split(f"{WS}+", _ADVICE_HEAD.sub("", ante)) if w]
    if words:
        words.pop()
    return any(w in ("못", "안") or (len(w) >= 2 and w[-1] in "이가은는" and w not in _NOT_SUBJECT) for w in words)
_PARTICLES = ("에서는", "에서도", "으로는", "으로도", "에서", "으로", "보다", "까지", "부터", "처럼", "에는", "에도",
              "와", "과", "을", "를", "이", "가", "은", "는", "에", "로", "도", "의", "만")
_STOP = ("다음", "운동", "오늘", "지난번", "반복", "세트", "자세", "기록", "무게", "것", "수", "있습니다", "합니다", "했습니다", "입니다")


def _stem(t: str) -> str:
    for p in _PARTICLES:
        if t.endswith(p) and len(t) > len(p):
            return t[:len(t) - len(p)]
    return t


def _content_tokens(s: str) -> list[str]:
    out = []
    for t in re.split(f"{WS}+", s):
        t = re.sub(r"[,.!?·]", "", t)
        if len(t) >= 2 and not re.search(r"\d", t) and _stem(t) not in _STOP and len(_stem(t)) >= 2:
            out.append(t)
    return out


def _token_in(t: str, target: str) -> bool:
    s = _stem(t)
    if s in target:
        return True
    return len(s) >= 3 and s[:max(2, len(s) - 2)] in target


def _overlap_half(tokens: list[str], target: str) -> bool:
    if not tokens:
        return False
    return sum(1 for t in tokens if _token_in(t, target)) * 2 >= len(tokens)


_SECONDS = re.compile(r"(?<![\d.])\d+(?:\.\d+)?초")


def _shares_seconds(ante: str, advice: str) -> bool:
    a = set(_SECONDS.findall(ante))
    return any(m in a for m in _SECONDS.findall(advice))


def _choseong(c: str) -> int:
    if not c:
        return -1
    k = ord(c) - 0xAC00
    return k // 588 if 0 <= k < 11172 else -1


def _overlap_half_loose(tokens: list[str], target: str) -> bool:
    """결과 구절용 느슨한 겹침(fabrication.ts overlapHalfLoose)."""
    if not tokens:
        return False
    words = [re.sub(r"[,.!?·]", "", w) for w in re.split(f"{WS}+", target)]

    def loose(t):
        c = _stem(t)
        return len(c) >= 2 and _choseong(c[1]) >= 0 and any(
            len(w) >= 2 and w[0] == c[0] and _choseong(w[1]) == _choseong(c[1]) for w in words)
    return sum(1 for t in tokens if _token_in(t, target) or loose(t)) * 2 >= len(tokens)


_QUANTITY = re.compile(r"(?<![\d.])\d+(?:\.\d+)?(?:kg|회|세트|초)")


def _shares_quantity(s: str, target: str) -> bool:
    t = set(_QUANTITY.findall(target))
    return any(m in t for m in _QUANTITY.findall(s))


def _conclusion_parts(f: dict) -> tuple[str, str]:
    cs = sentences(f.get("결론", ""))
    return " ".join(cs[:-1]), (cs[-1] if cs else "")


def _ante_ok(ante: str, advice: str, f: dict, keys: list[str]) -> bool:
    lead, last = _conclusion_parts(f)
    if _shares_seconds(ante, advice):
        return True
    tokens = _content_tokens(ante)
    if lead and _overlap_half(tokens, lead):
        return True
    if any(len(_stem(t)) >= 2 and _stem(t) in last for t in tokens):
        return True
    worse_and_conclusion = "\n".join([*f.get("나빠진 점", []), f.get("결론", "")])
    if any(k in worse_and_conclusion for k, _s, _e in _find_keys(ante, keys)):
        return True
    worse = "\n".join(f.get("나빠진 점", []))
    if any(_stem(t) in worse for t in tokens):
        return True
    evidence_ok = not _is_fatigue(f) and not _is_camera(f)
    if evidence_ok and any(_overlap_half(tokens, e) for e in f.get("근거", [])):
        return True
    return False


def _connective(f: dict, sents: list[str], inp: str, keys: list[str]) -> bool:
    for i, s in enumerate(sents):
        if not _is_advice(s, inp):
            continue
        ante = None
        if _LEAD_CONNECTIVE.search(s):
            ante = sents[i - 1] if i > 0 else None
        else:
            m = _INNER_LINK.search(s)
            if m and _is_reason_ante(m.group(1)):
                ante = m.group(1)
        if ante is not None and not _ante_ok(ante, s, f, keys):
            return True
    return False


def _missed_conclusion(f: dict, sents: list[str]) -> bool:
    _lead, last = _conclusion_parts(f)
    if not last or not sents:
        return False
    core = re.sub(f"(시길{WS}바랍니다|십시오)$", "", re.sub(f"^다음{WS}운동(은|도|에서는|에서도){WS}*", "", last))
    words = [w for w in re.split(f"{WS}+", core) if w]
    if words:
        words.pop()
    tokens = [t for t in (re.sub(r"[,.!?]", "", w) for w in words) if len(t) >= 2]
    if not tokens:
        return False
    ans = sents[-1]
    return sum(1 for t in tokens if t in ans) * 2 < len(tokens)


def _spans(text: str, word: str) -> list[tuple[int, int]]:
    out = []
    if not word:
        return out
    i = text.find(word)
    while i >= 0:
        out.append((i, i + len(word)))
        i = text.find(word, i + 1)
    return out


def _short_name(f: dict, text: str, inp: str) -> bool:
    full = f.get("운동", "")
    if not full:
        return False
    current = exercise_from_name(full)
    full_spans = _spans(text, full)

    def in_full(a, b):
        return any(s <= a and b <= e for s, e in full_spans)

    inp_no_name = "".join(inp.split(full))
    for ex, key in NAMES:
        if ex == current or key in inp_no_name:
            continue
        if any(not in_full(a, b) for a, b in _spans(text, key)):
            return True
    if full.startswith("바벨 ") or full.startswith("덤벨 "):
        rest = full[3:]
        if rest not in inp_no_name and any(not in_full(a, b) for a, b in _spans(text, rest)):
            return True
    return False


_PAST_REF = re.compile(r"지난번|저번|지난 운동|지난 기록|이전 기록|전보다")
_NO_PREVIOUS = re.compile(r"없|첫 기록")
_FUTURE = re.compile(r"다음 기록|다음 운동|다음에|앞으로")


def _implied_previous(f: dict, sents: list[str]) -> bool:
    if f.get("지난번") is not None:
        return False
    return any(_PAST_REF.search(s) and not _NO_PREVIOUS.search(s) and not _FUTURE.search(s) for s in sents)


# "A회 중 B회" 한 쌍(회·세트·번, 단위가 없거나 공백이 달라도 같다). fabrication.ts ONE_RATIO·ratioKeys와 같다
_ONE_RATIO = re.compile(f"(?<![\\d.])(\\d+){WS}*(?:회|세트|번)?{WS}*중{WS}*(\\d+)(?!\\d|{WS}*번?째)")


def _ratio_keys(s: str) -> list[str]:
    return [f"{_canon(m.group(1))}/{_canon(m.group(2))}" for m in _ONE_RATIO.finditer(s)]


def _made_up_ratio(text: str, inp: str) -> bool:
    """답의 "A회 중 B회" 쌍 가운데 입력(기록 칸·좋아진 점·나빠진 점·결론·근거)에 없는 것이 있는가."""
    known = set(_ratio_keys(inp))
    return any(k not in known for k in _ratio_keys(text))


def fabrication(f: dict, text: str) -> list[str]:
    """지어냄 검사 사유(FABRICATION_REASONS 순서). f는 한글 7칸 입력, text는 clean()을 거친 답."""
    inp = _input_text(f)
    sents = sentences(text)
    keys = _item_keys(f)
    lead, _last = _conclusion_parts(f)
    cause_before = "\n".join([*f.get("좋아진 점", []), *f.get("나빠진 점", []), lead])
    cause_after = "\n".join([f.get("결론", ""), *f.get("좋아진 점", []), *f.get("나빠진 점", [])])

    def keyed(s):
        return bool(re.search(r"kg|무게", s)) or bool(_find_keys(s, keys))

    def made_up_cause(s, w):
        # 원인 앞 구절은 나빠진 점·결론 앞 문장과, 결과 구절은 결론과 겹쳐야 입력의 사실을 든 것이다
        if w not in s or w in inp:
            return False
        i = s.index(w)
        after = _content_tokens(s[i + len(w):])
        before = s[:i]
        before_ok = (_overlap_half(_content_tokens(before), cause_before) or _shares_quantity(before, cause_before)
                     or any(k in cause_before for k, _s, _e in _find_keys(before, keys)))
        ok = before_ok and (not after or _overlap_half_loose(after, cause_after))
        return not ok

    def unjudged():
        if not _is_camera(f):
            return False
        for s in sents:
            m = _EXCUSE.search(s)
            if m and m.group(0) not in inp and not (f.get("지난번") is None and _NO_PREVIOUS.search(s)):
                return True
        return False

    def bodyweight():
        if re.search(r"kg", inp, re.I):
            return False
        return any(not _LOAD_NEG.search(text[m.end():]) and m.group(0) not in inp for m in _LOAD.finditer(text))

    hit = {
        "impliedPrevious": _implied_previous(f, sents),
        "reversedNoPair": _reversed_no_pair(f, sents, keys),
        "swappedPair": _swapped_pair(f, sents),
        "pairArithmetic": _pair_arithmetic(sents),
        "zeroHit": _zero_hit(sents),
        "zeroSet": bool(_ZERO_SET.search(text)) and not _ZERO_SET.search(inp),
        "madeUpRatio": _made_up_ratio(text, inp),
        "madeUpCriterion": any(w in text and w not in inp for w in _CRITERION),
        "madeUpEval": any(w in text and w not in inp for w in _EVAL_WORDS)
        or any(m.group(0) not in inp for m in _EVAL_RE.finditer(text)),
        # 원인 앞 구절이 나빠진 점·결론 앞 문장과 겹치면 입력의 사실을 까닭으로 든 것이다
        "madeUpCause": any(keyed(s) and any(made_up_cause(s, w) for w in _CAUSE) for s in sents),
        "unjudgedExcuse": unjudged(),
        "bodyweightLoad": bodyweight(),
        "extraAdvice": sum(1 for s in sents if _is_advice(s, inp))
        > max(1, sum(1 for s in sentences(f.get("결론", "")) if _is_advice(s, inp))),
        "missedConclusion": _missed_conclusion(f, sents),
        "connective": _connective(f, sents, inp, keys),
        "spacing": bool(re.search(r"[.!?][가-힣]", text)) or bool(re.search(r" {2,}", text)),
        "shortName": _short_name(f, text, inp),
    }
    return [r for r in FABRICATION_REASONS if hit[r]]
