import type { CheckResult } from '../form/engine';
import { specFor, type CheckSpec, type Equipment, type View } from '../form/spec';
import { registerBuiltinSpecs } from '../form/specs';
import { isExerciseId, type ExerciseId } from '../exercises/definitions';
import { CATALOG, ENTRY_BY_ID, type ExerciseEntry } from '../exercises/catalog';
import { safetyNote } from '../exercises/equipment';
import { resolveItem } from '../exercises/resolveItem';
import { resolveVariant } from '../exercises/variant';
import { eul, eunneun, iga, ro } from '../josa';
import { evidenceFor, type EvidenceOpts } from './evidence';
import { failureConclusion, summaryEquipment, type FailureConclusion } from './failureConclusion';
import { coachHoldSubject, coachName, coachSubject, itemWords, type ItemWords } from './items';
import { passes, isGraded, type Change } from './shared';
import type { CoachFacts, ConclusionKind, ExerciseSummary, SummaryCheck } from './types';

// 문턱값 — 앱 기준(숫자 근거 없음)
const RATE_STEP = 0.1; // 앱 기준: 반복별 항목 걸림 비율 10%p
const WEIGHT_STEP = 0.5; // 앱 기준: 무게 0.5kg
const UNJUDGED_MAX = 0.5; // 앱 기준: 판정 못 한 반복 50% 초과면 camera
const EPS = 1e-9;
const HOLD_STEP = 0.1; // 앱 기준: 버틴 시간 10%(Ruling 9)
/** 버틴 시간 비교 항목 id(요약 checks에는 없고 비교 때만 만든다). */
const HOLD_ID = 'heldSec';
/** 버틴 시간 결론의 핵심어('버텨'는 결론 "버텨 보시길 바랍니다"에 맞춘다). '시간' 단독은 "쉬는 시간" 같은 말에도 걸려 넣지 않는다. */
const HOLD_TERMS = ['버틴 시간', '버틴', '버티', '버텨'];
// T2(2026-12-16) 문턱 — 앱 기준(숫자 근거 없음). Fable 규칙 검토 A8·A9·A10·A11의 제안값을 그대로 썼다.
const STILL_MIN_HITS = 2; // A8: 반복별 항목은 오늘 2회 이상 걸리고
const STILL_MIN_RATE = 0.2; // A8: 판정한 반복의 20% 이상 걸려야 결론(stillHit·첫 기록·무게 내림)을 바꾼다
const FEW_JUDGED = 6; // 수정 1회차: 판정한 반복이 6회 이하이면 1회 걸림도 20% 이상이면 문턱을 넘은 것으로 본다(3회 중 1회, 5회 중 1회)
const SET_HIT_RATE = 0.5; // A8: 고칠 항목을 고를 때 걸린 세트 평균 항목은 걸림 비율 50%로 본다
const MIN_COMPARE_JUDGED = 5; // A11: 반복 운동은 양쪽 다 판정한 반복이 5회 이상일 때만 좋아짐·나빠짐을 본다
const MIN_HIT_DIFF = 2; // A11: 걸린 횟수가 2회 이상 달라야 좋아짐·나빠짐
const REPS_DIFF = 0.2; // A9: 총 반복 수가 지난번과 20% 넘게 다르면 "지난번과 비슷하게"를 쓰지 않는다
const REPS_SHORT = 0.7; // A10: 총 반복 수가 지난번의 70%보다 적으면 "잘 적응"·"무게를 더하"를 쓰지 않는다

type Ratio = { count: number; total: number };

const fmtKg = (kg: number) => (Number.isInteger(kg) ? String(kg) : kg.toFixed(1));
/** 버티기 운동은 세트 단위('2세트 중 1세트'), 반복 운동은 회 단위('10회 중 3회'). */
const fmtRatio = (m: Ratio, hold = false) => (hold ? `${m.total}세트 중 ${m.count}세트` : `${m.total}회 중 ${m.count}회`);
/** 소수 1자리로 반올림하고 정수면 소수점을 뺀다. */
const fmt1 = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};
/** 항목 값 서식. 각도는 정수, 비율('')은 소수 2자리까지, 나머지(초·배)는 소수 1자리. */
function fmtValue(v: number, unit: SummaryCheck['unit']): string {
  if (unit === '도') return String(Math.round(v));
  if (unit === '') return String(Math.round(v * 100) / 100);
  return fmt1(v);
}

const JONG_N = 4; // 받침 ㄴ
const JONG_M = 16; // 받침 ㅁ
/** 한글 음절의 받침을 바꾼다(jong 0 = 받침 없음). */
const withJong = (syl: string, jong: number) => {
  const c = syl.charCodeAt(0) - 0xac00;
  return String.fromCharCode(0xac00 + c - (c % 28) + jong);
};

/**
 * label의 핵심어(mustTerms용). 2글자 미만 말은 넣지 않는다(상관없는 말에 걸리지 않게).
 * - label 전체
 * - 2글자 이상 낱말(명사형이 아닌 것)
 * - 명사형(-음/-ㅁ) 낱말의 활용형: '앉음' → '앉으'·'앉는'·'앉은', '들림' → '들리'·'들림'·'들린'
 * 예: '뒤꿈치 들림' → ['뒤꿈치 들림', '뒤꿈치', '들리', '들림', '들린'].
 * '·'로 붙은 말은 나눠서 본다: '엉덩이 처짐·들림' → [전체, '엉덩이', '처지', '처짐', '처진', '들리', '들림', '들린'].
 */
export function keyTerms(label: string): string[] {
  const out = [label];
  // '엉덩이 처짐·들림'처럼 '·'로 붙은 말도 낱말마다 나눈다.
  for (const w of label.split(/[\s·]+/)) {
    const lastSyl = w[w.length - 1] ?? '';
    const code = lastSyl.charCodeAt(0) - 0xac00;
    const nominal = code >= 0 && code <= 11171 && code % 28 === JONG_M;
    if (!nominal) {
      if (w.length >= 2) out.push(w);
      continue;
    }
    const stem = w.slice(0, -1);
    const forms = lastSyl === '음'
      ? [`${stem}으`, `${stem}는`, `${stem}은`]
      : [stem + withJong(lastSyl, 0), w, stem + withJong(lastSyl, JONG_N)];
    for (const f of forms) if (f.length >= 2) out.push(f);
  }
  return [...new Set(out)];
}

/** 기록에 넣는 info 항목 단위(Ruling 10). */
const INFO_UNITS_IN_RECORD = new Set<SummaryCheck['unit']>(['초', '배']);

/** 버틴 시간 info 항목 id(플랭크·매달리기). */
const HOLD_TIME_IDS = new Set(['holdTime']);

const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
/** 버티기 세트 수(세트마다 가짜 반복 1개, 한쪽 버티기는 왼·오 합 2). */
const holdSets = (s: ExerciseSummary) => s.repsPerSet.length;
/** 버틴 시간 이름: 둘 중 한 번이라도 2세트 이상이면 '버틴 시간 합'(앱은 세트의 버틴 시간을 모두 더한다, A14). */
const holdName = (...ss: ExerciseSummary[]) => (ss.some((s) => holdSets(s) > 1) ? '버틴 시간 합' : '버틴 시간');

/** 버티기 '세트' 칸: "3세트 버틴 시간 합 90초", 한쪽 버티기는 "3세트 양쪽 버틴 시간 합 90초", 1세트는 '합'을 뺀다(A14). */
function holdSetText(s: ExerciseSummary): string {
  const n = holdSets(s);
  const what = `${s.sides ? '양쪽 ' : ''}버틴 시간${n > 1 ? ' 합' : ''} ${fmt1(s.heldSec!)}초`;
  return n > 0 ? `${n}세트 ${what}` : what;
}

