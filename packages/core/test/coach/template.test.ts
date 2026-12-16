import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts, ConclusionKind, ExerciseSummary, SummaryCheck } from '../../src/coach/types';
import { loadEvalCases } from './evalCases';

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});
const fat = (value: number, hit: 0 | 1): SummaryCheck => ({ id: 'fatigue', label: '반복 속도 저하', tier: 'info', kind: 'set', hit, judged: 20, value, unit: '배' });

/**
 * 운동 5개. judge·guide 항목 이름은 각 운동 설정의 label을 쓴다.
 * 플랭크에는 실제로 judge·fatigue 항목이 없지만 문장 틀 검사용으로 judge 1개·fatigue를 넣는다(문장 계약만 본다).
 */
type Ex = { exercise: ExerciseSummary['exercise']; label: string; judge: string; guide: string; weighted: boolean; sides?: boolean; hold?: boolean };
const EXS: Ex[] = [
  { exercise: 'squat', label: '바벨 스쿼트', judge: '덜 앉음', guide: '빠른 내림', weighted: true },
  { exercise: 'pushup', label: '푸시업', judge: '덜 내려감', guide: '몸 일직선', weighted: false },
  { exercise: 'dumbbellCurl', label: '덤벨 컬', judge: '아래에서 덜 폄', guide: '위에서 덜 굽힘', weighted: true, sides: true },
  { exercise: 'plank', label: '플랭크', judge: '엉덩이 처짐·들림', guide: '팔꿈치 위치', weighted: false, hold: true },
  { exercise: 'pullup', label: '턱걸이', judge: '바닥에서 덜 폄', guide: '꼭대기 팔꿈치', weighted: false },
];

/** 실제 설정처럼 judge 항목이 없는 운동(바벨 데드리프트: guide 2개 + info 피로). 무게 결론은 guide로 정한다(R3). */
function deadliftSum(k: { a?: number; b?: number; f?: [number, 0 | 1]; w?: number; u?: number; date?: string } = {}): ExerciseSummary {
  const { a = 1, b = 1, f = [1.1, 0], w = 100, u = 0, date = '12/10' } = k;
  return {
    exercise: 'deadlift', label: '바벨 데드리프트', date, weightKg: w, repsPerSet: [5, 5, 5], heldSec: null,
    checks: [per('hipsFirst', '엉덩이 먼저 솟음', 'guide', a, 15), per('barDistance', '바가 몸에서 멂', 'guide', b, 15), fat(...f)],
    unjudged: { count: u, total: 15 },
  };
}
const DEADLIFT_CASES: [ConclusionKind, ExerciseSummary, ExerciseSummary | null][] = [
  ['camera', deadliftSum({ u: 9 }), deadliftSum({ date: '12/03' })],
  ['first', deadliftSum(), null],
  ['weightUpWorse', deadliftSum({ w: 110, b: 8 }), deadliftSum({ date: '12/03' })],
  ['weightUpOk', deadliftSum({ w: 110, a: 0, b: 0 }), deadliftSum({ date: '12/03', a: 0, b: 0 })],
  ['stillHit', deadliftSum({ w: 110 }), deadliftSum({ date: '12/03' })],
  ['weightDownBetter', deadliftSum({ w: 90, b: 0 }), deadliftSum({ date: '12/03', b: 8 })],
  ['guideWorse', deadliftSum({ a: 8 }), deadliftSum({ date: '12/03' })],
  ['stillHit', deadliftSum(), deadliftSum({ date: '12/03' })],
  ['fatigue', deadliftSum({ a: 0, b: 0, f: [1.6, 1] }), deadliftSum({ date: '12/03', a: 0, b: 0 })],
  ['allBetter', deadliftSum({ a: 0, b: 0 }), deadliftSum({ date: '12/03', a: 0, b: 8 })],
  ['keepGoing', deadliftSum({ a: 0, b: 0 }), deadliftSum({ date: '12/03', a: 0, b: 0 })],
];

type Knobs = { j?: number; g?: number; f?: [number, 0 | 1]; w?: number | null; u?: number; date?: string };
function summary(e: Ex, k: Knobs = {}): ExerciseSummary {
  const { j = 2, g = 2, f = [1.1, 0], w = e.weighted ? 20 : null, u = 0, date = '12/10' } = k;
  return {
    exercise: e.exercise,
    label: e.label,
    date,
    weightKg: w,
    repsPerSet: e.hold ? [1, 1] : [10, 10],
    sides: e.sides ? { left: [10, 9], right: [10, 10] } : undefined,
    heldSec: e.hold ? 42 : null,
    checks: [per('j', e.judge, 'judge', j, 20), per('g', e.guide, 'guide', g, 20), fat(...f)],
    unjudged: { count: u, total: 20 },
  };
}

