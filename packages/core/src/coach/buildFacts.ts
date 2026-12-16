import type { CheckResult } from '../form/engine';
import type { CheckSpec, Op } from '../form/spec';
import { resolveVariant } from '../exercises/variant';
import { evidenceFor } from './evidence';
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

type Change = 'better' | 'worse' | 'same';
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

/** 받침이 있는가(한글 음절이 아니면 false). */
function hasFinal(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}
/** 받침이 없거나 ㄹ이면 '로', 아니면 '으로'. 숫자로 끝나면 읽는 소리(영·삼·육은 '으로')를 따른다. 그 밖은 '로'. */
export function ro(word: string): string {
  const ch = word[word.length - 1] ?? '';
  if (/[036]/.test(ch)) return '으로';
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '로';
  const jong = code % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}
const iga = (word: string) => (hasFinal(word) ? '이' : '가');
const eul = (word: string) => (hasFinal(word) ? '을' : '를');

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

/** 날짜, 무게, 세트, 판정 항목, 판정 못 한 반복. */
function record(s: ExerciseSummary): Record<string, string> {
  const r: Record<string, string> = { 날짜: s.date };
  if (s.weightKg !== null) r['무게'] = `${fmtKg(s.weightKg)}kg`;
  const hold = s.heldSec !== null;
  // 앱 summarize가 한쪽 버티기(사이드 플랭크)는 두 쪽 시간을 더해 heldSec에 넣는다.
  if (s.heldSec !== null) r['세트'] = s.sides ? `양쪽 버틴 시간 합 ${fmt1(s.heldSec)}초` : `버틴 시간 ${fmt1(s.heldSec)}초`;
  else if (s.sides && (s.sides.left.length > 0 || s.sides.right.length > 0)) {
    const n = Math.max(s.sides.left.length, s.sides.right.length);
    r['세트'] = `${n}세트 왼 ${s.sides.left.join('·')}회, 오 ${s.sides.right.join('·')}회`;
  } else if (s.repsPerSet.length > 0) r['세트'] = `${s.repsPerSet.length}세트 ${s.repsPerSet.join('·')}회`;
  for (const c of s.checks) {
    // 버티기 운동은 세트 문구에 버틴 시간이 있으므로 같은 뜻의 info 항목은 뺀다.
    if (s.heldSec !== null && HOLD_TIME_IDS.has(c.id)) continue;
    if (c.tier === 'info') {
      // Ruling 10: info는 단위가 '초'·'배'인 것만 넣는다. 각도·단위 없는 info(스쿼트 유형·무릎 대고 함 등)는 LLM이 오해할 수 있어 뺀다.
      if (c.value !== null && INFO_UNITS_IN_RECORD.has(c.unit)) r[c.label] = `${fmtValue(c.value, c.unit)}${c.unit}`;
    } else if (c.judged > 0) {
      if (c.kind === 'perRep') r[c.label] = fmtRatio({ count: c.hit, total: c.judged }, hold);
      else if (c.value !== null) r[c.label] = `${fmtValue(c.value, c.unit)}${c.unit}`;
    }
  }
  if (s.unjudged && s.unjudged.count > 0) r[hold ? '판정 못 한 세트' : '판정 못 한 반복'] = fmtRatio(s.unjudged, hold);
  return r;
}

/** 걸림 비율이 10%p 이상 늘면 worse, 줄면 better. 둘 다 판정한 반복이 있을 때만. */
function rateChange(t: SummaryCheck, l: SummaryCheck): Change {
  if (t.judged <= 0 || l.judged <= 0) return 'same';
  const d = t.hit / t.judged - l.hit / l.judged;
  if (d >= RATE_STEP - EPS) return 'worse';
  if (d <= -RATE_STEP + EPS) return 'better';
  return 'same';
}

/** 세트 항목: 걸림 여부가 바뀐 경우만(걸림 → 안 걸림 = better). */
function setChange(t: SummaryCheck, l: SummaryCheck): Change {
  if (t.judged <= 0 || l.judged <= 0) return 'same';
  const th = t.hit > 0;
  const lh = l.hit > 0;
  if (th === lh) return 'same';
  return th ? 'worse' : 'better';
}

