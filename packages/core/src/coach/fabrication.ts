import type { CoachFacts } from './types';
import { EXERCISE_NAME_KEYS, exerciseFromName } from './vocab';

/**
 * T3(2026-12-16): 지어낸 말을 거르는 검사. 모델 답이 입력에 없는 말을 하거나 입력의 뜻을 뒤집으면 걸린다.
 * 근거 문서는 .superpowers/sdd/coach-v4/fable-eval-audit.md 3절, fable-rules-review.md D2·D4·D5, fable-train-audit-1/2/3.md다.
 *
 * - 입력은 모델에게 준 한글 7칸(운동·오늘·지난번·좋아진 점·나빠진 점·결론·근거)만 본다. kind·mustTerms가 없는 학습 데이터에도 쓴다.
 * - ml/llm_coach/checks.py fabrication()과 규칙·정규식·순서가 같다(예문 test/fixtures/coach_fabrication_cases.json을 두 쪽이 같이 읽는다).
 * - 옛 말투('~십시오')로 쓴 답에도 쓸 수 있게 권유 끝말로 '십시오'도 센다(끝말 검사는 danakka가 따로 한다).
 */
export const FABRICATION_REASONS = [
  'impliedPrevious', // 지난번 기록이 없는데 지난번이 있는 듯 말함
  'reversedNoPair', // 숫자 쌍 없이 항목 이름 + 방향 동사로 입력과 반대 방향을 말함("덜 앉음 반복이 지난번보다 줄었습니다")
  'swappedPair', // 입력의 "A에서 B로"를 "B에서 A로"로 맞바꿈(방향 동사가 없는 세트 항목 포함)
  'pairArithmetic', // "2회에서 8회로 줄었습니다"처럼 숫자와 방향 동사가 어긋남, "9회 중 4회에서 18회 중 4회로 줄었" (비율 없이)
  'zeroHit', // 0회·0세트에 "걸렸·나왔"
  'zeroSet', // 입력에 없는 "0세트"
  'madeUpCriterion', // 입력에 없는 기준 판정("기준 안으로 들어왔습니다", "기준을 넘었습니다")
  'madeUpEval', // 입력에 없는 평가·정도 말("크게 늘었", "비슷했", "깔끔", "비율")
  'madeUpCause', // 입력에 없는 원인("때문에", "한 결과")을 기록 항목·무게와 같이 씀
  'unjudgedExcuse', // 판정 못 함 결론에 입력에 없는 까닭("견주어 말씀드리기 어렵습니다")
  'bodyweightLoad', // 무게 칸이 없는 기록에 무게 권고
  'extraAdvice', // 결론에 없는 권유 문장을 더함(권유 끝말 문장 수 > 결론의 권유 수)
  'missedConclusion', // 마지막 문장이 결론의 권유를 담지 않음
  'connective', // "그래서·그러니"나 "~으니,"로 결론과 상관없는 문장(근거·수치)을 권유의 까닭처럼 이음
  'spacing', // 마침표 뒤 띄어쓰기 없음, 공백 두 칸
  'shortName', // 운동 이름을 줄여 다른 운동·도구로 읽힘("벤치프레스", 루마니안 데드리프트의 "데드리프트")
] as const;
export type FabricationReason = (typeof FABRICATION_REASONS)[number];

/** 모델에게 준 입력 칸. */
export type FactsInput = Pick<CoachFacts, '운동' | '오늘' | '지난번' | '좋아진 점' | '나빠진 점' | '결론' | '근거'>;

// ---- 공통 ----