/** 버티기 반복별 항목이 한 세트도 안 나왔을 때의 기록 값("0세트"를 세는 말을 쓰지 않는다). */
const holdNone = (n: number) => (n === 1 ? '1세트에서 나오지 않음' : `${n}세트 모두 나오지 않음`);

/** 날짜, 무게, 세트, 판정 항목(코치 이름), 판정 못 한 반복. */
function record(s: ExerciseSummary): Record<string, string> {
  const r: Record<string, string> = { 날짜: s.date };
  if (s.weightKg !== null) r['무게'] = `${fmtKg(s.weightKg)}kg`;
  const hold = s.heldSec !== null;
  // 앱 summarize가 한쪽 버티기(사이드 플랭크)는 두 쪽 시간을 더해 heldSec에 넣는다.
  if (s.heldSec !== null) r['세트'] = holdSetText(s);
  else if (s.sides && (s.sides.left.length > 0 || s.sides.right.length > 0)) {
    const n = Math.max(s.sides.left.length, s.sides.right.length);
    r['세트'] = `${n}세트 왼 ${s.sides.left.join('·')}회, 오 ${s.sides.right.join('·')}회`;
  } else if (s.repsPerSet.length > 0) r['세트'] = `${s.repsPerSet.length}세트 ${s.repsPerSet.join('·')}회`;
  for (const c of s.checks) {
    // 버티기 운동은 세트 문구에 버틴 시간이 있으므로 같은 뜻의 info 항목은 뺀다.
    if (s.heldSec !== null && HOLD_TIME_IDS.has(c.id)) continue;
    if (c.tier === 'info') {
      // Ruling 10: info는 단위가 '초'·'배'인 것만 넣는다. 각도·단위 없는 info(스쿼트 유형·무릎 대고 함 등)는 LLM이 오해할 수 있어 뺀다.
      // B4: 반복 속도 저하는 걸렸을 때만 싣는다(0.7배를 "저하"로 옮기지 않게).
      if (c.id === 'fatigue' && c.hit <= 0) continue;
      if (c.value !== null && INFO_UNITS_IN_RECORD.has(c.unit)) r[c.label] = `${fmtValue(c.value, c.unit)}${c.unit}`;
    } else if (c.judged > 0) {
      const name = coachName(s.exercise, c);
      if (c.kind === 'perRep') r[name] = hold && c.hit === 0 ? holdNone(c.judged) : fmtRatio({ count: c.hit, total: c.judged }, hold);
      else if (c.value !== null) r[name] = `${fmtValue(c.value, c.unit)}${c.unit}`;
    }
  }
  if (s.unjudged && s.unjudged.count > 0) r[hold ? '판정 못 한 세트' : '판정 못 한 반복'] = fmtRatio(s.unjudged, hold);
  return r;
}

/**
 * 걸림 비율이 10%p 이상 늘면 worse, 줄면 better. 둘 다 판정한 반복이 있을 때만.
 * A11: 반복 운동은 판정한 반복이 양쪽 다 5회 이상이고 걸린 횟수가 2회 이상 달라야 한다(1세트 5회에서 한 번 차이로 "나빠졌다"가 되지 않게).
 * 버티기(세트 단위, 1~3세트)는 비율만 본다.
 */
function rateChange(t: SummaryCheck, l: SummaryCheck, hold: boolean): Change {
  if (t.judged <= 0 || l.judged <= 0) return 'same';
  if (!hold && (t.judged < MIN_COMPARE_JUDGED || l.judged < MIN_COMPARE_JUDGED || Math.abs(t.hit - l.hit) < MIN_HIT_DIFF)) return 'same';
  const d = t.hit / t.judged - l.hit / l.judged;
  if (d >= RATE_STEP - EPS) return 'worse';
  if (d <= -RATE_STEP + EPS) return 'better';
  return 'same';
}

/** 세트 항목: 걸림 여부가 바뀐 경우만(걸림 → 안 걸림 = better). A16: 두 값이 같은 글자로 찍히면 바뀌지 않은 것으로 본다. */
function setChange(t: SummaryCheck, l: SummaryCheck): Change {
  if (t.judged <= 0 || l.judged <= 0) return 'same';
  const th = t.hit > 0;
  const lh = l.hit > 0;
  if (th === lh) return 'same';
  if (t.value !== null && l.value !== null && fmtValue(t.value, t.unit) === fmtValue(l.value, l.unit)) return 'same';
  return th ? 'worse' : 'better';
}

/**
 * 비율 갈래의 주어. 반복(세트) 수가 달라 횟수 대신 비율을 비교할 때 "…횟수가 6회에서 4회로 늘었습니다"처럼
 * 거꾸로 읽히지 않게 주어를 비율로 바꾼다: "…한 횟수" → "…한 비율", "…세트" → "…세트 비율", 그 밖은 "…가 나온 비율".
 */
function ratioSubject(subject: string): string {
  if (subject.endsWith('횟수')) return `${subject.slice(0, -2)}비율`;
  if (subject.endsWith('세트')) return `${subject} 비율`;
  return `${subject}${iga(subject)} 나온 비율`;
}

function perRepSentence(subject: string, t: SummaryCheck, l: SummaryCheck, ch: Change, hold: boolean): string {
  const verb = ch === 'worse' ? '늘었습니다' : '줄었습니다';
  const countAgrees = ch === 'worse' ? t.hit > l.hit : t.hit < l.hit;
  // 버티기 운동은 세트 단위로 말하고, 0세트는 세지 않는다("지난번 1세트에서 나왔고 오늘은 나오지 않았습니다").
  if (hold) {
    // 이 갈래의 subject는 coachHoldSubject다(부르는 쪽이 고른다)
    if (ch === 'better' && t.hit === 0) return `${subject}${iga(subject)} 지난번 ${l.hit}세트였고 오늘은 없었습니다`;
    if (ch === 'worse' && l.hit === 0) return `${subject}${iga(subject)} 지난번에는 없었고 오늘은 ${t.hit}세트였습니다`;
    if (countAgrees) return `${subject}${iga(subject)} ${l.hit}세트에서 ${t.hit}세트로 ${verb}`;
    const rs = ratioSubject(subject);
    return `${rs}${iga(rs)} ${fmtRatio({ count: l.hit, total: l.judged }, true)}에서 ${fmtRatio({ count: t.hit, total: t.judged }, true)}로 ${verb}`;
  }
  if (countAgrees) return `${subject}${iga(subject)} ${l.hit}회에서 ${t.hit}회로 ${verb}`;
  // 반복 수가 달라 횟수와 비율 방향이 어긋나면 양쪽을 모두 쓴다.
  const rs = ratioSubject(subject);
  return `${rs}${iga(rs)} ${fmtRatio({ count: l.hit, total: l.judged })}에서 ${fmtRatio({ count: t.hit, total: t.judged })}로 ${verb}`;
}

function setSentence(name: string, t: SummaryCheck, l: SummaryCheck, ch: Change): string {
  const tail = ch === 'worse' ? '기준에 걸렸습니다' : '기준 안으로 들어왔습니다';
  if (t.value === null || l.value === null) {
    return ch === 'worse' ? `${name}${iga(name)} 이번에는 기준에 걸렸습니다` : `${name}${iga(name)} 이번에는 기준에 걸리지 않았습니다`;
  }
  const lv = `${fmtValue(l.value, l.unit)}${l.unit}`;
  const tv = `${fmtValue(t.value, t.unit)}${t.unit}`;
  return `${name}${iga(name)} ${lv}에서 ${tv}${ro(tv)} 바뀌어 ${tail}`;
}

