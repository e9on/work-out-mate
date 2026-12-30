import { describe, expect, it } from 'vitest';
import { buildCoachFacts, type CheckResult, type RepItem, type SetLog, type WorkoutSession } from '@wom/core';
import { summarizeExercise } from '../src/coach/summarize';
import type { SetAnalysis } from '../src/form/types';
import { makeSession, makeSetLog } from './fixtures';

const MIN = 60_000;

/** 목표 10회 반복 세트. failure면 count회에서 "실패 지점 도달"을 고른 세트 */
const set = (setIndex: number, count: number, o: Partial<SetLog> = {}): SetLog =>
  makeSetLog({
    target: { kind: 'reps', reps: 10 }, count, exerciseIndex: 0, setIndex, restTakenMs: setIndex === 0 ? null : 2 * MIN,
    endReason: count < 10 ? 'button' : 'target', ...(count < 10 ? { shortEnd: 'failure' as const } : {}), ...o,
  });

const session = (sets: SetLog[]): WorkoutSession => makeSession({ id: 's', startedAt: new Date(2026, 11, 30, 10).getTime(), sets });

const cr = (id: string, hitIndexes: number[], o: Partial<CheckResult> = {}): CheckResult => ({
  id, tier: 'judge', value: null, hit: hitIndexes.length > 0, hitIndexes, judged: 10, total: 10, skipped: null, ...o,
});

const ALL_REPS = Array.from({ length: 10 }, (_, i) => i + 1);
/** 반복별 값(items). 판정한 반복만 항목마다 값이 있다. judged가 배열이면 모든 항목에, 객체면 항목별로(없는 항목은 1~10회 모두 판정) */
const items = (ids: string[], judged: number[] | Record<string, number[]> = ALL_REPS): RepItem[] => {
  const repsOf = (id: string) => (Array.isArray(judged) ? judged : judged[id] ?? ALL_REPS);
  return ALL_REPS.map((index) => ({
    index, bottomT: 0,
    values: Object.fromEntries(ids.map((id) => [id, repsOf(id).includes(index) ? 1 : null])),
    skipped: Object.fromEntries(ids.map((id) => [id, null])),
  }));
};

const analysis = (setIndex: number, exercise: string, checks: CheckResult[], judgedReps?: number[] | Record<string, number[]>): SetAnalysis => ({
  key: `s/0/${setIndex}`, sessionId: 's', status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [], frames: [],
  model: 'mediapipe-heavy-halpe26', analyzedAt: 0, judgement: { exercise, view: 'side', checks }, items: items(checks.map((c) => c.id), judgedReps),
});

/** 푸시업 한 세트(목표 10회 중 done회)의 실패 세트. depth(judge)·bodyLine(guide)의 걸린 반복 번호를 준다 */
function pushupFailed(done: number, depth: number[], bodyLine: number[] = [], withAnalysis = true) {
  const s = session([set(0, done, { exercise: 'pushup' })]);
  const a = withAnalysis ? [analysis(0, 'pushup', [cr('depth', depth), cr('bodyLine', bodyLine, { tier: 'guide' })])] : [];
  return summarizeExercise(s, 0, a).failedSets?.[0];
}

