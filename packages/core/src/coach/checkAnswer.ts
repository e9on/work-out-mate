import type { CoachFacts } from './types';

/**
 * LLM 코치 답 검사(마지막 안전장치). 하나라도 걸리면 ok=false이고, 앱은 정해진 문장 틀로 바꿔 보여 준다.
 *
 * 정규식·끝말·문장 나누기·입력 문자열은 ml/llm_coach/checks.py와 같다(파이썬 판정과 같은지 픽스처 테스트로 확인).
 * - 파이썬 `\d`는 유니코드 숫자라 여기서는 `\p{Nd}`를 쓴다.
 * - 파이썬 len()은 코드 포인트 수라 여기서는 [...text].length를 쓴다.
 * TS에만 있는 검사: reversedDirection(방향어 뒤집힘), citation(입력에 없는 연도 = 논문 출처 흔적).
 */
export type CheckResult = { ok: boolean; text: string; reasons: string[] }; // text = 끝 토큰·<think> 지운 답

export type CheckReason =
  | 'madeUpNumber' // 입력에 없는 숫자
  | 'forbidden' // 금지어
  | 'missingMust' // mustTerms 하나도 없음
  | 'danakka' // 다나까체 문장 비율 0.95 미만
  | 'han' // 한자
  | 'latin' // 입력에 없는 영어 단어(2글자 이상)
  | 'length' // 120~600자 밖
  | 'markdown' // 목록·제목 형식
  | 'reversedDirection' // 좋아진 점·나빠진 점의 방향을 반대로 말함
  | 'citation'; // 입력에 없는 4자리 연도(논문 출처)