/** delta = 나빠진 정도(반복별 항목은 오늘 걸림 비율 − 지난번 걸림 비율, 세트 항목은 ±0.5, 버틴 시간은 줄어든 비율). 여럿 나빠지면 가장 큰 것을 고른다(A20). */
type Item = { check: SummaryCheck; change: Change; sentence: string; delta: number };

type Compare = {
  weight: 'up' | 'down' | 'same' | 'unknown';
  items: Item[]; // judge·guide 공통 항목(좋아짐·나빠짐·같음)
};

/** 두 요약의 방식이 같은가(없는 칸은 그 운동의 기본 방식으로 해석) */
function sameVariant(t: ExerciseSummary, l: ExerciseSummary): boolean {
  // resolveItem은 모르는 운동 id에서 resolveEquipment가 TypeError를 던지므로 쓰지 않는다(resolveVariant는 'standard'를 낸다).
  return resolveVariant(t.exercise, t.variant, t.equipment) === resolveVariant(l.exercise, l.variant, l.equipment);
}

function compare(t: ExerciseSummary, l: ExerciseSummary): Compare {
  let weight: Compare['weight'] = 'unknown';
  // 도구가 다르면(바벨 60kg과 덤벨 20kg) 무게를 비교하지 않는다. 도구 칸 없는 옛 요약은 같은 도구로 본다.
  const sameEquipment = t.equipment === undefined || l.equipment === undefined || t.equipment === l.equipment;
  if (!sameEquipment) weight = 'unknown';
  else if (t.weightKg === null && l.weightKg === null) weight = 'same';
  else if (t.weightKg !== null && l.weightKg !== null) {
    const d = t.weightKg - l.weightKg;
    weight = d >= WEIGHT_STEP - EPS ? 'up' : d <= -WEIGHT_STEP + EPS ? 'down' : 'same';
  }

  // 공통 항목만 비교한다(지난번이나 오늘에만 있는 항목은 넣지 않는다). info는 넣지 않는다.
  const hold = t.heldSec !== null;
  const lastById = new Map(l.checks.map((c) => [c.id, c]));
  const items: Item[] = [];
  for (const tc of t.checks) {
    if (tc.tier === 'info') continue;
    const lc = lastById.get(tc.id);
    if (!lc || lc.kind !== tc.kind || tc.judged <= 0 || lc.judged <= 0) continue;
    const change = tc.kind === 'perRep' ? rateChange(tc, lc, hold) : setChange(tc, lc);
    const name = coachName(t.exercise, tc);
    const sentence = change === 'same' ? '' : tc.kind === 'perRep' ? perRepSentence(hold ? coachHoldSubject(t.exercise, tc) : coachSubject(t.exercise, tc), tc, lc, change, hold) : setSentence(name, tc, lc, change);
    const delta = tc.kind === 'perRep' ? tc.hit / tc.judged - lc.hit / lc.judged : change === 'worse' ? 0.5 : change === 'better' ? -0.5 : 0;
    items.push({ check: tc, change, sentence, delta });
  }
  // Ruling 9: 버티기 운동은 버틴 시간을 guide 단계 항목처럼 비교한다(10% 이상 늘면 좋아짐, 줄면 나빠짐).
  if (t.heldSec !== null && l.heldSec !== null && l.heldSec > 0) {
    const r = t.heldSec / l.heldSec - 1;
    const change: Change = r >= HOLD_STEP - EPS ? 'better' : r <= -HOLD_STEP + EPS ? 'worse' : 'same';
    const name = holdName(t, l);
    const check: SummaryCheck = { id: HOLD_ID, label: name, tier: 'guide', kind: 'set', hit: 0, judged: 1, value: t.heldSec, unit: '초' };
    const sentence = change === 'same' ? '' : `${name}${iga(name)} ${fmt1(l.heldSec)}초에서 ${fmt1(t.heldSec)}초로 ${change === 'better' ? '늘었습니다' : '줄었습니다'}`;
    items.push({ check, change, sentence, delta: -r });
  }
  return { weight, items };
}

const maxBy = <T>(xs: T[], f: (x: T) => number): T | undefined => xs.reduce<T | undefined>((b, x) => (b === undefined || f(x) > f(b) ? x : b), undefined);

/**
 * 오늘 "의미 있게" 걸린 항목인가(A8 문턱, 앱 기준 — Fable 규칙 검토 A8의 제안값).
 * - 반복별 항목: 걸린 반복이 2회 이상이면서 판정한 반복의 20% 이상. 판정한 반복이 6회 이하이면 1회라도 20% 이상이면.
 * - 버티기의 반복별 항목(세트 단위, 1~3세트): 한 세트라도 나오면.
 * - 세트 평균 항목: 걸렸으면.
 * 문턱 아래로 걸린 항목은 결론을 바꾸지 않는다(기록 칸에는 그대로 남는다).
 */
function stillHits(c: SummaryCheck, hold: boolean): boolean {
  if (!isGraded(c) || c.judged <= 0 || c.hit <= 0) return false;
  if (c.kind === 'set') return true;
  if (hold) return true;
  const minHits = c.judged <= FEW_JUDGED ? 1 : STILL_MIN_HITS;
  return c.hit >= minHits && c.hit / c.judged >= STILL_MIN_RATE - EPS;
}
const hitRate = (c: SummaryCheck) => (c.kind === 'perRep' ? c.hit / c.judged : SET_HIT_RATE);

type Fix = { check: SummaryCheck; improved: boolean };

/**
 * 고칠 항목 고르기(stillHit·첫 기록·무게 내림이 같이 쓴다, A2·A3·A8).
 * 순서: (1) 지난번보다 좋아지지 않은 항목 먼저(방금 크게 좋아진 항목을 고르지 않는다) (2) judge 단계 먼저
 * (3) 오늘 걸린 비율이 큰 것(세트 평균 항목은 50%로 본다) (4) 설정 순서. 좋아진 항목만 남아 있으면 그것을 고르고 improved로 표시한다.
 */
function pickFix(s: ExerciseSummary, changeOf: (id: string) => Change | undefined): Fix | null {
  const hold = s.heldSec !== null;
  const cands = s.checks.map((c, i) => ({ c, i, better: changeOf(c.id) === 'better' })).filter((x) => stillHits(x.c, hold));
  cands.sort((a, b) => Number(a.better) - Number(b.better)
    || Number(a.c.tier !== 'judge') - Number(b.c.tier !== 'judge')
    || hitRate(b.c) - hitRate(a.c)
    || a.i - b.i);
  const top = cands[0];
  return top ? { check: top.c, improved: top.better } : null;
}

/** 평가 세트 만들기·시험용: 오늘 "의미 있게" 걸린 항목인가(stillHits와 같다). */
export function meaningfulHit(s: ExerciseSummary, c: SummaryCheck): boolean {
  return stillHits(c, s.heldSec !== null);
}

