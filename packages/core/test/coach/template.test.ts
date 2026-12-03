import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts, ConclusionKind, ExerciseSummary } from '../../src/coach/types';
import { loadEvalCases } from './evalCases';

function sum(overrides: Partial<ExerciseSummary>): ExerciseSummary {
  return {
    exercise: 'squat',
    label: '바벨 스쿼트',
    date: '12/03',
    weightKg: 60,
    repsPerSet: [10, 10, 10],
    shallow: { count: 0, total: 30 },
    avgDescentSec: 2.0,
    heel: { count: 0, total: 30 },
    lateCollapseDeg: 2,
    unjudged: { count: 0, total: 30 },
    bias: 'neutral',
    ...overrides,
  };
}
const prev = (o: Partial<ExerciseSummary>) => sum({ date: '11/26', ...o });

const CASES: Record<ConclusionKind, [ExerciseSummary, ExerciseSummary | null]> = {
  camera: [sum({ unjudged: { count: 27, total: 45 } }), prev({})],
  first: [sum({}), null],
  weightUpWorse: [sum({ weightKg: 60, shallow: { count: 7, total: 28 } }), prev({ weightKg: 55, shallow: { count: 1, total: 30 } })],
  weightUpOk: [sum({ weightKg: 60 }), prev({ weightKg: 55, shallow: { count: 1, total: 30 } })],
  weightDownBetter: [sum({ weightKg: 55, shallow: { count: 0, total: 30 } }), prev({ weightKg: 60, shallow: { count: 7, total: 30 } })],
  fatigue: [sum({ lateCollapseDeg: 11 }), prev({ lateCollapseDeg: 3 })],
  condition: [sum({ repsPerSet: [10, 8, 6], shallow: { count: 6, total: 24 } }), prev({ repsPerSet: [10, 10, 10] })],
  tempo: [sum({ avgDescentSec: 0.9 }), prev({ avgDescentSec: 1.9 })],
  heel: [sum({ heel: { count: 8, total: 30 } }), prev({ heel: { count: 1, total: 30 } })],
  allBetter: [sum({ repsPerSet: [12, 12, 12], shallow: { count: 0, total: 36 } }), prev({ shallow: { count: 6, total: 30 } })],
  biasInfo: [sum({ bias: 'hip' }), prev({ bias: 'neutral' })],
  keepGoing: [sum({}), prev({})],
};

function expectPasses(f: CoachFacts) {
  const t = renderTemplate(f);
  const r = checkAnswer(f, t);
  expect({ reasons: r.reasons, text: t }).toEqual({ reasons: [], text: t });
  expect(r.ok).toBe(true);
}

describe('renderTemplate', () => {
  for (const [kind, [today, last]] of Object.entries(CASES)) {
    test(`대표 사례 ${kind}`, () => {
      const f = buildCoachFacts(today, last);
      expect(f.kind).toBe(kind);
      expectPasses(f);
    });
  }
  for (const c of loadEvalCases()) {
    test(`평가 세트 ${c.id}`, () => expectPasses(c.facts));
  }
  test('지난번이 없으면 첫 기록으로 시작하고 오늘 요약이 붙는다', () => {
    const t = renderTemplate(buildCoachFacts(sum({}), null));
    expect(t.startsWith('첫 기록입니다.')).toBe(true);
    expect(t).toContain('오늘은 바벨 스쿼트');
  });
});