/** checkAnswer.splitSentences와 같다(checks.py sentences). */
function sentences(text: string): string[] {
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

/** 입력 칸을 줄로 이은 글(키도 넣는다). 두 언어가 같은 글을 만들도록 JSON 대신 이것을 쓴다. */
function inputText(f: FactsInput): string {
  const rec = (r: Record<string, string> | null) => (r ? Object.entries(r).map(([k, v]) => `${k} ${v}`) : []);
  return [f.운동, ...rec(f.오늘), ...rec(f.지난번), ...f['좋아진 점'], ...f['나빠진 점'], f.결론, ...f.근거].join('\n');
}

const NON_ITEM = ['날짜', '무게', '세트'];
/** 기록 칸 이름(항목 이름). 긴 것부터. */
function itemKeys(f: FactsInput): string[] {
  const keys = new Set<string>();
  for (const r of [f.오늘, f.지난번]) if (r) for (const k of Object.keys(r)) if (!NON_ITEM.includes(k)) keys.add(k);
  return [...keys].sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
}

type KeyHit = { key: string; start: number; end: number };
/** 문장 속 항목 이름 자리. 긴 이름이 먼저 자리를 차지한다("아래에서 덜 폄" 안의 "덜 폄"은 따로 세지 않는다). */
function findKeys(s: string, keys: string[]): KeyHit[] {
  const taken = new Array<boolean>(s.length).fill(false);
  const out: KeyHit[] = [];
  for (const key of keys) {
    let i = s.indexOf(key);
    while (i >= 0) {
      let free = true;
      for (let j = i; j < i + key.length; j++) if (taken[j]) free = false;
      if (free) {
        for (let j = i; j < i + key.length; j++) taken[j] = true;
        out.push({ key, start: i, end: i + key.length });
      }
      i = s.indexOf(key, i + key.length);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

const CLAUSE_SPLIT = /,|지만|반면|고\s|며\s/;
const sign = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);
/** 숫자 글자를 같은 꼴로(60 = 60.0, 1.40 = 1.4). */
function canon(n: string): string {
  return n.includes('.') ? n.replace(/0+$/, '').replace(/\.$/, '') : n;
}

// ---- 방향 ----

type Dir = { family: 'count' | 'length' | 'speed' | 'quality'; sign: 1 | -1 };
/** 지난 일 꼴의 방향 동사(권유 꼴 "줄이는·줄여"는 넣지 않는다). 뒤에 "는지·다면"이 오면 사실 서술이 아니다. */
const PAST_GROUPS: [string[], Dir][] = [
  [['늘었', '늘어났', '늘어난', '증가했'], { family: 'count', sign: 1 }],
  [['줄었', '줄어들었', '줄어든', '감소했'], { family: 'count', sign: -1 }],
  [['길어졌', '길어진'], { family: 'length', sign: 1 }],
  [['짧아졌', '짧아진'], { family: 'length', sign: -1 }],
  [['빨라졌', '빨라진'], { family: 'speed', sign: 1 }],
  [['느려졌', '느려진'], { family: 'speed', sign: -1 }],
  [['좋아졌', '개선됐', '개선되었'], { family: 'quality', sign: 1 }],
  [['나빠졌', '악화됐', '악화되었'], { family: 'quality', sign: -1 }],
];
const PAST_OF = new Map(PAST_GROUPS.flatMap(([stems, d]) => stems.map((s) => [s, d] as const)));
const PAST_STEMS = [...PAST_OF.keys()].sort((a, b) => b.length - a.length);
const PAST_RE = new RegExp(`(${PAST_STEMS.join('|')})(?!는지|는가|다면|으면|을지)`, 'u');
const isNumericFamily = (d: Dir) => d.family === 'count' || d.family === 'length';

const N = String.raw`(\p{Nd}+(?:\.\p{Nd}+)?)`;
const UNIT = String.raw`\s*[^\s\p{Nd}]{0,4}?\s*`;
/** checkAnswer PAIR와 같은 "A에서 B로" / "A → B". */
const PAIR = new RegExp(String.raw`${N}${UNIT}(?:에서\s*${N}${UNIT}(?:으로|로)|(?:→|->)\s*${N}${UNIT})`, 'gu');
/** "9회 중 4회에서 18회 중 4회로"(비율 꼴). 단위는 앞과 같다. */
const RATIO = new RegExp(
  String.raw`(\p{Nd}+)\s*(회|세트)\s*중\s*(\p{Nd}+)\s*\2\s*에서\s*(\p{Nd}+)\s*\2\s*중\s*(\p{Nd}+)\s*\2\s*(?:으로|로)`,
  'gu',
);
/** 숫자 쌍 바로 뒤의 방향 동사(산수 방향과 견줄 것만). */
const NUM_VERB_GROUPS: [string[], number][] = [
  [['늘었', '늘어', '늘린', '늘렸', '증가'], 1],
  [['줄었', '줄어', '줄인', '줄였', '감소'], -1],
  [['올렸', '올린'], 1],
  [['내렸', '내린', '낮췄', '낮춘'], -1],
  [['길어', '길었'], 1],
  [['짧아', '짧았', '단축'], -1],
];
const NUM_VERB_OF = new Map(NUM_VERB_GROUPS.flatMap(([stems, s]) => stems.map((x) => [x, s] as const)));
const NUM_VERB_RE = new RegExp([...NUM_VERB_OF.keys()].join('|'), 'u');

type Pair = { a: string; b: string; start: number; end: number };
function pairsIn(s: string): Pair[] {
  const out: Pair[] = [];
  for (const m of s.matchAll(PAIR)) out.push({ a: canon(m[1]!), b: canon((m[2] ?? m[3])!), start: m.index!, end: m.index! + m[0].length });
  return out;
}

type Expect = { verbs: Map<string, number>; value: number | null; quality: number | null; bad: Set<string> };

/** 입력 좋아진·나빠진 점에서 항목별로 기대하는 방향. 서로 어긋나는 것은 버린다. */
function expectedDirections(f: FactsInput, keys: string[]): Map<string, Expect> {
  const out = new Map<string, Expect>();
  const lines: [string, number][] = [...f['좋아진 점'].map((l) => [l, 1] as [string, number]), ...f['나빠진 점'].map((l) => [l, -1] as [string, number])];
  for (const [line, q] of lines) {
    for (const h of findKeys(line, keys)) {
      const e = out.get(h.key) ?? { verbs: new Map(), value: null, quality: null, bad: new Set<string>() };
      const rest = line.slice(h.end);
      const v = PAST_RE.exec(rest);
      if (v) {
        const d = PAST_OF.get(v[1]!)!;
        const had = e.verbs.get(d.family);
        if (had !== undefined && had !== d.sign) e.bad.add(d.family);
        e.verbs.set(d.family, d.sign);
      }
      const p = pairsIn(rest)[0];
      if (p && p.a !== p.b) {
        const s = sign(parseFloat(p.b) - parseFloat(p.a));
        if (e.value !== null && e.value !== s) e.bad.add('value');
        e.value = s;
      }
      if (e.quality !== null && e.quality !== q) e.bad.add('quality');
      e.quality = q;
      out.set(h.key, e);
    }
  }
  return out;
}

function hasReversedNoPair(f: FactsInput, sents: string[], keys: string[]): boolean {
  const exp = expectedDirections(f, keys);
  if (exp.size === 0) return false;
  for (const s of sents) {
    for (const clause of s.split(CLAUSE_SPLIT)) {
      const hits = findKeys(clause, keys);
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i]!;
        const e = exp.get(h.key);
        if (!e) continue;
        const seg = clause.slice(h.end, i + 1 < hits.length ? hits[i + 1]!.start : clause.length);
        const m = PAST_RE.exec(seg);
        if (!m) continue;
        const d = PAST_OF.get(m[1]!)!;
        const same = e.verbs.get(d.family);
        if (same !== undefined) {
          if (!e.bad.has(d.family) && same !== d.sign) return true;
          continue;
        }
        if (d.family === 'quality') {
          if (e.quality !== null && !e.bad.has('quality') && e.quality !== d.sign) return true;
          continue;
        }
        if (isNumericFamily(d)) {
          let num: number | null = null;
          for (const [fam, sg] of e.verbs) if ((fam === 'count' || fam === 'length') && !e.bad.has(fam)) num = sg;
          if (num === null && !e.bad.has('value')) num = e.value;
          if (num !== null && num !== 0 && num !== d.sign) return true;
        }
      }
    }
  }
  return false;
}

function inputPairs(f: FactsInput): Set<string> {
  const out = new Set<string>();
  for (const line of [...f['좋아진 점'], ...f['나빠진 점']]) for (const p of pairsIn(line)) out.add(`${p.a}>${p.b}`);
  return out;
}

function hasSwappedPair(f: FactsInput, sents: string[]): boolean {
  const known = inputPairs(f);
  for (const s of sents) {
    for (const p of pairsIn(s)) {
      if (p.a !== p.b && known.has(`${p.b}>${p.a}`) && !known.has(`${p.a}>${p.b}`)) return true;
    }
  }
  return false;
}

function hasPairArithmetic(sents: string[]): boolean {
  for (const s of sents) {
    const ps = pairsIn(s);
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      if (p.a === p.b) continue;
      const seg = s.slice(p.end, i + 1 < ps.length ? ps[i + 1]!.start : s.length);
      const m = NUM_VERB_RE.exec(seg);
      if (m && NUM_VERB_OF.get(m[0]) !== sign(parseFloat(p.b) - parseFloat(p.a))) return true;
    }
    if (s.includes('비율')) continue;
    const rs = [...s.matchAll(RATIO)];
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i]!;
      const end = r.index! + r[0].length;
      const seg = s.slice(end, i + 1 < rs.length ? rs[i + 1]!.index! : s.length);
      const m = NUM_VERB_RE.exec(seg);
      if (!m) continue;
      const v = NUM_VERB_OF.get(m[0])!;
      if (sign(parseFloat(r[5]!) - parseFloat(r[3]!)) !== v) return true;
    }
  }
  return false;
}