const NUM = /\p{Nd}+(?:\.\p{Nd}+)?/gu;
const HAN = /[一-鿿㐀-䶿]/;
const LATIN = /[A-Za-z]{2,}/g;
const THINK = /<think>[\s\S]*?<\/think>/g;
const END_TOKEN = /<\|(eot_id|end_of_text|endofturn|im_end|endoftext)\|>/g;
const YEAR = /(?<!\p{Nd})(?:19|20)\p{Nd}{2}(?!\p{Nd})/gu;
const MARKDOWN = /^\s*([-*#]|\p{Nd}+\.)\s/mu;
const DANAKKA = ['니다', '시오', '니까'];
const DANAKKA_MIN = 0.95;
const LEN_MIN = 120;
const LEN_MAX = 600;

export function cleanAnswer(raw: string): string {
  return raw.replace(THINK, '').replaceAll('<think>', '').replaceAll('</think>', '').replace(END_TOKEN, '').trim();
}

/** checks.py sentences()와 같다. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/(?<=[.!?])\s+|\n+/)) {
    const p = rstrip(part.trim(), '"\'”’)」』 ');
    if ([...p].length >= 4) out.push(p);
  }
  return out;
}

function rstrip(s: string, chars: string): string {
  let end = s.length;
  while (end > 0 && chars.includes(s[end - 1]!)) end--;
  return s.slice(0, end);
}

/** 모델에게 준 입력(한글 키만). checks.py의 json.dumps(case["input"])와 같은 내용이다. */
function inputJson(f: CoachFacts): string {
  return JSON.stringify({
    운동: f.운동,
    오늘: f.오늘,
    지난번: f.지난번,
    '좋아진 점': f['좋아진 점'],
    '나빠진 점': f['나빠진 점'],
    결론: f.결론,
    근거: f.근거,
  });
}

// ---- 방향어 ----

/**
 * 방향 동사 묶음. 같은 family 안에서 sign이 다르면 반대 방향이다.
 * numeric family는 sign이 숫자 방향(+1: A<B, -1: A>B)과도 맞아야 한다.
 * '내려가는 시간'의 '내려'가 걸리지 않도록 내리다 계열은 '내렸·내린'만 쓴다.
 */
type Verb = { family: string; sign: 1 | -1; numeric: boolean };
const VERB_GROUPS: { stems: string[]; verb: Verb }[] = [
  { stems: ['늘었', '늘어', '늘린', '늘렸', '늘리', '증가'], verb: { family: 'count', sign: 1, numeric: true } },
  { stems: ['줄었', '줄어', '줄인', '줄였', '줄이', '감소'], verb: { family: 'count', sign: -1, numeric: true } },
  { stems: ['올렸', '올린', '올리', '올려'], verb: { family: 'raise', sign: 1, numeric: true } },
  { stems: ['내렸', '내린', '낮췄', '낮춘', '낮추', '낮춰'], verb: { family: 'raise', sign: -1, numeric: true } },
  { stems: ['길어', '길었'], verb: { family: 'length', sign: 1, numeric: true } },
  { stems: ['짧아', '짧았', '단축'], verb: { family: 'length', sign: -1, numeric: true } },
  { stems: ['빨라', '빨랐'], verb: { family: 'speed', sign: 1, numeric: false } },
  { stems: ['느려', '느렸'], verb: { family: 'speed', sign: -1, numeric: false } },
  { stems: ['좋아', '개선'], verb: { family: 'quality', sign: 1, numeric: false } },
  { stems: ['나빠', '악화'], verb: { family: 'quality', sign: -1, numeric: false } },
];
const VERB_RE = new RegExp(VERB_GROUPS.flatMap((g) => g.stems).join('|'), 'g');
const VERB_OF = new Map(VERB_GROUPS.flatMap((g) => g.stems.map((s) => [s, g.verb] as const)));

/** "A에서 B로"(단위 무관). 키는 숫자 값으로 만든다(1회에서 7회로 = 1에서 7로). */
const PAIR = /(\p{Nd}+(?:\.\p{Nd}+)?)[^\s\p{Nd}]{0,4}?\s*에서\s*(\p{Nd}+(?:\.\p{Nd}+)?)[^\s\p{Nd}]{0,4}?\s*(?:으로|로)/gu;

type Pair = { a: number; b: number; key: string; verb: Verb | null };

/** 문장 안의 "A에서 B로"와 그 뒤 같은 문장의 첫 방향 동사. */
export function directionPairs(sentence: string): Pair[] {
  const out: Pair[] = [];
  for (const m of sentence.matchAll(PAIR)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    VERB_RE.lastIndex = 0;
    const rest = sentence.slice(m.index + m[0].length);
    const v = VERB_RE.exec(rest);
    out.push({ a, b, key: `${a}>${b}`, verb: v ? VERB_OF.get(v[0])! : null });
  }
  return out;
}

function isReversed(input: Verb, answer: Verb, a: number, b: number): boolean {
  if (answer.family === input.family && answer.sign !== input.sign) return true;
  return answer.numeric && a !== b && answer.sign !== Math.sign(b - a);
}

function hasReversedDirection(f: CoachFacts, sents: string[]): boolean {
  const expected = new Map<string, Verb>();
  for (const line of [...f['좋아진 점'], ...f['나빠진 점']]) {
    for (const s of splitSentences(line)) {
      for (const p of directionPairs(s)) if (p.verb && !expected.has(p.key)) expected.set(p.key, p.verb);
    }
  }
  if (expected.size === 0) return false;
  for (const s of sents) {
    for (const p of directionPairs(s)) {
      const want = expected.get(p.key);
      if (want && p.verb && isReversed(want, p.verb, p.a, p.b)) return true;
    }
  }
  return false;
}

// ---- 검사 ----

export function checkAnswer(f: CoachFacts, raw: string): CheckResult {
  const text = cleanAnswer(raw);
  const inp = inputJson(f);
  const inpLower = inp.toLowerCase();
  const reasons: CheckReason[] = [];

  const inNums = new Set(inp.match(NUM) ?? []);
  if ((text.match(NUM) ?? []).some((n) => !inNums.has(n))) reasons.push('madeUpNumber');

  if (f.forbidden.some((w) => text.includes(w))) reasons.push('forbidden');

  if (f.mustTerms.length > 0 && !f.mustTerms.some((w) => text.includes(w))) reasons.push('missingMust');

  const sents = splitSentences(text);
  const okEnd = sents.filter((s) => DANAKKA.some((e) => rstrip(s, '.!?').endsWith(e))).length;
  const ratio = sents.length ? okEnd / sents.length : 0;
  if (ratio < DANAKKA_MIN) reasons.push('danakka');

  if (HAN.test(text)) reasons.push('han');

  if ((text.match(LATIN) ?? []).some((w) => !inpLower.includes(w.toLowerCase()))) reasons.push('latin');

  const len = [...text].length;
  if (len < LEN_MIN || len > LEN_MAX) reasons.push('length');

  if (MARKDOWN.test(text)) reasons.push('markdown');

  if (hasReversedDirection(f, sents)) reasons.push('reversedDirection');

  const inYears = new Set(inp.match(YEAR) ?? []);
  if ((text.match(YEAR) ?? []).some((y) => !inYears.has(y))) reasons.push('citation');

  return { ok: reasons.length === 0, text, reasons };
}