/** 평가 세트 만들기·시험용: buildCoachFacts가 고칠 항목으로 고르는 항목 id(첫 기록은 비교 없이, 나머지는 지난번과 견주어). 없으면 null. */
export function coachFixId(today: ExerciseSummary, lastIn: ExerciseSummary | null): string | null {
  const last = lastIn && sameVariant(today, lastIn) ? lastIn : null;
  if (!last) return pickFix(today, () => undefined)?.check.id ?? null;
  const c = compare(today, last);
  return pickFix(today, (id) => c.items.find((i) => i.check.id === id)?.change)?.check.id ?? null;
}

/** 고칠 항목이 오늘 몇 회(세트) 나왔는지의 사실 문장(A9·평가 세트 검사 1-5의 1: stillHit 결론에 이유를 넣는다). */
function hitFact(ex: string, f: Fix, hold: boolean): string {
  const c = f.check;
  if (c.kind === 'set') {
    const name = coachName(ex, c);
    if (c.value === null) return `${name}${iga(name)} 오늘 기준에 걸렸습니다`;
    const v = `${fmtValue(c.value, c.unit)}${c.unit}`;
    return `${name}${iga(name)} 오늘 ${v}${ro(v)} 기준에 걸렸습니다`;
  }
  const sub = hold ? coachHoldSubject(ex, c) : coachSubject(ex, c);
  // 좋아진 항목은 '좋아진 점' 문장이 이미 바뀐 값을 말한다. 비율만 줄고 횟수는 늘 수도 있어 "줄었지만"은 쓰지 않고,
  // 그 문장과 떨어져 놓여도 어느 항목인지 알 수 있게 주어를 은/는으로 남긴다("…횟수는 오늘도 30회 중 12회였습니다").
  if (f.improved) {
    const n = hold ? `${c.judged}세트 중 ${c.hit}세트였습니다` : `${c.judged}회 중 ${c.hit}회였습니다`;
    return `${sub}${eunneun(sub)} 오늘도 ${n}`;
  }
  const n = hold ? `${c.judged}세트 중 ${c.hit}세트였습니다` : `${c.judged}회 중 ${c.hit}회 나왔습니다`;
  return `${sub}${iga(sub)} 오늘 ${n}`;
}

/** 무게 내림 결론의 "…나아지면" 절: 고칠 항목을 이름으로 말한다(2026-12-29, "이 항목이"는 무엇인지 알 수 없었다). */
function fixedClause(ex: string, f: Fix, hold: boolean): string {
  const c = f.check;
  if (c.id === HOLD_ID) return `${c.label}${iga(c.label)} 다시 늘면`;
  if (c.kind === 'set') {
    const name = coachName(ex, c);
    return `${name}${iga(name)} 기준 안으로 들어오면`;
  }
  const sub = hold ? coachHoldSubject(ex, c) : coachSubject(ex, c);
  return `${sub}${iga(sub)} 줄면`;
}

/** 할 일 구절과 핵심어. 표(items.ts)에 없는 항목(시험용 설정 등)은 이름으로 만든다. */
function wordsOf(ex: string, c: SummaryCheck): ItemWords {
  const w = itemWords(ex, c.id);
  // 덤벨로 하면 '바를' 대신 '덤벨을'(설정 이름이 '덤벨이 몸에서 멂')
  if (w && c.id === 'barDistance' && c.label.includes('덤벨')) return { ...w, action: w.action.replace('바를', '덤벨을') };
  if (w) return w;
  const name = coachName(ex, c);
  return { action: c.kind === 'perRep' ? `${name}${eul(name)} 줄이` : `${name}${eul(name)} 고치`, terms: keyTerms(name) };
}

const ENTRIES: readonly ExerciseEntry[] = CATALOG;
/** 철봉 운동(촬영 안내가 "철봉과 손이 보이게"다). 값은 운동 파일의 camera.bar. */
export const BAR_EXERCISES = new Set<string>(ENTRIES.flatMap((e) => (e.camera?.bar ? [e.id] : [])));
/** 폰을 허리 높이가 아니라 낮게 두는 운동(앱 자리 잡기 화면 Placement.tsx의 LOW_CAMERA와 같은 운동, 문구는 다르다). 값은 운동 파일의 camera.lowCoach. */
export const LOW_CAMERA: Record<string, string> = Object.fromEntries(
  ENTRIES.flatMap((e) => (e.camera?.lowCoach !== undefined ? [[e.id, e.camera.lowCoach]] : [])),
);

/**
 * 촬영 권고(A6). 운동 설정의 기본 촬영 각도(판정 항목이 있는 각도 중 기본 각도 먼저)를 따른다. 앱 자리 잡기 화면과 같은 위치를 말한다.
 * 측면 "몸 바로 옆 허리 높이에", 정면 "몸 정면 허리 높이에", 발 쪽 "발 쪽 벤치 높이에", 철봉 운동 정면 "몸 정면에".
 */
function cameraAdvice(s: ExerciseSummary): string {
  let view: View = 'side';
  if (isExerciseId(s.exercise)) {
    registerBuiltinSpecs(); // 멱등
    const eq = resolveItem({ exercise: s.exercise, equipment: s.equipment, weightKg: s.weightKg ?? undefined }).equipment;
    const spec = specFor(s.exercise, eq, s.variant);
    if (spec) {
      const usable = spec.views.filter((v) => v.checks.length > 0).map((v) => v.view);
      view = usable.includes(spec.defaultView) ? spec.defaultView : (usable[0] ?? spec.defaultView);
    }
  }
  const bar = BAR_EXERCISES.has(s.exercise);
  const what = bar ? (view === 'front' ? '철봉과 몸 전체가' : '철봉부터 발끝까지') : '몸 전체가';
  const place = view === 'front' ? (bar ? '몸 정면에' : '몸 정면 허리 높이에')
    : view === 'feet' ? '발 쪽 벤치 높이에'
      : view === 'head' ? '머리 쪽 벤치 높이에'
        : view === 'back' ? '몸 뒤쪽 허리 높이에'
          : view === 'diag45' ? '몸 비스듬한 앞쪽 허리 높이에'
            : LOW_CAMERA[s.exercise] ? `몸 바로 옆 ${LOW_CAMERA[s.exercise]}` : bar ? '몸 바로 옆에' : '몸 바로 옆 허리 높이에';
  return `다음 운동은 ${what} 화면에 들어오도록 폰을 ${place} 두시길 바랍니다`;
}

/**
 * 앱이 "실패 지점까지 하지 않아야 합니다"라고 안내하는 운동·도구(바벨 벤치프레스, 오버헤드 트라이셉스 익스텐션)와
 * "처음에는 짧은 범위로" 안내하는 노르딕 컬(A7, 운동 파일의 coach.skipFailureAdvice). 이 운동에는 "실패 가까이까지 반복"을 권하지 않는다.
 */
export function skipsFailureAdvice(exercise: ExerciseId, equipment: Equipment): boolean {
  if (ENTRY_BY_ID.get(exercise)?.coach.skipFailureAdvice) return true;
  return safetyNote(exercise, equipment)?.includes('실패 지점') ?? false;
}

function noFailureAdvice(s: ExerciseSummary): boolean {
  const eq = summaryEquipment(s);
  return eq !== null && isExerciseId(s.exercise) && skipsFailureAdvice(s.exercise, eq);
}

/**
 * 수정 1회차(Important 2b): 오늘 문턱 아래로라도 걸린 항목이 있을 때 자세 칭찬으로 읽히는 말. 이때는 "같은 방식으로 기록을 이어 가"처럼 중립 권유를 쓴다.
 */