function perRepSentence(label: string, t: SummaryCheck, l: SummaryCheck, ch: Change, hold: boolean): string {
  const verb = ch === 'worse' ? '늘었습니다' : '줄었습니다';
  const countAgrees = ch === 'worse' ? t.hit > l.hit : t.hit < l.hit;
  // 버티기 운동은 세트 단위로 말한다("엉덩이 처짐이 나온 세트가 1세트에서 0세트로 줄었습니다").
  if (hold) {
    if (countAgrees) return `${label}${iga(label)} 나온 세트가 ${l.hit}세트에서 ${t.hit}세트로 ${verb}`;
    return `${label}${iga(label)} 나온 세트 비율이 ${fmtRatio({ count: l.hit, total: l.judged }, true)}에서 ${fmtRatio({ count: t.hit, total: t.judged }, true)}로 ${verb}`;
  }
  if (countAgrees) return `${label} 반복이 ${l.hit}회에서 ${t.hit}회로 ${verb}`;
  // 반복 수가 달라 횟수와 비율 방향이 어긋나면 양쪽을 모두 쓴다.
  return `${label} 반복 비율이 ${fmtRatio({ count: l.hit, total: l.judged })}에서 ${fmtRatio({ count: t.hit, total: t.judged })}로 ${verb}`;
}

function setSentence(label: string, t: SummaryCheck, l: SummaryCheck, ch: Change): string {
  const tail = ch === 'worse' ? '기준에 걸렸습니다' : '기준 안으로 들어왔습니다';
  if (t.value === null || l.value === null) {
    return ch === 'worse' ? `${label}${iga(label)} 이번에는 기준에 걸렸습니다` : `${label}${iga(label)} 이번에는 기준에 걸리지 않았습니다`;
  }
  const lv = `${fmtValue(l.value, l.unit)}${l.unit}`;
  const tv = `${fmtValue(t.value, t.unit)}${t.unit}`;
  return `${label}${iga(label)} ${lv}에서 ${tv}${ro(tv)} 바뀌어 ${tail}`;
}

type Item = { check: SummaryCheck; change: Change; sentence: string };

type Compare = {
  weight: 'up' | 'down' | 'same' | 'unknown';
  items: Item[]; // judge·guide 공통 항목(좋아짐·나빠짐·같음)
};

/** 두 요약의 방식이 같은가(없는 칸은 그 운동의 기본 방식으로 해석) */
function sameVariant(t: ExerciseSummary, l: ExerciseSummary): boolean {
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
  const lastById = new Map(l.checks.map((c) => [c.id, c]));
  const items: Item[] = [];
  for (const tc of t.checks) {
    if (tc.tier === 'info') continue;
    const lc = lastById.get(tc.id);
    if (!lc || lc.kind !== tc.kind || tc.judged <= 0 || lc.judged <= 0) continue;
    const change = tc.kind === 'perRep' ? rateChange(tc, lc) : setChange(tc, lc);
    const sentence = change === 'same' ? '' : tc.kind === 'perRep' ? perRepSentence(tc.label, tc, lc, change, t.heldSec !== null) : setSentence(tc.label, tc, lc, change);
    items.push({ check: tc, change, sentence });
  }
  // Ruling 9: 버티기 운동은 버틴 시간을 guide 단계 항목처럼 비교한다(10% 이상 늘면 좋아짐, 줄면 나빠짐).
  if (t.heldSec !== null && l.heldSec !== null && l.heldSec > 0) {
    const r = t.heldSec / l.heldSec - 1;
    const change: Change = r >= HOLD_STEP - EPS ? 'better' : r <= -HOLD_STEP + EPS ? 'worse' : 'same';
    const check: SummaryCheck = { id: HOLD_ID, label: '버틴 시간', tier: 'guide', kind: 'set', hit: 0, judged: 1, value: t.heldSec, unit: '초' };
    const sentence = change === 'same' ? '' : `버틴 시간이 ${fmt1(l.heldSec)}초에서 ${fmt1(t.heldSec)}초로 ${change === 'better' ? '늘었습니다' : '줄었습니다'}`;
    items.push({ check, change, sentence });
  }
  return { weight, items };
}

/**
 * set 항목의 행동 구절(id별). "X 기준을 지키"는 "빠른 내림 기준을 지키"처럼 거꾸로 읽힐 수 있어 할 일을 바로 말한다.
 * 기준 숫자는 입력에 없으므로 쓰지 않는다. terms = 답에 이 말이 있으면 결론을 전한 것으로 보는 핵심어(mustTerms에 더한다).
 * 지금 설정에서 set으로 쓰이는 judge·guide 항목은 스쿼트 descent(빠른 내림, setMean)뿐이다. 없는 id는 "X 기준을 지키"를 그대로 쓴다.
 * phrase는 받침 없이 ㅏ·ㅓ·ㅕ·ㅐ·ㅔ로 끝나는 동사 줄기여야 한다("내려가"처럼 줄기와 '-아/어' 꼴이 같은 말).
 * 결론이 "${phrase}는 데 집중하시길"과 "먼저 ${phrase} 보시길"(무게 올림 뒤 나빠짐)에 함께 쓰기 때문이다.
 * "지키"처럼 끝나는 말을 넣으면 "지키 보시길"이 된다. 시험(buildFactsGeneric SET_ACTIONS)이 막는다.
 */