function pair(e: Ex, kind: ConclusionKind): [ExerciseSummary, ExerciseSummary | null] {
  const t = (k: Knobs) => summary(e, k);
  const l = (k: Knobs) => summary(e, { date: '12/03', ...k });
  switch (kind) {
    case 'camera': return [t({ u: 12 }), l({})];
    case 'first': return [t({}), null];
    case 'weightUpWorse': return [t({ w: 25, j: 9 }), l({ w: 20 })];
    case 'weightUpOk': return [t({ w: 25, j: 0, g: 0 }), l({ w: 20, j: 0, g: 0 })];
    case 'weightDownBetter': return [t({ w: 15, j: 0 }), l({ w: 20, j: 8 })];
    case 'judgeWorse': return [t({ j: 9 }), l({})];
    case 'guideWorse': return [t({ g: 9 }), l({})];
    // 오늘 judge·guide가 걸렸고 지난번과 같다.
    case 'stillHit': return [t({}), l({})];
    // 아래 셋은 stillHit 뒤라서 오늘 걸린 judge·guide 항목이 없어야 한다.
    case 'fatigue': return [t({ j: 0, g: 0, f: [1.6, 1] }), l({ j: 0, g: 0 })];
    case 'allBetter': return [t({ j: 0, g: 0 }), l({ j: 0, g: 8 })];
    case 'keepGoing': return [t({ j: 0, g: 0 }), l({ j: 0, g: 0 })];
  }
}

const KINDS: ConclusionKind[] = ['camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'stillHit', 'fatigue', 'allBetter', 'keepGoing'];

/**
 * oldTone: 동결된 옛 평가 세트(eval_cases.jsonl)는 결론이 옛 말투("~십시오")라 템플릿이 그 결론을 옮기면
 * 끝말 검사(2026-12-16부터 '니다'만 통과)에 걸린다. 앱의 결론은 buildCoachFacts가 새 말투로 만들므로 이 경우만 'danakka'를 허용한다.
 */
function expectPasses(f: CoachFacts, oldTone = false) {
  const t = renderTemplate(f);
  const r = checkAnswer(f, t);
  const reasons = oldTone && f.결론.endsWith('십시오') ? r.reasons.filter((x) => x !== 'danakka') : r.reasons;
  expect({ reasons, text: t }).toEqual({ reasons: [], text: t });
  if (reasons.length === r.reasons.length) expect(r.ok).toBe(true);
  const n = [...t].length;
  expect(n).toBeGreaterThanOrEqual(120);
  expect(n).toBeLessThanOrEqual(600);
}

describe('renderTemplate — kind 11개 × 운동 5개', () => {
  for (const e of EXS) {
    for (const kind of KINDS) {
      // 맨몸 운동은 무게 비교 kind가 없다
      if (!e.weighted && kind.startsWith('weight')) continue;
      test(`${e.label} ${kind}`, () => {
        const [today, last] = pair(e, kind);
        const f = buildCoachFacts(today, last);
        expect(f.kind).toBe(kind);
        expectPasses(f);
      });
    }
  }
  test('stillHit: 좋아진 항목이 있어도 오늘 걸린 항목이 남으면 그 항목을 고치라고 하고 검사를 통과한다', () => {
    for (const e of EXS) {
      const f = buildCoachFacts(summary(e, { g: 0 }), summary(e, { date: '12/03', g: 8 }));
      expect(f.kind, e.label).toBe('stillHit');
      expect(f.결론.startsWith('좋아진 점이 있습니다. 다음 운동은 ')).toBe(true);
      expect(f.결론).toContain(e.judge);
      expectPasses(f);
    }
  });
  test('맨몸 운동도 무게 kind 문장 틀이 통과한다(무게를 넣은 경우)', () => {
    for (const e of EXS.filter((x) => !x.weighted)) {
      for (const kind of KINDS.filter((k) => k.startsWith('weight'))) {
        const [today, last] = pair({ ...e, weighted: true }, kind);
        const f = buildCoachFacts(today, last);
        expect(f.kind, `${e.label} ${kind}`).toBe(kind);
        expectPasses(f);
      }
    }
  });
});

describe('renderTemplate — judge 없는 운동(바벨 데드리프트, 실제 설정 label)', () => {
  for (const [kind, today, last] of DEADLIFT_CASES) {
    test(kind, () => {
      const f = buildCoachFacts(today, last);
      expect(f.kind).toBe(kind);
      expectPasses(f);
    });
  }
});

describe('renderTemplate — 기타', () => {
  for (const c of loadEvalCases()) {
    test(`평가 세트 ${c.id}`, () => expectPasses(c.facts, true));
  }
  test('세트·판정 항목이 없어도 120자 이상', () => {
    for (const e of EXS) {
      const none: ExerciseSummary = { ...summary(e), repsPerSet: [], sides: undefined, heldSec: null, checks: [], unjudged: null, weightKg: null };
      for (const last of [null, { ...none, date: '12/03' }]) {
        const f = buildCoachFacts(none, last);
        expectPasses(f);
      }
    }
  });
  test('지난번이 없으면 첫 기록으로 시작하고 오늘 요약이 붙는다', () => {
    const t = renderTemplate(buildCoachFacts(summary(EXS[0]!), null));
    expect(t.startsWith('첫 기록입니다.')).toBe(true);
    expect(t).toContain('오늘은 바벨 스쿼트 2세트 10·10회를 했습니다.');
  });
  test('버티기 첫 기록은 버틴 시간으로 말한다', () => {
    const t = renderTemplate(buildCoachFacts(summary(EXS[3]!), null));
    expect(t).toContain('오늘 플랭크 기록은 버틴 시간 42초입니다.');
  });
});