const POSTURE_PRAISE = ['같은 자세', '지금 자세를', '자세를 지키'];
/** 오늘 걸린 항목이 있는 결론에서 쓰면 안 되는 말(A17). */
const NOT_KEEP = ['같은 자세', '지금 자세를 지키', '잘 적응', '무게를 더하', '무게를 올려 보'];
/** 무게를 올린 뒤의 결론에서 "더 올리라"고 권하는 꼴(A15: "아직 무게를 더 올릴 때가 아닙니다"는 막지 않는다). */
const NO_MORE_UP = ['무게를 더 올려 보', '무게를 더 올리시'];

type FinishOpts = {
  kind: ConclusionKind;
  /** 결론에 관련된 항목 id(근거 문장을 고른다). */
  checkIds: string[];
  결론: string;
  better: string[];
  worse: string[];
  mustTerms?: string[];
  forbidden?: string[];
  ev?: EvidenceOpts;
};

/** 지난번 기록이 없어도 만들 수 있는 값. */
type BaseCx = {
  today: ExerciseSummary;
  last: ExerciseSummary | null;
  ex: string;
  hold: boolean;
  base: Pick<CoachFacts, '운동' | '오늘' | '지난번'>;
  act: (c: SummaryCheck) => string;
  fixTerms: (c: SummaryCheck) => string[];
  /** 오늘 판정한 자세 항목이 있는가(없으면 "같은 자세"라는 말을 쓰지 않는다, A2·A13). */
  posture: boolean;
  /** 오늘 걸린 판정·안내 항목이 하나라도 있는가(문턱 아래 포함). 있으면 자세 칭찬 대신 중립 권유를 쓴다(수정 1회차 Important 2b). */
  anyHit: boolean;
  praiseBan: string[];
  /** 오늘 실패 지점에 도달한 세트로 만든 실패 결론(없으면 null) */
  failure: FailureConclusion | null;
  finish: (o: FinishOpts) => CoachFacts;
};

/** "다음 운동은 {할 일}는 데 집중하시길 바랍니다" */
const focusOn = (what: string) => `다음 운동은 ${what}는 데 집중하시길 바랍니다`;

function baseCx(today: ExerciseSummary, last: ExerciseSummary | null): BaseCx {
  const ex = today.exercise;
  const base = {
    운동: today.label,
    오늘: record(today),
    지난번: last ? record(last) : null,
  };
  const finish = (o: FinishOpts): CoachFacts => ({
    ...base,
    '좋아진 점': o.better,
    '나빠진 점': o.worse,
    결론: o.결론,
    근거: evidenceFor(o.kind, ex, o.checkIds, today.equipment, today.variant, o.ev ?? {}),
    kind: o.kind,
    mustTerms: [...new Set(o.mustTerms ?? [])],
    forbidden: [...new Set(o.forbidden ?? [])],
  });
  const anyHit = today.checks.some((x) => isGraded(x) && x.judged > 0 && x.hit > 0);
  return {
    today,
    last,
    ex,
    hold: today.heldSec !== null,
    base,
    act: (c) => wordsOf(ex, c).action,
    fixTerms: (c) => wordsOf(ex, c).terms,
    posture: today.checks.some((x) => isGraded(x) && x.judged > 0),
    anyHit,
    praiseBan: anyHit ? POSTURE_PRAISE : [],
    failure: failureConclusion(today),
    finish,
  };
}

/** 1 camera: 판정 못 한 반복이 절반을 넘으면 촬영 권고. */
function cameraRule({ today, hold, finish }: BaseCx): CoachFacts | undefined {
  const u = today.unjudged;
  if (!(u && u.total > 0 && u.count / u.total > UNJUDGED_MAX)) return undefined;
  return finish({
    kind: 'camera',
    checkIds: [],
    결론: `이번에는 ${u.count}${hold ? '세트' : '회'}를 판정하지 못했습니다. ${cameraAdvice(today)}`,
    better: [], worse: [], mustTerms: ['화면'], forbidden: ['좋아졌', '나빠졌'],
  });
}

/** 2 first: 오늘 걸린 항목이 있으면(judge·guide, 반복별·세트 평균 모두) 그 항목을 고치라고 한다(A2). */
function firstRule({ today, last, ex, hold, act, posture, anyHit, praiseBan, finish }: BaseCx): CoachFacts | undefined {
  if (last) return undefined;
  const fix = pickFix(today, () => undefined);
  const 결론 = fix
    ? `첫 기록입니다. ${hitFact(ex, fix, hold)}. ${focusOn(act(fix.check))}`
    : anyHit
      ? '첫 기록입니다. 다음 운동에서도 같은 방식으로 기록을 이어 가시길 바랍니다'
      : posture
        ? '첫 기록입니다. 다음 운동에서도 같은 자세로 기록을 이어 가시길 바랍니다'
        : '첫 기록입니다. 다음 운동에서도 기록을 이어 가시길 바랍니다';
  return finish({
    kind: 'first', checkIds: fix ? [fix.check.id] : [], 결론, better: [], worse: [], mustTerms: ['첫'],
    forbidden: fix ? ['좋아졌', '나빠졌', ...NOT_KEEP] : ['좋아졌', '나빠졌', ...praiseBan],
  });
}

/**
 * 실패 결론(2026-12-30). 사용자가 세트 끝에 "실패 지점 도달"을 고른 세트가 있으면 낸다.
 * 위험 운동은 촬영 결론 바로 뒤, 첫 기록은 첫 기록 결론 앞, 그 밖은 자세가 나빠진 결론들 뒤에 온다.
 */
function failureRule({ failure, finish }: BaseCx): CoachFacts | undefined {
  if (!failure) return undefined;
  return finish({
    kind: 'failure', checkIds: failure.checkIds, 결론: failure.결론, better: [], worse: [],
    mustTerms: ['실패'], forbidden: failure.forbidden, ev: { failure: failure.failureEvidence },
  });
}
const riskyFailureRule = (cx: BaseCx) => (cx.failure?.risky ? failureRule(cx) : undefined);
const firstRecordFailureRule = (cx: BaseCx) => (cx.last ? undefined : failureRule(cx));

const BASE_RULES: readonly ((cx: BaseCx) => CoachFacts | undefined)[] = [cameraRule, riskyFailureRule, firstRecordFailureRule, firstRule];

export function buildCoachFacts(today: ExerciseSummary, lastIn: ExerciseSummary | null): CoachFacts {
  // 방식이 다르면(친업과 오버그립 턱걸이) 지난번이 없는 것처럼 다룬다. 방식 칸 없는 옛 요약은 기본 방식이다
  const last = lastIn && sameVariant(today, lastIn) ? lastIn : null;
  const bcx = baseCx(today, last);
  const early = firstMatch(BASE_RULES, bcx);
  if (early) return early;
  // firstRule이 지난번 기록이 없으면 늘 결론을 내므로 여기에는 오지 않는다.
  if (!last) throw new Error('buildCoachFacts: firstRule이 결론을 내지 않았습니다');
  // 지금까지처럼 camera·first 규칙 뒤에 비교 값을 만든다.
  const cx = lastCx(bcx, last);
  return firstMatch(LAST_RULES, cx) ?? keepGoing(cx);
}

/** 먼저 맞는 규칙이 이긴다. */
function firstMatch<C>(rules: readonly ((cx: C) => CoachFacts | undefined)[], cx: C): CoachFacts | undefined {
  for (const rule of rules) {
    const out = rule(cx);
    if (out) return out;
  }
  return undefined;
}