export const SET_ACTIONS: Record<string, { phrase: string; terms: string[] }> = {
  descent: { phrase: '더 천천히 내려가', terms: ['천천히'] },
};
const setAction = (c: SummaryCheck) => (c.kind === 'set' ? SET_ACTIONS[c.id] : undefined);
/** 결론에 쓸 항목 말. perRep은 "X 반복을 줄이", set은 행동 구절(없으면 "X 기준을 지키"). */
const fixPhrase = (c: SummaryCheck, hold = false) =>
  c.kind === 'perRep' ? (hold ? `${c.label}${eul(c.label)} 줄이` : `${c.label} 반복을 줄이`) : setAction(c)?.phrase ?? `${c.label} 기준을 지키`;
/** 항목 결론의 핵심어: label 핵심어 + 행동 구절 핵심어(결론에 label이 없어도 할 일을 말하면 통과). */
const fixTerms = (c: SummaryCheck) => [...new Set([...keyTerms(c.label), ...(setAction(c)?.terms ?? [])])];
/** perRep 항목이 늘었다는 말("X 반복이 늘었습니다" / 버티기는 "X이 나온 세트가 늘었습니다"). */
const grewPhrase = (c: SummaryCheck, hold: boolean) => (hold ? `${c.label}${iga(c.label)} 나온 세트가 늘었습니다` : `${c.label} 반복이 늘었습니다`);