describe('실패 세트 자세(posture)', () => {
  it('마지막 3회 중 연속 2회 걸리고 앞에서는 안 걸리면 late', () => {
    expect(pushupFailed(9, [8, 9])).toMatchObject({
      setNo: 1, targetReps: 10, done: 9, posture: 'late', restShort: false,
      postureCheck: { id: 'depth', label: '덜 내려감', collapse: 'lengthened', hitInWindow: 2, window: 3 },
    });
  });
  it('창 안에서 한 번만 걸리면 kept', () => {
    expect(pushupFailed(9, [9])).toMatchObject({ posture: 'kept' });
    expect(pushupFailed(9, [9])?.postureCheck).toBeUndefined();
  });
  it('창 안에서 두 번이어도 연속이 아니면 kept(관절 각도 튐 오판을 줄인다)', () => {
    expect(pushupFailed(9, [7, 9])).toMatchObject({ posture: 'kept' });
  });
  it('앞 반복에서 걸린 적이 있으면 late가 아니다', () => {
    expect(pushupFailed(9, [2, 8, 9])).toMatchObject({ posture: 'kept' });
  });
  it('앞 반복의 절반 이상에서 걸리면 early', () => {
    expect(pushupFailed(9, [1, 2, 3, 9])).toMatchObject({ posture: 'early', postureCheck: { id: 'depth', hitInWindow: 1, window: 3 } });
    expect(pushupFailed(9, [1, 2, 9])).toMatchObject({ posture: 'kept' });
  });
  it('3회 이하로 끝나면 창이 곧 전부: 2회 이상 걸리면 early, 1회면 kept', () => {
    expect(pushupFailed(3, [1, 3])).toMatchObject({ posture: 'early', postureCheck: { hitInWindow: 2, window: 3 } });
    expect(pushupFailed(2, [1, 2])).toMatchObject({ posture: 'early', postureCheck: { hitInWindow: 2, window: 2 } });
    expect(pushupFailed(3, [3])).toMatchObject({ posture: 'kept' });
  });
  it('분석이 없으면 none', () => {
    expect(pushupFailed(9, [], [], false)).toMatchObject({ posture: 'none' });
  });
  it('분석은 있지만 반복을 하나도 판정하지 못했으면 kept가 아니라 none', () => {
    const s = session([set(0, 9, { exercise: 'pushup' })]);
    const a = [analysis(0, 'pushup', [cr('depth', [], { judged: 0 }), cr('bodyLine', [], { tier: 'guide', judged: 0 })], [])];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'none' });
  });
  it('창 안 반복 중 판정한 것이 절반 미만이면 none', () => {
    const s = session([set(0, 9, { exercise: 'pushup' })]);
    const a = [analysis(0, 'pushup', [cr('depth', [9]), cr('bodyLine', [], { tier: 'guide' })], [1, 2, 3, 4, 5, 6, 9])];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'none' });
    // 창 3회 중 2회 판정이면 본다
    const b = [analysis(0, 'pushup', [cr('depth', [8, 9]), cr('bodyLine', [], { tier: 'guide' })], [1, 2, 3, 4, 5, 6, 8, 9])];
    expect(summarizeExercise(s, 0, b).failedSets?.[0]).toMatchObject({ posture: 'late' });
  });
  it('창에서 판정 못 한 항목도 앞 반복 절반 이상 걸렸으면 early', () => {
    const s = session([set(0, 9, { exercise: 'pushup' })]);
    const a = [analysis(0, 'pushup', [cr('depth', [1, 2, 3, 4]), cr('bodyLine', [], { tier: 'guide' })], { depth: [1, 2, 3, 4, 5, 6] })];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'early', postureCheck: { id: 'depth' } });
  });
  it('세트에서 판정된 항목이 창에서만 판정 부족이면 다른 항목이 깨끗해도 kept가 아니라 none', () => {
    const s = session([set(0, 9, { exercise: 'pushup' })]);
    const a = [analysis(0, 'pushup', [cr('depth', []), cr('bodyLine', [], { tier: 'guide' })], { depth: [1, 2, 3, 4, 5, 6, 9] })];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'none' });
  });
  it('그 각도에서 세트 내내 판정 못 하는 항목(judged 0)은 빼고 본다: 다른 항목이 깨끗하면 kept', () => {
    const s = session([set(0, 9, { exercise: 'pushup' })]);
    const a = [analysis(0, 'pushup', [cr('depth', [], { judged: 0 }), cr('bodyLine', [], { tier: 'guide' })], { depth: [] })];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'kept' });
  });
  it('마지막에 무너진 항목이 여럿이면 짧아지는 쪽(②-나)보다 늘어나는 쪽·정렬이 먼저', () => {
    const s = session([set(0, 9, { exercise: 'romanianDeadlift', equipment: 'barbell', weightKg: 60 })]);
    const a = [analysis(0, 'romanianDeadlift', [cr('depth', [8, 9], { tier: 'guide' }), cr('lockout', [7, 8, 9], { tier: 'guide' })])];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'late', postureCheck: { id: 'depth', collapse: 'lengthened', hitInWindow: 2 } });
  });
  it('여러 항목이 해당하면 판정(judge) 항목이 안내(guide)보다 먼저, 같으면 창 안 걸린 수가 많은 쪽', () => {
    expect(pushupFailed(9, [8, 9], [7, 8, 9])).toMatchObject({ posture: 'late', postureCheck: { id: 'depth' } });
    const s = session([set(0, 9, { exercise: 'pushup' })]);
    const a = [analysis(0, 'pushup', [cr('lockout', [8, 9], { tier: 'guide' }), cr('bodyLine', [7, 8, 9], { tier: 'guide' })])];
    expect(summarizeExercise(s, 0, a).failedSets?.[0]).toMatchObject({ posture: 'late', postureCheck: { id: 'bodyLine', collapse: 'alignment', hitInWindow: 3 } });
  });
  it('앞부터 무너진 항목(early)이 마지막에 무너진 항목(late)보다 먼저', () => {
    expect(pushupFailed(9, [8, 9], [1, 2, 3, 4])).toMatchObject({ posture: 'early', postureCheck: { id: 'bodyLine' } });
  });
});