// ---- 0 ----

const ZERO_VERB = /걸렸|나왔|해당했|해당됐|해당되었/gu;
const COUNT = /(?<![\p{Nd}.])(\p{Nd}+)\s*(회|세트)/gu;
const ZERO_SET = /(?<![\p{Nd}.])0세트/u;

function hasZeroHit(sents: string[]): boolean {
  for (const s of sents) {
    let prev = 0;
    for (const v of s.matchAll(ZERO_VERB)) {
      const counts = [...s.slice(prev, v.index!).matchAll(COUNT)];
      const last = counts.at(-1);
      if (last && last[1] === '0') return true;
      prev = v.index! + v[0].length;
    }
  }
  return false;
}

// ---- 입력에 없는 말 ----

const CRITERION = ['기준 안', '기준에 들', '기준을 넘', '기준에 맞', '기준을 충족', '기준에 미치', '기준 이내', '기준 이상', '기준 이하', '기준을 벗어', '기준보다', '정상 범위', '권장 범위', '통과'];
const EVAL_WORDS = ['깔끔', '같은 수준', '비슷한 수준', '수준이었', '수준입니다', '눈에 띄', '핵심', '아쉬', '안정적', '이만큼', '여럿', '훨씬', '상당히', '무려', '해냈', '조건은', '기준이 됩니다', '나 되어', '비율', '비슷'];
const EVAL_RE = /(크게|많이)\s*(좋아|나빠|늘|줄)/gu;
const CAUSE = ['때문', '덕분', '탓', '한 결과', '했더니', '로 인해'];
const EXCUSE = /(비교|평가|견주|말씀드|판단|알 수|확인)[^.!?]{0,20}?(어렵|수 없|않겠|않고|못합|못하겠)/u;
const LOAD = /무게를\s*(조금\s*)?(더하|더해|더할|올리|올려|올릴|늘리|늘려|높이|높여|추가)/u;