export function buildCoachFacts(today: ExerciseSummary, lastIn: ExerciseSummary | null): CoachFacts {
  // 방식이 다르면(친업과 오버그립 턱걸이) 지난번이 없는 것처럼 다룬다. 방식 칸 없는 옛 요약은 기본 방식이다
  const last = lastIn && sameVariant(today, lastIn) ? lastIn : null;
  const base = {
    운동: today.label,
    오늘: record(today),
    지난번: last ? record(last) : null,
  };
  // checkIds = 결론에 관련된 항목 id(근거 문장을 고른다).
  const finish = (
    kind: ConclusionKind,
    checkIds: string[],
    결론: string,
    better: string[],
    worse: string[],
    mustTerms: string[] = [],
    forbidden: string[] = [],
  ): CoachFacts => ({
    ...base,
    '좋아진 점': better,
    '나빠진 점': worse,
    결론,
    근거: evidenceFor(kind, today.exercise, checkIds, today.equipment, today.variant),
    kind,
    mustTerms,
    forbidden,
  });

  // 1 camera
  const u = today.unjudged;
  if (u && u.total > 0 && u.count / u.total > UNJUDGED_MAX) {
    return finish(
      'camera',
      [],
      `이번에는 ${u.count}${today.heldSec !== null ? '세트' : '회'}를 판정하지 못했습니다. 다음 운동은 몸 전체가 화면에 들어오도록 폰을 몸 바로 옆 허리 높이에 두시길 바랍니다`,
      [], [], ['화면'], ['좋아졌', '나빠졌'],
    );
  }

  // 2 first
  if (!last) {
    const hit = today.checks.find((c) => c.tier === 'judge' && c.kind === 'perRep' && c.judged > 0 && c.hit > 0);
    const 결론 = hit
      ? `첫 기록입니다. 다음 운동은 ${fixPhrase(hit, today.heldSec !== null)}는 데 집중하시길 바랍니다`
      : '첫 기록입니다. 다음 운동에서도 같은 자세로 기록을 이어 가시길 바랍니다';
    return finish('first', hit ? [hit.id] : [], 결론, [], [], ['첫'], ['좋아졌', '나빠졌']);
  }

  const c = compare(today, last);
  const better = c.items.filter((i) => i.change === 'better').map((i) => i.sentence);
  const worse = c.items.filter((i) => i.change === 'worse').map((i) => i.sentence);
  const judgeWorse = c.items.filter((i) => i.check.tier === 'judge' && i.change === 'worse');
  const guideWorse = c.items.filter((i) => i.check.tier === 'guide' && i.change === 'worse');
  // 무게 결론의 비교 대상: 공통 judge 항목. 공통 judge 항목이 없는 운동은 guide 항목을 대신 쓴다(R3).
  const judgeItems = c.items.filter((i) => i.check.tier === 'judge');
  const target = judgeItems.length > 0 ? judgeItems : c.items.filter((i) => i.check.tier === 'guide');
  const targetWorse = target.filter((i) => i.change === 'worse');
  const targetBetter = target.filter((i) => i.change === 'better');

  // stillHit 후보: 오늘 기준에 걸린 judge·guide 항목. 버틴 시간(compare에서만 만든다)과 info(피로 등)는 넣지 않는다.
  // judge를 guide보다 먼저, 같은 단계는 today.checks 순서.
  const todayHit = (x: SummaryCheck) => (x.kind === 'perRep' ? x.judged > 0 && x.hit > 0 : x.hit > 0);
  const still = today.checks.find((x) => x.tier === 'judge' && todayHit(x)) ?? today.checks.find((x) => x.tier === 'guide' && todayHit(x));
  const stillHit = (lead: string, goodPoints: string[], forbidden: string[] = []) =>
    finish('stillHit', [still!.id], `${lead} 다음 운동은 ${fixPhrase(still!, today.heldSec !== null)}는 데 집중하시길 바랍니다`, goodPoints, worse, fixTerms(still!), forbidden);

  // 3 무게 비교(올림이면 오늘·지난번 무게 모두 있음)
  if (c.weight === 'up') {
    const lk = `${fmtKg(last.weightKg!)}kg`;
    const tk = `${fmtKg(today.weightKg!)}kg`;
    const first = targetWorse[0];
    if (first) {
      const cc = first.check;
      const hold = cc.id === HOLD_ID;
      const what = hold ? '버틴 시간이 줄었습니다'
        : cc.kind === 'perRep' ? grewPhrase(cc, today.heldSec !== null) : `${cc.label}${iga(cc.label)} 기준에 걸렸습니다`;
      const goal = hold ? `먼저 지난번처럼 ${fmt1(last.heldSec!)}초를 버텨 보시길 바랍니다`
        : cc.kind === 'perRep' ? `${cc.label}${today.heldSec !== null ? eul(cc.label) : ' 반복을'} 먼저 줄이시길 바랍니다`
        : setAction(cc) ? `먼저 ${setAction(cc)!.phrase} 보시길 바랍니다` : `${cc.label} 기준을 먼저 지키시길 바랍니다`;
      return finish(
        'weightUpWorse',
        [cc.id],
        `아직 무게를 올릴 때가 아닙니다. 다음 운동은 ${lk}으로 ${goal}`,
        better,
        [...worse, `무게를 ${lk}에서 ${tk}으로 올린 뒤 ${what}`],
        [lk],
        [`${tk}을 유지`, '무게를 더 올리'],
      );
    }
    // 비교할 자세 항목이 있고 나빠진 항목이 없을 때만 "적응했다"고 말한다(R4). guide만 나빠졌으면 guideWorse로 간다.
    // 버틴 시간(Ruling 9)은 자세 항목이 아니므로 "적응했다"의 근거로 세지 않는다.
    if (c.items.some((i) => i.check.id !== HOLD_ID) && worse.length === 0) {
      const raised = [`무게를 ${lk}에서 ${tk}으로 올렸습니다`, ...better];
      // 나빠진 항목은 없어도 오늘 기준에 걸린 항목이 있으면 "잘 적응한다"가 아니라 그 항목을 고치라고 한다.
      if (still) return stillHit('무게를 올린 뒤에도 나빠진 항목은 없습니다.', raised, ['무게를 더 올리']);
      return finish(
        'weightUpOk',
        target.map((i) => i.check.id),
        `새 무게에 잘 적응하고 있습니다. 다음 운동도 ${tk}으로 같은 자세를 지키시길 바랍니다`,
        raised,
        worse,
        [tk],
      );
    }
  }
  // 무게 내림: 비교 대상 항목이 좋아졌고 그중 나빠진 것이 없을 때만
  if (c.weight === 'down' && targetBetter.length > 0 && targetWorse.length === 0) {
    const hold = today.heldSec !== null;
    const w = c.items.find((i) => i.change === 'worse');
    // 나빠진 항목이 있으면 "자세를 지키고 있습니다"라고만 말하지 않고 좋아진 항목과 고칠 항목을 짚는다.
    const 결론 = w
      ? (() => {
          const b = targetBetter[0]!.check;
          const improved = b.kind === 'perRep'
            ? (hold ? `${b.label}${iga(b.label)} 나온 세트가 줄었습니다` : `${b.label} 반복이 줄었습니다`)
            : `${b.label} 기준을 지켰습니다`;
          const fix = w.check.id === HOLD_ID ? '버틴 시간을 지난번만큼 지키' : fixPhrase(w.check, hold);
          return `이 무게에서 ${improved}. ${fix}고, 같은 자세를 두 번 더 지키면 무게를 다시 올려 보시길 바랍니다`;
        })()
      : '이 무게에서 자세를 지키고 있습니다. 같은 자세를 두 번 더 지키면 무게를 다시 올려 보시길 바랍니다';
    return finish('weightDownBetter', targetBetter.map((i) => i.check.id), 결론, better, worse);
  }

  // 4 judgeWorse
  if (judgeWorse[0]) {
    const cc = judgeWorse[0].check;
    return finish('judgeWorse', judgeWorse.map((i) => i.check.id), `다음 운동은 ${fixPhrase(cc, today.heldSec !== null)}는 데 집중하시길 바랍니다`, better, worse, fixTerms(cc));
  }

  // 5 guideWorse
  if (guideWorse[0]) {
    const cc = guideWorse[0].check;
    // 버틴 시간이 줄었으면 할 일을 분명히: 지난번 버틴 시간(기록과 같은 숫자 형식)을 목표로 한다.
    if (cc.id === HOLD_ID) {
      return finish('guideWorse', guideWorse.map((i) => i.check.id), `다음 운동은 지난번처럼 ${fmt1(last.heldSec!)}초를 버텨 보시길 바랍니다`, better, worse, HOLD_TERMS);
    }
    return finish('guideWorse', guideWorse.map((i) => i.check.id), `다음 운동은 ${cc.label}에 주의하며 지금 자세를 지키시길 바랍니다`, better, worse, keyTerms(cc.label));
  }

  // 6 stillHit: 지난번과 비교해 나빠지지 않았어도 오늘 기준에 걸린 judge·guide 항목이 있으면 그 항목을 고치라고 한다.
  if (still) {
    // 여기까지 왔으면 나빠진 judge·guide 항목(버틴 시간 포함)은 없다.
    return stillHit(better.length > 0 && worse.length === 0 ? '좋아진 점이 있습니다.' : '지난번과 비슷하게 운동했습니다.', better);
  }

  // 7 fatigue(info 항목이라 좋아짐·나빠짐에는 넣지 않는다)
  const fat = today.checks.find((x) => x.id === 'fatigue' && x.judged > 0 && x.hit > 0);
  if (fat) {
    return finish(
      'fatigue',
      [fat.id],
      '세트 후반에 반복 속도가 떨어져 피로가 쌓인 것으로 보입니다. 마지막 세트는 자세가 무너지기 전에 멈추고, 충분히 쉰 뒤 운동하시길 바랍니다',
      better, worse, ['피로'],
    );
  }

  // 8 allBetter(여기까지 왔으면 judge·guide 나빠짐도, 오늘 걸린 judge·guide 항목도 없다). 무게를 내렸으면 "무게를 더하라"가 맞지 않아 keepGoing으로 간다(R4).
  if (better.length > 0 && worse.length === 0 && c.weight !== 'down') {
    // 맨몸(오늘 무게 없음)은 무게를 더할 수 없으므로 횟수를 말한다.
    const next = today.heldSec !== null
      ? '다음 운동은 같은 자세로 조금 더 오래 버텨 보시길 바랍니다'
      : today.weightKg === null
        ? '다음 운동은 횟수를 늘리거나 실패 가까이까지 반복해 보시길 바랍니다'
        : '다음 운동은 무게를 더하거나 실패 가까이까지 반복해 보시길 바랍니다';
    return finish('allBetter', c.items.filter((i) => i.change === 'better').map((i) => i.check.id), `나빠진 항목 없이 좋아졌습니다. ${next}`, better, worse, ['좋아']);
  }

  // 9 keepGoing
  return finish('keepGoing', [], '지난번과 비슷하게 운동했습니다. 다음 운동도 같은 자세와 속도를 지키시길 바랍니다', better, worse);
}

// ---- 판정 결과 → 요약 항목 ----

function passes(value: number, op: Op, threshold: number): boolean {
  switch (op) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
  }
}

/**
 * custom 항목의 값 단위. label 끝 괄호('(도)'·'(초)')가 있으면 그것을 쓰고, 없으면 이 표를 쓴다.
 * 'ms'는 밀리초라 초로 바꾼다(스쿼트 빠른 내림 = 평균 내려가는 시간 ms).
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
  return { ...base, kind: 'set', hit: hit ? 1 : 0, value, unit };
}
