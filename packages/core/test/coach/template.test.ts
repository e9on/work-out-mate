import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { coachName } from '../../src/coach/items';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts, ConclusionKind, ExerciseSummary, FailedSet, SummaryCheck } from '../../src/coach/types';
import { loadEvalCases } from './evalCases';
import { templateReasons } from './templateCheck';

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});
const fat = (value: number, hit: 0 | 1): SummaryCheck => ({ id: 'fatigue', label: '반복 속도 저하', tier: 'info', kind: 'set', hit, judged: 20, value, unit: '배' });
/** 2세트에서 목표보다 하나 모자라게 끝낸 실패 세트 */
const failedSet = (target: number): FailedSet => ({ setNo: 2, targetReps: target + 1, done: target, posture: 'kept', restShort: false });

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
  // T2: stillHit는 오늘 2회 이상·20% 이상 걸린 항목이 있어야 한다(15회 중 4회)
  ['stillHit', deadliftSum({ w: 110, a: 4, b: 4 }), deadliftSum({ date: '12/03', a: 4, b: 4 })],
  ['weightDownBetter', deadliftSum({ w: 90, b: 0 }), deadliftSum({ date: '12/03', b: 8 })],
  ['guideWorse', deadliftSum({ a: 8 }), deadliftSum({ date: '12/03' })],
  ['stillHit', deadliftSum({ a: 4, b: 4 }), deadliftSum({ date: '12/03', a: 4, b: 4 })],
  ['failure', { ...deadliftSum({ a: 0, b: 0, f: [1.6, 1] }), failedSets: [failedSet(5)], setsMetTarget: [true, false, true] }, deadliftSum({ date: '12/03', a: 0, b: 0 })],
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
    // T2(A5): 오늘 judge 항목이 문턱을 넘게 걸려 있으면 stillHit가 먼저라 judge는 0으로 둔다(버티기는 한 세트만 걸려도 문턱을 넘는다).
    case 'guideWorse': return [t({ g: 9, j: 0 }), l({ j: 0 })];
    // 오늘 judge·guide가 문턱(2회 이상·20% 이상)을 넘게 걸렸고 지난번과 같다.
    case 'stillHit': return [t({ j: 5, g: 5 }), l({ j: 5, g: 5 })];
    // 실패 결론은 오늘 걸린 항목(stillHit)보다 먼저다. 피로 결론은 2026-12-30부터 만들지 않는다.
    case 'failure': return [{ ...t({ j: 5, g: 5, f: [1.6, 1] }), failedSets: [failedSet(10)], setsMetTarget: [true, false] }, l({ j: 5, g: 5 })];
    case 'fatigue': throw new Error('피로 결론은 만들지 않는다');
    // 아래 둘은 stillHit 뒤라서 오늘 걸린 judge·guide 항목이 없어야 한다.
    case 'allBetter': return [t({ j: 0, g: 0 }), l({ j: 0, g: 8 })];
    case 'keepGoing': return [t({ j: 0, g: 0 }), l({ j: 0, g: 0 })];
  }
}

const KINDS: ConclusionKind[] = ['camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'stillHit', 'failure', 'allBetter', 'keepGoing'];

/**
 * oldTone: 동결된 옛 평가 세트(eval_cases.jsonl)는 결론이 옛 말투("~십시오")라 템플릿이 그 결론을 옮기면
 * 끝말 검사(2026-12-16부터 '니다'만 통과)에 걸린다. 앱의 결론은 buildCoachFacts가 새 말투로 만들므로 이 경우만 'danakka'를 허용한다.
 */
function expectPasses(f: CoachFacts, oldTone = false) {
  const t = renderTemplate(f);
  const all = templateReasons(f, t);
  const reasons = oldTone && f.결론.endsWith('십시오') ? all.filter((x) => x !== 'danakka') : all;
  expect({ reasons, text: t }).toEqual({ reasons: [], text: t });
}

describe('renderTemplate — kind 11개 × 운동 5개', () => {
  for (const e of EXS) {
    for (const kind of KINDS) {
      // 맨몸 운동은 무게 비교 kind가 없다
      if (!e.weighted && kind.startsWith('weight')) continue;
      // 버티기 운동에는 실패 세트가 없다
      if (e.hold && kind === 'failure') continue;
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
      const f = buildCoachFacts(summary(e, { j: 5, g: 0 }), summary(e, { date: '12/03', j: 5, g: 8 }));
      expect(f.kind, e.label).toBe('stillHit');
      // T2: 결론 앞 문장은 빈말("좋아진 점이 있습니다.")이 아니라 오늘 걸린 사실이다
      expect(f.결론.startsWith(coachName(e.exercise, { id: 'j', label: e.judge }))).toBe(true);
      expect(f.결론).toContain(e.hold ? '20세트 중 5세트' : '20회 중 5회');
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
  test('세트·판정 항목이 없어도 검사를 통과한다', () => {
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
    expect(t).toContain('오늘 플랭크 기록은 2세트 버틴 시간 합 42초입니다.');
  });
  // 2026-12-29부터 길이 채우기 문장(촬영 안내·기록 쌓기)은 어느 결론에도 붙이지 않는다
  describe('근거가 없는 사실에는 채움 문장을 붙이지 않는다(kind와 결론 글이 어긋나도)', () => {
    const base: CoachFacts = {
      운동: '바벨 스쿼트', 오늘: { 세트: '2세트 10·10회' }, 지난번: { 세트: '2세트 10·10회' }, '좋아진 점': [], '나빠진 점': [],
      결론: '지난번보다 판정하지 못했습니다.', 근거: [], kind: 'keepGoing', mustTerms: [], forbidden: [],
    };
    test('kind가 first인데 결론에 판정하지 못했다가 든 사실', () => {
      expect(renderTemplate({ ...base, kind: 'first', 지난번: null })).toMatchInlineSnapshot(`"첫 기록입니다. 오늘은 바벨 스쿼트 2세트 10·10회를 했습니다. 지난번보다 판정하지 못했습니다. 다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다."`);
    });
    test('kind가 camera인 사실', () => {
      expect(renderTemplate({ ...base, kind: 'camera', 결론: '촬영 위치를 옮겨 보시길 바랍니다.' })).toMatchInlineSnapshot(`"촬영 위치를 옮겨 보시길 바랍니다."`);
    });
    test('kind가 keepGoing인데 결론에 판정하지 못했다가 든 사실', () => {
      expect(renderTemplate({ ...base, kind: 'keepGoing' })).toMatchInlineSnapshot(`"지난번보다 판정하지 못했습니다."`);
    });
    test('둘 다 아닌 사실', () => {
      expect(renderTemplate({ ...base, kind: 'keepGoing', 결론: '지금 방식대로 이어 가시길 바랍니다.' })).toMatchInlineSnapshot(`"지금 방식대로 이어 가시길 바랍니다."`);
    });
  });
});