/** 지난번 기록이 있을 때만 만드는 비교 값. */
type LastCx = BaseCx & {
  last: ExerciseSummary;
  c: Compare;
  better: string[];
  worse: string[];
  judgeWorse: Item[];
  guideWorse: Item[];
  /** 무게 결론의 비교 대상: 공통 judge 항목. 공통 judge 항목이 없는 운동은 guide 항목을 대신 쓴다(R3). */
  judgeItems: Item[];
  target: Item[];
  targetWorse: Item[];
  targetBetter: Item[];
  lk: string;
  tk: string;
  /** "무게를 {lk}에서 {tk}으로 " (뒤에 '올렸습니다'·'내린 뒤' 등을 붙인다) */
  moved: string;
  /** A9: 무게가 바뀌었으면 결론 앞에서 그 사실을 말한다("지난번과 비슷하게"를 붙이지 않는다). */
  weightLead: string;
  weightPart: string;
  repsDiffer: boolean;
  repsShort: boolean;
  fix: Fix | null;
  lastHoldGoal: () => string;
  /** stillHit: 오늘 걸린 사실 → 할 일. lead는 결론 앞 문장(무게 사실 등). */
  stillHit: (f: Fix, lead: string, goodPoints: string[], part: string, extraForbidden?: string[]) => CoachFacts;
};

function lastCx(bcx: BaseCx, last: ExerciseSummary): LastCx {
  const { today, ex, hold, act, fixTerms, finish } = bcx;
  const c = compare(today, last);
  const better = c.items.filter((i) => i.change === 'better').map((i) => i.sentence);
  const worse = c.items.filter((i) => i.change === 'worse').map((i) => i.sentence);
  const changeOf = (id: string) => c.items.find((i) => i.check.id === id)?.change;
  const judgeWorse = c.items.filter((i) => i.check.tier === 'judge' && i.change === 'worse');
  const guideWorse = c.items.filter((i) => i.check.tier === 'guide' && i.change === 'worse');
  const judgeItems = c.items.filter((i) => i.check.tier === 'judge');
  const target = judgeItems.length > 0 ? judgeItems : c.items.filter((i) => i.check.tier === 'guide');
  const targetWorse = target.filter((i) => i.change === 'worse');
  const targetBetter = target.filter((i) => i.change === 'better');
  const lk = last.weightKg !== null ? `${fmtKg(last.weightKg)}kg` : '';
  const tk = today.weightKg !== null ? `${fmtKg(today.weightKg)}kg` : '';
  const moved = `무게를 ${lk}에서 ${tk}으로 `;
  const weightLead = c.weight === 'up' ? `${moved}올렸습니다. ` : c.weight === 'down' ? `${moved}내렸습니다. ` : '';
  const weightPart = c.weight === 'up' || c.weight === 'down' ? `${tk}으로 ` : '';
  // A9·A10: 총 반복 수(버티기는 보지 않는다)
  const tReps = sumOf(today.repsPerSet);
  const lReps = sumOf(last.repsPerSet);
  const repsDiffer = !hold && lReps > 0 && Math.abs(tReps - lReps) / lReps > REPS_DIFF + EPS;
  const repsShort = !hold && lReps > 0 && tReps < REPS_SHORT * lReps - EPS;
  const fix = pickFix(today, changeOf);
  const lastHoldGoal = () => (holdSets(last) > 1
    ? `지난번처럼 버틴 시간 합 ${fmt1(last.heldSec!)}초를 채워 보시길 바랍니다`
    : `지난번처럼 ${fmt1(last.heldSec!)}초를 버텨 보시길 바랍니다`);
  const stillHit = (f: Fix, lead: string, goodPoints: string[], part: string, extraForbidden: string[] = []) =>
    finish({
      kind: 'stillHit', checkIds: [f.check.id], 결론: `${lead}${hitFact(ex, f, hold)}. ${focusOn(`${part}${act(f.check)}`)}`,
      better: goodPoints, worse, mustTerms: [...fixTerms(f.check), ...(part ? [tk] : [])], forbidden: [...NOT_KEEP, ...extraForbidden],
    });
  return {
    ...bcx, last, c, better, worse, judgeWorse, guideWorse, judgeItems, target, targetWorse, targetBetter,
    lk, tk, moved, weightLead, weightPart, repsDiffer, repsShort, fix, lastHoldGoal, stillHit,
  };
}

/** 버틴 시간 항목의 할 일 구절 "지난번처럼 {버틴 시간(합)} {N}초를 채우" */
const holdFillAct = ({ today, last }: LastCx) => `지난번처럼 ${holdName(today, last)} ${fmt1(last.heldSec!)}초를 채우`;

/** 3a 무게 올림(오늘·지난번 무게 모두 있음) 뒤 비교 대상이 나빠졌으면 weightUpWorse. 아니면 undefined로 아래 규칙에 넘긴다. */
function weightUpWorseRule(cx: LastCx): CoachFacts | undefined {
  const { act, finish, c, better, worse, judgeItems, targetWorse, lk, tk, moved } = cx;
  if (c.weight !== 'up') return undefined;
  const first = maxBy(targetWorse, (i) => i.delta);
  if (first) {
    const cc = first.check;
    const holdItem = cc.id === HOLD_ID;
    // A15: 같은 일을 두 번 말하지 않게 그 항목의 나빠진 문장에 무게 사실을 합친다.
    const worseOut = worse.map((s) => (s === first.sentence ? `${moved}올린 뒤 ${s}` : s));
    const a = holdItem ? holdFillAct(cx) : act(cc);
    // A15: 비교 대상이 안내(guide) 항목뿐이면 무게를 되돌리라고 하지 않는다(임시 기준 항목 하나로 무게를 내리게 하지 않는다).
    if (judgeItems.length === 0 && !holdItem) {
      return finish({
        kind: 'weightUpWorse', checkIds: [cc.id], 결론: `다음 운동도 ${tk}으로 하되 ${a}는 데 집중하시길 바랍니다`, better, worse: worseOut,
        mustTerms: [tk], forbidden: [...NO_MORE_UP, '같은 자세', '잘 적응'],
      });
    }
    return finish({
      kind: 'weightUpWorse', checkIds: [cc.id], 결론: `아직 무게를 올릴 때가 아닙니다. ${focusOn(`${lk}으로 먼저 ${a}`)}`,
      better, worse: worseOut, mustTerms: [lk], forbidden: [`${tk}을 유지`, ...NO_MORE_UP],
    });
  }
  return undefined;
}

/**
 * 3b 무게 올림 뒤 자세 항목이 있고 나빠진 것이 없으면 stillHit·weightUpOk. 아니면 undefined로 아래 규칙에 넘긴다.
 * 나빠진 항목이 없을 때만 맞으므로 판정·안내 나빠짐 규칙과 겹치지 않는다(실패 결론 뒤에 둔다).
 */
