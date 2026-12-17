import { describe, expect, it } from 'vitest';
import type { CheckResult, SetLog } from '@wom/core';
import { setKey, type SetAnalysis } from '../src/form/types';
import { buildFormSummary, collectSetKeys, findSummaryTarget, firstRepOf, goodJudgedReps, judgedExercise, openingRep, summarizeFindings, summarizeJudgements } from '../src/domain/findingSummary';
import { makeSetLog } from './fixtures';

const a = (set: number, over: Partial<SetAnalysis>): SetAnalysis => ({
  key: setKey('s', 0, set),
  sessionId: 's',
  status: 'done',
  reason: null,
  metrics: [],
  findings: [],
  notes: [],
  uncertain: [],
  frames: [],
  model: 'rtmpose-m-halpe26',
  analyzedAt: 1,
  ...over,
});
const f = (index: number, kind: 'heel' | 'kneeIn' = 'heel') => ({ index, kind, value: 1 });
/** 키의 마지막 숫자 + 1 = 세트 번호 */
const keyToSet = (k: string) => Number(k.split('/').pop()) + 1;

describe('summarizeFindings', () => {
  it('heel 3개(2세트 2개, 3세트 1개)는 count 3, topSet 2, 설명은 가장 많았습니다', () => {
    const rows = summarizeFindings([a(1, { findings: [f(1), f(2)] }), a(2, { findings: [f(1)] })], keyToSet);
    expect(rows).toEqual([{ label: '뒤꿈치 들림', kinds: ['heel'], count: 3, topSet: 2, topKey: setKey('s', 0, 1), setsWithAny: 2 }]);
  });

  it('한 세트에만 있으면 세트에서 나왔습니다', () => {
    const rows = summarizeFindings([a(0, { findings: [f(1)] }), a(1, {})], keyToSet);
    expect(rows).toEqual([{ label: '뒤꿈치 들림', kinds: ['heel'], count: 1, topSet: 1, topKey: setKey('s', 0, 0), setsWithAny: 1 }]);
  });

  it('shallow note의 count를 깊이 부족으로 센다', () => {
    const rows = summarizeFindings([a(0, { notes: [{ kind: 'shallow', count: 4, total: 12 }] }), a(1, { notes: [{ kind: 'shallow', count: 0, total: 12 }] })], keyToSet);
    expect(rows).toEqual([{ label: '깊이 부족', kinds: ['shallow'], count: 4, topSet: 1, topKey: setKey('s', 0, 0), setsWithAny: 1 }]);
  });

  it('squatBias와 fastDescent는 요약에 없다', () => {
    const rows = summarizeFindings(
      [a(0, { notes: [{ kind: 'squatBias', bias: 'hip', medianDeg: 12, n: 5 }, { kind: 'fastDescent', avgDescentMs: 900 }] })],
      keyToSet,
    );
    expect(rows).toEqual([]);
  });

  it('운동 순서가 다른 같은 세트 번호는 합치지 않는다', () => {
    const b = (e: number, set: number, over: Partial<SetAnalysis>) => ({ ...a(set, over), key: setKey('s', e, set) });
    const rows = summarizeFindings([b(0, 1, { findings: [f(1)] }), b(1, 1, { findings: [f(1), f(2)] })], keyToSet);
    expect(rows).toEqual([{ label: '뒤꿈치 들림', kinds: ['heel'], count: 3, topSet: 2, topKey: setKey('s', 1, 1), setsWithAny: 2 }]);
  });

  it('분석이 없으면 []', () => {
    expect(summarizeFindings([], keyToSet)).toEqual([]);
  });

  it('count 내림차순, 같으면 label 순', () => {
    const rows = summarizeFindings([a(0, { findings: [f(1, 'kneeIn'), f(2, 'heel')], notes: [{ kind: 'shallow', count: 3, total: 5 }] })], keyToSet);
    expect(rows.map((r) => r.count)).toEqual([3, 1, 1]);
    expect(rows[0]!.label).toBe('깊이 부족');
    expect(rows[1]!.label.localeCompare(rows[2]!.label, 'ko')).toBeLessThan(0);
  });
});