// ---- 권유 ----

const ADVICE_ENDS = ['바랍니다', '십시오', '좋겠습니다', '야 합니다'];
function isAdvice(s: string, inp: string): boolean {
  const t = rstrip(s, '.!?');
  return ADVICE_ENDS.some((e) => t.endsWith(e) && !(e === '야 합니다' && inp.includes(e)));
}

const LEAD_CONNECTIVE = /^(그래서|그러니까|그러니|그러므로|따라서|이처럼|이에 따라)/u;
const INNER_LINK = /^(.+?(?:니|니까|므로|어서|아서|해서|있어)),\s/u;
const PARTICLES = ['에서는', '에서도', '으로는', '으로도', '에서', '으로', '보다', '까지', '부터', '처럼', '에는', '에도', '와', '과', '을', '를', '이', '가', '은', '는', '에', '로', '도', '의', '만'];
const STOP = ['다음', '운동', '오늘', '지난번', '반복', '세트', '자세', '기록', '무게', '것', '수', '있습니다', '합니다', '했습니다', '입니다'];

function stem(t: string): string {
  for (const p of PARTICLES) if (t.endsWith(p) && t.length > p.length) return t.slice(0, t.length - p.length);
  return t;
}
/** 내용 낱말: 2글자 이상, 숫자 없음, 흔한 말 아님. 쉼표·마침표는 뗀다. */
function contentTokens(s: string): string[] {
  return s
    .split(/\s+/)
    .map((t) => t.replace(/[,.!?·]/gu, ''))
    .filter((t) => [...t].length >= 2 && !/\p{Nd}/u.test(t) && !STOP.includes(stem(t)) && [...stem(t)].length >= 2);
}
/**
 * 낱말이 target에 있는가. 조사를 뗀 꼴로 찾고, 없으면 끝 두 글자를 뗀 앞부분(두 글자 이상)으로 찾는다
 * ("운동했으니" → "운동했"이 "운동했습니다"에, "좋아진" → "좋아"가 "좋아졌습니다"에 있다).
 */