function weightUpOkRule(cx: LastCx): CoachFacts | undefined {
  const { anyHit, praiseBan, finish, c, better, worse, target, tk, moved, repsShort, fix, stillHit } = cx;
  if (c.weight !== 'up') return undefined;
  // 비교할 자세 항목이 있고 나빠진 항목이 없을 때만 "적응했다"고 말한다(R4). guide만 나빠졌으면 guideWorse로 간다.
  // 버틴 시간(Ruling 9)은 자세 항목이 아니므로 "적응했다"의 근거로 세지 않는다.
  if (!(c.items.some((i) => i.check.id !== HOLD_ID) && worse.length === 0)) return undefined;
  const raised = [`${moved}올렸습니다`, ...better];
  // 나빠진 항목은 없어도 오늘 기준에 걸린 항목이 있으면 "잘 적응한다"가 아니라 그 항목을 고치라고 한다(A19: 오늘 무게를 넣는다).
  if (fix) return stillHit(fix, '무게를 올린 뒤에도 나빠진 항목은 없습니다. ', raised, `${tk}으로 `, NO_MORE_UP);
  const ids = target.map((i) => i.check.id);
  // A10: 반복이 지난번의 70%보다 적으면 "잘 적응"이라고 하지 않는다.
  if (repsShort) {
    return finish({
      kind: 'weightUpOk', checkIds: ids,
      결론: `무게를 올린 뒤에도 자세 항목은 나빠지지 않았습니다. 다음 운동은 ${tk}으로 횟수를 지난번만큼 채워 보시길 바랍니다`,
      better: raised, worse, mustTerms: [tk], forbidden: ['잘 적응', ...NO_MORE_UP, ...praiseBan],
    });
  }
  if (anyHit) {
    return finish({
      kind: 'weightUpOk', checkIds: ids,
      결론: `무게를 올린 뒤에도 나빠진 항목은 없습니다. 다음 운동도 ${tk}으로 지금처럼 기록을 이어 가시길 바랍니다`,
      better: raised, worse, mustTerms: [tk], forbidden: ['잘 적응', ...NO_MORE_UP, ...praiseBan],
    });
  }
  return finish({
    kind: 'weightUpOk', checkIds: ids, 결론: `새 무게에 잘 적응하고 있습니다. 다음 운동도 ${tk}으로 같은 자세를 지키시길 바랍니다`,
    better: raised, worse, mustTerms: [tk],
  });
}

/** 3c 무게 내림: 비교 대상 항목이 좋아졌고 그중 나빠진 것이 없을 때만(A3: 고칠 항목이 남았으면 그 항목을 짚는다) */
function weightDownRule(cx: LastCx): CoachFacts | undefined {
  const { ex, hold, act, anyHit, praiseBan, finish, c, better, worse, targetWorse, targetBetter, tk, moved, fix } = cx;
  if (!(c.weight === 'down' && targetBetter.length > 0 && targetWorse.length === 0)) return undefined;
  const w = maxBy(c.items.filter((i) => i.change === 'worse'), (i) => i.delta);
  // 수정 1회차(Minor 2, A5와 같게): 오늘 판정 항목이 문턱을 넘게 걸려 있고 좋아지지 않았으면 나빠진 안내 항목보다 그것을 먼저 고친다.
  const judgeFirst = fix !== null && fix.check.tier === 'judge' && !fix.improved;
  const fromWorse = w !== undefined && !judgeFirst;
  const fixC: Fix | null = fromWorse ? { check: w!.check, improved: false } : fix;
  if (fixC) {
    const factPart = fromWorse ? '' : `${hitFact(ex, fixC, hold)}. `;
    const a = fixC.check.id === HOLD_ID ? holdFillAct(cx) : act(fixC.check);
    return finish({
      kind: 'weightDownBetter', checkIds: [fixC.check.id],
      결론: `${moved}내렸습니다. ${factPart}다음 운동은 ${tk}으로 ${a}는 데 집중하고, ${fixedClause(ex, fixC, hold)} 무게를 다시 올려 보시길 바랍니다`,
      better, worse, mustTerms: [tk, '다시 올'], forbidden: ['무게를 더 내리', '같은 자세', '자세를 지키고 있', '잘 적응'],
    });
  }
  const ids = targetBetter.map((i) => i.check.id);
  if (anyHit) {
    return finish({
      kind: 'weightDownBetter', checkIds: ids,
      결론: `${moved}내린 뒤 나빠진 항목은 없습니다. 이 무게로 두 번 더 기록한 뒤 무게를 다시 올려 보시길 바랍니다`,
      better, worse, mustTerms: [tk, '다시 올'], forbidden: ['무게를 더 내리', '잘 적응', ...praiseBan],
    });
  }
  return finish({
    kind: 'weightDownBetter', checkIds: ids,
    결론: `${moved}내린 뒤 나빠진 항목 없이 자세를 지키고 있습니다. 같은 자세를 두 번 더 지킨 뒤 무게를 다시 올려 보시길 바랍니다`,
    better, worse, mustTerms: [tk, '다시 올'], forbidden: ['무게를 더 내리'],
  });
}

/** 4 judgeWorse: 가장 많이 늘어난 항목(A20) */
function judgeWorseRule({ act, fixTerms, finish, judgeWorse, better, worse, weightLead }: LastCx): CoachFacts | undefined {
  const jw = maxBy(judgeWorse, (i) => i.delta);
  if (!jw) return undefined;
  const ids = [jw.check.id, ...judgeWorse.filter((i) => i !== jw).map((i) => i.check.id)];
  return finish({
    kind: 'judgeWorse', checkIds: ids, 결론: `${weightLead}${focusOn(act(jw.check))}`, better, worse,
    mustTerms: fixTerms(jw.check), forbidden: NOT_KEEP,
  });
}

/** 5 guideWorse. A5: 오늘 judge 항목이 문턱을 넘게 걸려 있으면 그 항목을 고치는 것이 먼저라 stillHit로 간다(나빠진 안내 항목은 '나빠진 점'에 남는다). */
function guideWorseRule({ act, fixTerms, finish, guideWorse, better, worse, weightLead, fix, lastHoldGoal }: LastCx): CoachFacts | undefined {
  const gw = maxBy(guideWorse, (i) => i.delta);
  // 수정 1회차(Important 1): 좋아진 판정 항목은 건너뛰는 까닭이 되지 않는다.
  if (!(gw && !(fix && fix.check.tier === 'judge' && !fix.improved))) return undefined;
  const ids = [gw.check.id, ...guideWorse.filter((i) => i !== gw).map((i) => i.check.id)];
  if (gw.check.id === HOLD_ID) {
    return finish({ kind: 'guideWorse', checkIds: ids, 결론: `${weightLead}다음 운동은 ${lastHoldGoal()}`, better, worse, mustTerms: HOLD_TERMS, forbidden: NOT_KEEP });
  }
  // A4: "X에 주의하며 지금 자세를 지키십시오" 대신 할 일 구절
  return finish({ kind: 'guideWorse', checkIds: ids, 결론: `${weightLead}${focusOn(act(gw.check))}`, better, worse, mustTerms: fixTerms(gw.check), forbidden: NOT_KEEP });
}

/** 6 stillHit: 지난번과 비교해 나빠지지 않았어도 오늘 문턱을 넘게 걸린 judge·guide 항목이 있으면 그 항목을 고치라고 한다. */
function stillHitRule({ fix, stillHit, weightLead, better, weightPart }: LastCx): CoachFacts | undefined {
  return fix ? stillHit(fix, weightLead, better, weightPart) : undefined;
}