describe('FormFindings 요약 계산', () => {
  const log = (over: Partial<SetLog>): SetLog => makeSetLog({ target: { kind: 'reps', reps: 4 }, count: 4, reps: [2, 3, 4].map((i) => ({ index: i, startT: i, bottomT: i, endT: i })), ...over });
  const cr = (p: Partial<CheckResult> & { id: string; tier: CheckResult['tier'] }): CheckResult => ({ value: null, hit: false, hitIndexes: [], judged: 4, total: 4, skipped: null, ...p });
  const pushupAnalysis = (exIdx: number, setIdx: number, hit: number[], over: Partial<SetAnalysis> = {}): SetAnalysis => ({
    ...a(setIdx, {}),
    key: setKey('s', exIdx, setIdx),
    items: [1, 2, 3, 4].map((i) => ({ index: i, bottomT: 0, values: { depth: 1 }, skipped: { depth: null } })),
    judgement: { exercise: 'pushup', view: 'side', checks: [cr({ id: 'depth', tier: 'judge', hit: hit.length > 0, hitIndexes: hit })] },
    ...over,
  });
  const logsOf = (logs: SetLog[]) => (k: string) => logs.find((l) => setKey('s', l.exerciseIndex, l.setIndex) === k);

  it('judgedExercise: 스쿼트이거나 판정이 없으면 null, 그 밖은 운동 id(기록이 우선)', () => {
    expect(judgedExercise(undefined, undefined)).toBeNull();
    expect(judgedExercise(pushupAnalysis(0, 0, []), undefined)).toBe('pushup');
    expect(judgedExercise(pushupAnalysis(0, 0, []), makeSetLog({ exercise: 'squat' }))).toBeNull();
    expect(judgedExercise(a(0, {}), makeSetLog({ exercise: 'pushup' }))).toBeNull();
  });

  it('goodJudgedReps: 판정 항목을 모두 판정하고 안 걸린 반복 수, 판정 항목이 없으면 0', () => {
    expect(goodJudgedReps(pushupAnalysis(0, 0, [2]))).toBe(3);
    expect(goodJudgedReps(pushupAnalysis(0, 0, [], { judgement: { exercise: 'plank', view: 'side', checks: [cr({ id: 'x', tier: 'guide' })] } }))).toBe(0);
  });

  it('summarizeJudgements: 운동 이름 + 항목 이름 줄, 걸린 반복 수 합, 가장 많은 세트', () => {
    const logs = [log({ exercise: 'pushup', setIndex: 0 }), log({ exercise: 'pushup', setIndex: 1 })];
    const rows = summarizeJudgements([pushupAnalysis(0, 0, [1]), pushupAnalysis(0, 1, [2, 3])], logsOf(logs));
    expect(rows).toEqual([{ label: '푸시업 덜 내려감', kinds: [], count: 3, topSet: 2, topKey: setKey('s', 0, 1), setsWithAny: 2, judgeId: 'depth' }]);
  });

  it('buildFormSummary: 스쿼트와 판정을 나눠 줄을 합치고 많은 순으로 놓으며, 좋은 반복 수를 센다', () => {
    const logs = [log({ exercise: 'squat', exerciseIndex: 0, setIndex: 0 }), log({ exercise: 'pushup', exerciseIndex: 1, setIndex: 0 })];
    const squat = a(0, { findings: [f(1), f(2)], metrics: [1, 2, 3, 4].map((i) => ({ index: i, skipped: null }) as SetAnalysis['metrics'][number]), notes: [{ kind: 'shallow', count: 1, total: 4 }] });
    const push = pushupAnalysis(1, 0, [2]);
    const s = buildFormSummary([squat, push, { ...a(5, {}), status: 'failed' }], logsOf(logs));
    expect(s.rows.map((r) => [r.label, r.count])).toEqual([['뒤꿈치 들림', 2], ['깊이 부족', 1], ['푸시업 덜 내려감', 1]]);
    // 스쿼트: 지적 없는 반복 2(3,4) - 깊이 부족 1 = 1, 푸시업: 3
    expect(s.goodReps).toBe(4);
    expect(s.doneAnalyses).toEqual([squat]);
    expect(s.judgedAnalyses).toEqual([push]);
  });

  it('collectSetKeys: 분석·영상 키에 기록의 판정 대상 세트(1회 이상)를 더해 운동 순서, 세트 순서로', () => {
    const logs = [
      log({ exercise: 'pushup', exerciseIndex: 1, setIndex: 0 }),
      log({ exercise: 'pushup', exerciseIndex: 0, setIndex: 1 }),
      log({ exercise: 'pushup', exerciseIndex: 0, setIndex: 2, count: 0, heldMs: 0 }),
    ];
    const keys = collectSetKeys('s', [a(0, {})], new Set([setKey('s', 2, 0)]), logs);
    expect(keys).toEqual([setKey('s', 0, 0), setKey('s', 0, 1), setKey('s', 1, 0), setKey('s', 2, 0)]);
  });

  it('firstRepOf: 기록의 가장 작은 반복 번호, 없으면 1', () => {
    const logs = [log({ exerciseIndex: 0, setIndex: 0 }), log({ exerciseIndex: 0, setIndex: 1, reps: [] })];
    expect(firstRepOf(logs, setKey('s', 0, 0))).toBe(2);
    expect(firstRepOf(logs, setKey('s', 0, 1))).toBe(1);
    expect(firstRepOf(logs, setKey('s', 3, 3))).toBe(1);
  });

  it('findSummaryTarget·openingRep: 영상 있는 분석을 찾고 그 줄의 첫 지적 반복으로 간다', () => {
    const logs = [log({ exercise: 'squat', exerciseIndex: 0, setIndex: 0 }), log({ exercise: 'pushup', exerciseIndex: 1, setIndex: 0 })];
    const squat = a(0, { findings: [f(3), f(2)], notes: [{ kind: 'shallow', count: 1, total: 4 }] });
    const push = pushupAnalysis(1, 0, [4, 3]);
    const { rows, doneAnalyses, judgedAnalyses } = buildFormSummary([squat, push], logsOf(logs));
    const heel = rows.find((r) => r.label === '뒤꿈치 들림')!;
    const shallow = rows.find((r) => r.label === '깊이 부족')!;
    const depth = rows.find((r) => r.judgeId === 'depth')!;
    expect(findSummaryTarget(heel, doneAnalyses, judgedAnalyses)).toBe(squat);
    expect(findSummaryTarget(depth, doneAnalyses, judgedAnalyses)).toBe(push);
    expect(openingRep(heel, squat, logs)).toBe(2);
    expect(openingRep(shallow, squat, logs)).toBe(2);
    expect(openingRep(depth, push, logs)).toBe(3);
    expect(findSummaryTarget(heel, [{ ...squat, reason: 'noVideo' }], [])).toBeUndefined();
    expect(findSummaryTarget({ ...heel, kinds: ['kneeIn'] }, doneAnalyses, judgedAnalyses)).toBeUndefined();
  });
});