function tokenIn(t: string, target: string): boolean {
  const s = stem(t);
  if (target.includes(s)) return true;
  const chars = [...s];
  return chars.length >= 3 && target.includes(chars.slice(0, Math.max(2, chars.length - 2)).join(''));
}
function overlapHalf(tokens: string[], target: string): boolean {
  if (tokens.length === 0) return false;
  return tokens.filter((t) => tokenIn(t, target)).length * 2 >= tokens.length;
}
/** "38초"처럼 초 단위 값이 까닭과 권유 문장에 함께 있으면 그 값을 목표로 잇는 말이다. */
const SECONDS = /(?<![\p{Nd}.])\p{Nd}+(?:\.\p{Nd}+)?초/gu;
function sharesSeconds(ante: string, advice: string): boolean {
  const a = new Set([...ante.matchAll(SECONDS)].map((m) => m[0]));
  return [...advice.matchAll(SECONDS)].some((m) => a.has(m[0]));
}

function conclusionParts(f: FactsInput): { lead: string; last: string } {
  const cs = sentences(f.결론);
  return { lead: cs.slice(0, -1).join(' '), last: cs.at(-1) ?? '' };
}

function anteOk(ante: string, advice: string, f: FactsInput, keys: string[]): boolean {
  const { lead, last } = conclusionParts(f);
  if (sharesSeconds(ante, advice)) return true;
  const tokens = contentTokens(ante);
  if (lead && overlapHalf(tokens, lead)) return true;
  if (tokens.some((t) => { const s = stem(t); return [...s].length >= 2 && last.includes(s); })) return true;
  const worseAndConclusion = [...f['나빠진 점'], f.결론].join('\n');
  if (findKeys(ante, keys).some((h) => worseAndConclusion.includes(h.key))) return true;
  // "나빠진 점은 버틴 시간뿐입니다"처럼 나빠진 점의 낱말(조사를 뗀 꼴)을 까닭으로 들면 결론과 이어진다.
  const worse = f['나빠진 점'].join('\n');
  if (tokens.some((t) => worse.includes(stem(t)))) return true;
  const evidenceOk = !f.결론.includes('피로') && !f.결론.includes('판정하지 못했');
  if (evidenceOk && f.근거.some((e) => overlapHalf(tokens, e))) return true;
  return false;
}

function hasConnective(f: FactsInput, sents: string[], inp: string, keys: string[]): boolean {
  for (let i = 0; i < sents.length; i++) {
    const s = sents[i]!;
    if (!isAdvice(s, inp)) continue;
    let ante: string | null = null;
    if (LEAD_CONNECTIVE.test(s)) ante = i > 0 ? sents[i - 1]! : null;
    else {
      const m = INNER_LINK.exec(s);
      if (m) ante = m[1]!;
    }
    if (ante !== null && !anteOk(ante, s, f, keys)) return true;
  }
  return false;
}

function hasMissedConclusion(f: FactsInput, sents: string[]): boolean {
  const { last } = conclusionParts(f);
  if (!last || sents.length === 0) return false;
  const core = last.replace(/^다음 운동(은|도|에서는|에서도)\s*/u, '').replace(/(시길 바랍니다|십시오)$/u, '');
  const words = core.split(/\s+/).filter((w) => w.length > 0);
  words.pop();
  const tokens = words.map((t) => t.replace(/[,.!?]/gu, '')).filter((t) => [...t].length >= 2);
  if (tokens.length === 0) return false;
  const ans = sents.at(-1)!;
  return tokens.filter((t) => ans.includes(t)).length * 2 < tokens.length;
}

// ---- 운동 이름 ----

function spans(text: string, word: string): [number, number][] {
  const out: [number, number][] = [];
  if (!word) return out;
  let i = text.indexOf(word);
  while (i >= 0) {
    out.push([i, i + word.length]);
    i = text.indexOf(word, i + 1);
  }
  return out;
}