describe('실패 세트 고르기와 블록 세트 정보', () => {
  it('"실패 지점 도달"만 넣고, 그냥 그만둔 세트·고르지 않은 세트·목표를 채운 세트는 넣지 않는다', () => {
    const s = session([set(0, 10), set(1, 8, { shortEnd: 'stopped' }), set(2, 7, { shortEnd: undefined }), set(3, 9)]);
    const r = summarizeExercise(s, 0, []);
    expect(r.failedSets?.map((f) => f.setNo)).toEqual([4]);
    expect(r.setsMetTarget).toEqual([true, false, false, false]);
  });
  it('실패 세트가 없으면 필드가 없다(옛 기록 그대로)', () => {
    const r = summarizeExercise(session([set(0, 10), set(1, 8, { shortEnd: 'stopped' })]), 0, []);
    expect(r).not.toHaveProperty('failedSets');
    expect(r).not.toHaveProperty('setsMetTarget');
  });
  it('네거티브·노르딕 컬·번갈아 방식은 넣지 않는다', () => {
    for (const o of [{ exercise: 'negative' }, { exercise: 'nordicCurl' }, { exercise: 'dumbbellCurl', equipment: 'dumbbell', variant: 'alternating', weightKg: 10 }] as Partial<SetLog>[]) {
      expect(summarizeExercise(session([set(0, 8, o)]), 0, []), String(o.exercise)).not.toHaveProperty('failedSets');
    }
  });
  it('버티기(초 목표)는 넣지 않는다', () => {
    const s = session([makeSetLog({ exercise: 'plank', target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 20_000, shortEnd: 'failure', exerciseIndex: 0, setIndex: 0 })]);
    expect(summarizeExercise(s, 0, [])).not.toHaveProperty('failedSets');
  });
  it('한쪽 운동: 하위 세트 setIndex 2n−2·2n−1을 루틴 세트 n의 왼쪽·오른쪽으로', () => {
    const s = session([
      set(0, 10, { exercise: 'lunge', side: 'left' }), set(1, 10, { exercise: 'lunge', side: 'right' }),
      set(2, 10, { exercise: 'lunge', side: 'left' }), set(3, 8, { exercise: 'lunge', side: 'right' }),
    ]);
    const r = summarizeExercise(s, 0, []);
    expect(r.failedSets).toEqual([{ setNo: 2, side: 'right', targetReps: 10, done: 8, posture: 'none', restShort: false }]);
    expect(r.setsMetTarget).toEqual([true, false]);
  });
});

describe('쉬는 시간이 짧았던 세트(restShort)', () => {
  it('그 세트 앞 쉬는 시간이 다른 쉬는 시간 중앙값의 0.7배 미만이면 true', () => {
    const s = session([set(0, 10), set(1, 10), set(2, 10), set(3, 8, { restTakenMs: 1 * MIN })]);
    expect(summarizeExercise(s, 0, []).failedSets?.[0]?.restShort).toBe(true);
    const ok = session([set(0, 10), set(1, 10), set(2, 10), set(3, 8, { restTakenMs: 1.5 * MIN })]);
    expect(summarizeExercise(ok, 0, []).failedSets?.[0]?.restShort).toBe(false);
  });
  it('다른 쉬는 시간이 2개 미만이면 false(블록 첫 세트 앞은 운동 사이 시간이라 세지 않는다)', () => {
    const s = session([set(0, 10, { restTakenMs: 10 * MIN }), set(1, 10), set(2, 8, { restTakenMs: 1 * MIN })]);
    expect(summarizeExercise(s, 0, []).failedSets?.[0]?.restShort).toBe(false);
  });
  it('첫 세트 실패는 앞 쉬는 시간이 없어 false', () => {
    const s = session([set(0, 8), set(1, 10), set(2, 10), set(3, 10, { restTakenMs: 4 * MIN })]);
    expect(summarizeExercise(s, 0, []).failedSets?.[0]?.restShort).toBe(false);
  });
});

describe('요약 → 코치 결론', () => {
  it('실패 세트가 있는 요약은 실패 결론이 된다', () => {
    const s = session([set(0, 10, { exercise: 'pushup' }), set(1, 9, { exercise: 'pushup' })]);
    const a = [analysis(1, 'pushup', [cr('depth', [8, 9])])];
    const f = buildCoachFacts(summarizeExercise(s, 0, a), null);
    expect(f.kind).toBe('failure');
    expect(f.결론).toBe('목표 10회 중 9회를 하고 10번째 시도에서 실패했습니다. 충분히 내려가지 못한 반복이 마지막 3회 중 2회 나와 그 반복부터 실패 지점으로 봅니다. '
      + '다음에는 그 자세가 나오기 시작하면 세트를 끝내시길 바랍니다');
  });
});