/** 8 allBetter(여기까지 왔으면 judge·guide 나빠짐도, 오늘 문턱을 넘게 걸린 항목도 없다). 무게를 내렸으면 "무게를 더하라"가 맞지 않아 keepGoing으로 간다(R4). */
function allBetterRule({ today, hold, praiseBan, finish, c, better, worse, weightLead, repsShort }: LastCx): CoachFacts | undefined {
  if (!(better.length > 0 && worse.length === 0 && c.weight !== 'down')) return undefined;
  const noFail = noFailureAdvice(today);
  // 맨몸(오늘 무게 없음, A23)은 무게를 더할 수 없으므로 횟수를 말한다. 안전 안내 운동은 실패 가까이를 권하지 않는다(A7).
  const next = hold
    ? '다음 운동은 같은 자세로 조금 더 오래 버텨 보시길 바랍니다'
    : repsShort
      ? '다음 운동은 횟수를 지난번만큼 채워 보시길 바랍니다'
      : today.weightKg === null
        ? (noFail ? '다음 운동은 횟수를 조금 늘려 보시길 바랍니다' : '다음 운동은 횟수를 늘리거나 실패 가까이까지 반복해 보시길 바랍니다')
        : noFail
          ? '다음 운동은 무게를 조금 올리거나 횟수를 한두 번 늘려 보시길 바랍니다'
          : '다음 운동은 무게를 더하거나 실패 가까이까지 반복해 보시길 바랍니다';
  // "실패 가까이까지 하면 가벼운 무게로도"는 무게를 드는 반복 운동에서 실패 가까이를 권할 때만 붙인다(C1·A7).
  const failure = !hold && !repsShort && today.weightKg !== null && !noFail;
  return finish({
    kind: 'allBetter', checkIds: c.items.filter((i) => i.change === 'better').map((i) => i.check.id), 결론: `${weightLead}나빠진 항목 없이 좋아졌습니다. ${next}`,
    better, worse, mustTerms: ['좋아'], forbidden: praiseBan, ev: { failure },
  });
}

type LastRule = (cx: LastCx) => CoachFacts | undefined;

/** 실패보다 앞선 자세 결론: 실패 세트가 있으면 결론 앞에 실패 사실 문장 하나만 붙인다. */
const withFailureFact = (rule: LastRule): LastRule => (cx) => {
  const out = rule(cx);
  return out && cx.failure ? { ...out, 결론: `${cx.failure.fact}. ${out.결론}` } : out;
};

// 반복 속도 저하로 내던 피로 결론(7)은 2026-12-30에 뺐다(실패 결론이 사용자가 고른 실패 지점으로 대신한다).
const LAST_RULES: readonly LastRule[] = [
  ...[weightUpWorseRule, weightDownRule, judgeWorseRule, guideWorseRule].map(withFailureFact),
  failureRule, weightUpOkRule, stillHitRule, allBetterRule,
];

/** 9 keepGoing(어느 규칙도 맞지 않을 때). A9: 앞 문장을 상태로 고른다. A13: 버티기·판정 없는 기록에 맞는 권유. */
function keepGoing({ hold, base, posture, anyHit, praiseBan, finish, c, better, worse, tk, weightLead, repsDiffer }: LastCx): CoachFacts {
  const comparable = c.items.some((i) => i.check.id !== HOLD_ID);
  const set = base.오늘['세트'];
  let head = weightLead || (repsDiffer && set ? `오늘은 ${set}${eul(set)} 했습니다. ` : '지난번과 비슷하게 운동했습니다. ');
  if (posture && !comparable) head += '오늘은 지난번과 견줄 자세 기록이 없습니다. ';
  const keep = posture && comparable && !anyHit;
  const next = hold
    ? (keep ? '다음 운동도 같은 자세로 같은 시간을 버텨 보시길 바랍니다' : '다음 운동도 같은 시간을 버텨 보시길 바랍니다')
    : anyHit
      ? (c.weight === 'down' ? `다음 운동도 ${tk}으로 지금처럼 기록을 이어 가시길 바랍니다` : '다음 운동도 같은 방식으로 기록을 이어 가시길 바랍니다')
      : !keep
        ? '다음 운동도 기록을 이어 가시길 바랍니다'
        : c.weight === 'down'
          ? `다음 운동도 ${tk}으로 지금 자세를 그대로 이어 가시길 바랍니다`
          : '다음 운동도 지금 자세를 그대로 이어 가시길 바랍니다';
  return finish({
    kind: 'keepGoing', checkIds: [], 결론: `${head}${next}`, better, worse,
    mustTerms: hold ? ['버텨'] : ['이어 가'], forbidden: ['무게를 더하', '줄이는 데 집중', ...praiseBan],
  });
}

// ---- 판정 결과 → 요약 항목 ----

/**
 * custom 항목의 값 단위. label 끝 괄호('(도)'·'(초)')가 있으면 그것을 쓰고, 없으면 이 표를 쓴다.
 * 'ms'는 밀리초라 초로 바꾼다(스쿼트 빠른 반복 = 평균 반복 시간 ms).
 */
const CUSTOM_UNITS: Record<string, SummaryCheck['unit'] | 'ms'> = {
  descent: 'ms',
  trunkTibia: '도',
};

/**
 * 운동 설정의 항목(CheckSpec)과 한 세트(또는 합친) 판정 결과(CheckResult) → 요약 항목.
 * - kind: aggregate가 perRep이거나 angle·contact면 'perRep', 그 밖(setMean·setMedian·fatigue)은 'set'.
 * - unit: angle·각도 custom '도', tempo·시간 '초'(ms는 초로 바꿔 소수 1자리), fatigue '배', 비율 ''.
 * - fatigue는 info여도 문턱을 넘으면 걸림(hit=1)이다(엔진은 info의 hit를 늘 false로 둔다).
 */
export function toSummaryCheck(spec: CheckSpec, r: CheckResult): SummaryCheck {
  const paren = /\((도|초)\)$/.exec(spec.label);
  const label = paren ? spec.label.slice(0, paren.index).trim() : spec.label;
  const perRep =
    spec.kind === 'angle' || spec.kind === 'contact' || ((spec.kind === 'tempo' || spec.kind === 'custom') && spec.aggregate === 'perRep');

  let unit: SummaryCheck['unit'] = '';
  let ms = false;
  if (spec.kind === 'angle') unit = '도';
  else if (spec.kind === 'tempo') { unit = '초'; ms = true; }
  else if (spec.kind === 'fatigue') unit = '배';
  else if (spec.kind === 'custom') {
    const u = paren ? (paren[1] as '도' | '초') : (CUSTOM_UNITS[spec.id] ?? '');
    if (u === 'ms') { unit = '초'; ms = true; }
    else unit = u;
  }

  const base = { id: spec.id, label, tier: spec.tier, judged: r.judged };
  if (perRep) return { ...base, kind: 'perRep', hit: r.hitIndexes.length, value: null, unit };

  let value = r.value;
  if (value !== null && ms) value = Math.round(value / 100) / 10;
  let hit = r.hit;
  if (spec.kind === 'fatigue') hit = r.value !== null && passes(r.value, spec.op, spec.threshold);
  else if (spec.kind === 'custom' || spec.kind === 'tempo') {
    // I1: 세트 평균 항목은 저장된 hit(분석할 때의 문턱)를 쓰지 않고 지금 설정의 문턱으로 다시 판정한다.
    // 문턱을 바꾼 뒤(스쿼트 빠른 내림 1초 → 2초) 옛 세션이 옛 기준의 걸림을 그대로 들고 오지 않게.
    // M6: 비교는 찍히는 값(fmtValue로 반올림한 값)으로 한다. 1.97초가 "2초로 기준에 걸렸습니다"로 나오지 않게.
    const op = spec.op;
    const th = spec.kind === 'tempo' ? spec.thresholdMs : spec.threshold;
    if (op === null || th === null) hit = false;
    else {
      const shown = value === null ? null : Number(fmtValue(value, unit));
      hit = shown !== null && spec.tier !== 'info' && passes(shown, op, ms ? th / 1000 : th);
    }
  }
  return { ...base, kind: 'set', hit: hit ? 1 : 0, value, unit };
}