function hasShortName(f: FactsInput, text: string, inp: string): boolean {
  const full = f.운동;
  const current = exerciseFromName(full);
  const fullSpans = spans(text, full);
  const inFull = (a: number, b: number) => fullSpans.some(([s, e]) => s <= a && b <= e);
  const inpNoName = inp.split(full).join('');
  for (const [id, key] of EXERCISE_NAME_KEYS) {
    if (id === current || inpNoName.includes(key)) continue;
    if (spans(text, key).some(([a, b]) => !inFull(a, b))) return true;
  }
  if (full.startsWith('바벨 ') || full.startsWith('덤벨 ')) {
    const rest = full.slice(3);
    if (!inpNoName.includes(rest) && spans(text, rest).some(([a, b]) => !inFull(a, b))) return true;
  }
  return false;
}

// ---- 지난번 ----

/** 지난 기록을 가리키는 말. "지난 것"(지나다)은 걸리지 않게 낱말로 쓴다. */
const PAST_REF = /지난번|저번|지난 운동|지난 기록|이전 기록|전보다/u;
/** 같은 문장에 이것이 있으면 지난 기록이 없다고 밝힌 것이다("지난번 기록이 없어", "첫 기록이라"). */
const NO_PREVIOUS = /없|첫 기록/u;
/** 앞일을 말하는 문장("다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다")은 지난 기록을 가리키지 않는다. */
const FUTURE = /다음 기록|다음 운동|다음에|앞으로/u;

/**
 * 지난번이 null인데, 지난 기록을 가리키면서 없다고 밝히지 않은 문장이 있는가.
 * 보강 4 모델이 첫 기록에 "그래서 오늘은 자세를 지난번과 견주어 말씀드리지 않겠습니다"라고 했다(평가 세트 C calfRaise_camera_0008).
 */
function hasImpliedPrevious(f: FactsInput, sents: string[]): boolean {
  if (f.지난번 !== null) return false;
  return sents.some((s) => PAST_REF.test(s) && !NO_PREVIOUS.test(s) && !FUTURE.test(s));
}

// ---- 모음 ----

/** 지어냄 검사 사유(FABRICATION_REASONS 순서). text는 cleanAnswer를 거친 답이다. */
export function fabricationReasons(f: FactsInput, text: string): FabricationReason[] {
  const inp = inputText(f);
  const sents = sentences(text);
  const keys = itemKeys(f);
  const keyed = (s: string) => /kg|무게/u.test(s) || findKeys(s, keys).length > 0;
  const hit: Record<FabricationReason, boolean> = {
    impliedPrevious: hasImpliedPrevious(f, sents),
    reversedNoPair: hasReversedNoPair(f, sents, keys),
    swappedPair: hasSwappedPair(f, sents),
    pairArithmetic: hasPairArithmetic(sents),
    zeroHit: hasZeroHit(sents),
    zeroSet: ZERO_SET.test(text) && !ZERO_SET.test(inp),
    madeUpCriterion: CRITERION.some((w) => text.includes(w) && !inp.includes(w)),
    madeUpEval:
      EVAL_WORDS.some((w) => text.includes(w) && !inp.includes(w)) || [...text.matchAll(EVAL_RE)].some((m) => !inp.includes(m[0])),
    madeUpCause: sents.some((s) => CAUSE.some((w) => s.includes(w) && !inp.includes(w)) && keyed(s)),
    // 첫 기록에서 "지난번 기록이 없어 비교하지 않고"는 사실이라 걸지 않는다.
    unjudgedExcuse:
      f.결론.includes('판정하지 못했') &&
      sents.some((s) => {
        const m = EXCUSE.exec(s);
        return m !== null && !inp.includes(m[0]) && !(f.지난번 === null && NO_PREVIOUS.test(s));
      }),
    bodyweightLoad: (() => {
      if (/kg/iu.test(inp)) return false;
      const m = LOAD.exec(text);
      return m !== null && !inp.includes(m[0]);
    })(),
    extraAdvice: sents.filter((s) => isAdvice(s, inp)).length > Math.max(1, sentences(f.결론).filter((s) => isAdvice(s, inp)).length),
    missedConclusion: hasMissedConclusion(f, sents),
    connective: hasConnective(f, sents, inp, keys),
    spacing: /[.!?][가-힣]/u.test(text) || / {2,}/u.test(text),
    shortName: hasShortName(f, text, inp),
  };
  return FABRICATION_REASONS.filter((r) => hit[r]);
}
