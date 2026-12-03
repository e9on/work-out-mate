import { describe, expect, it } from 'vitest';
import { buildCoachFacts, type SetLog, type SetNote, type SquatRepMetrics, type WorkoutSession } from '@wom/core';
import { findLastSummary, summarizeExercise } from '../src/coach/summarize';
import type { SetAnalysis } from '../src/form/types';

const rep = (index: number, o: Partial<SquatRepMetrics> = {}): SquatRepMetrics => ({
  index,
  bottomT: index * 3000,
  kneeDeg: 80,
  kneeAnkleRatio: 1,
  heelRise: 0,
  descentMs: 2000,
  skipped: null,
  ...o,
});

const analysis = (sessionId: string, exerciseIndex: number, setIndex: number, o: Partial<SetAnalysis> = {}): SetAnalysis => ({
  key: `${sessionId}/${exerciseIndex}/${setIndex}`,
  sessionId,
  status: 'done',
  reason: null,
  metrics: [],
  findings: [],
  notes: [],
  uncertain: [],
  frames: [],
  model: 'rtmpose-m-halpe26',
  analyzedAt: 0,
  ...o,
});

const setLog = (exerciseIndex: number, setIndex: number, count: number, o: Partial<SetLog> = {}): SetLog => ({
  exercise: 'squat',
  target: { kind: 'reps', reps: count },
  count,
  heldMs: 0,
  negativeDescentMs: [],
  startT: 0,
  endT: 0,
  endReason: 'target',
  exerciseIndex,
  setIndex,
  restTakenMs: null,
  ...o,
});

const at = (m: number, d: number) => new Date(2026, m - 1, d, 10, 0).getTime();

const session = (id: string, startedAt: number, sets: SetLog[], routineId = 'r1'): WorkoutSession => ({
  id,
  routineId,
  routineName: '루틴',
  startedAt,
  endedAt: startedAt + 1000,
  completed: true,
  sets,
});

const reps = (n: number, f: (i: number) => Partial<SquatRepMetrics> = () => ({})) =>
  Array.from({ length: n }, (_, i) => rep(i + 1, f(i + 1)));

describe('summarizeExercise', () => {
  it('날짜는 로컬 MM/DD, repsPerSet은 setIndex 순서, 맨몸 라벨', () => {
    const s = session('s', at(3, 5), [setLog(0, 1, 7), setLog(0, 0, 8), setLog(1, 0, 99)]);
    const r = summarizeExercise(s, 0, []);
    expect(r.date).toBe('03/05');
    expect(r.repsPerSet).toEqual([8, 7]);
    expect(r.label).toBe('맨몸 스쿼트');
    expect(r.weightKg).toBeNull();
  });

  it('무게가 있으면 바벨 스쿼트, 다른 운동은 기존 운동 이름', () => {
    const s = session('s', at(12, 4), [setLog(0, 0, 5, { weightKg: 60 }), setLog(1, 0, 10, { exercise: 'pushup' })]);
    expect(summarizeExercise(s, 0, []).label).toBe('바벨 스쿼트');
    expect(summarizeExercise(s, 1, []).label).toBe('푸시업');
  });

  it('weightKg는 정규화 후 최빈값, 같으면 마지막 세트, 0 이하는 무시', () => {
    const mk = (ws: (number | undefined)[]) =>
      session('s', at(1, 1), ws.map((w, i) => setLog(0, i, 5, w === undefined ? {} : { weightKg: w })));
    expect(summarizeExercise(mk([50, 60, 60]), 0, []).weightKg).toBe(60);
    expect(summarizeExercise(mk([50, 60]), 0, []).weightKg).toBe(60);
    expect(summarizeExercise(mk([60, 50]), 0, []).weightKg).toBe(50);
    expect(summarizeExercise(mk([0, -5, undefined]), 0, []).weightKg).toBeNull();
    expect(summarizeExercise(mk([0, 40]), 0, []).weightKg).toBe(40);
  });

  it('분석이 없거나 모두 failed면 자세 필드가 모두 null', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 5)]);
    const failed = analysis('s', 0, 0, { status: 'failed', reason: 'error', metrics: reps(5) });
    for (const a of [[], [failed]]) {
      const r = summarizeExercise(s, 0, a);
      expect(r.shallow).toBeNull();
      expect(r.avgDescentSec).toBeNull();
      expect(r.heel).toBeNull();
      expect(r.lateCollapseDeg).toBeNull();
      expect(r.unjudged).toBeNull();
      expect(r.bias).toBeNull();
      expect(r.repsPerSet).toEqual([5]);
    }
  });

  it('분석 2세트: shallow 합, 중앙값, lateCollapse, heel, bias', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 4), setLog(0, 1, 6)]);
    const n1: SetNote[] = [{ kind: 'shallow', count: 1, total: 4 }, { kind: 'squatBias', bias: 'hip', medianDeg: 15, n: 4 }];
    const n2: SetNote[] = [{ kind: 'shallow', count: 2, total: 6 }, { kind: 'squatBias', bias: 'hip', medianDeg: 12, n: 6 }];
    const a1 = analysis('s', 0, 0, { metrics: reps(4, (i) => ({ descentMs: 1000 * i, depth3d: i === 1 ? 90 : 80 })), notes: n1 }); // 1,2,3,4초, 덜 앉음 1/4
    const kd = [80, 82, 84, 90, 92, 94]; // 처음3 평균 82, 끝3 평균 92 -> +10
    const a2 = analysis('s', 0, 1, {
      metrics: reps(6, (i) => ({ kneeDeg: kd[i - 1]!, descentMs: 2000, depth3d: i <= 2 ? 84 : 83 })), // 83은 미포함 -> 2/6
      notes: n2,
      findings: [{ index: 2, kind: 'heel', value: 0.3 }],
    });
    const r = summarizeExercise(s, 0, [a2, a1]);
    expect(r.shallow).toEqual({ count: 3, total: 10 });
    expect(r.avgDescentSec).toBe(2); // 1,2,3,4,2,2,2,2,2,2 중앙값 2
    expect(r.heel).toEqual({ count: 1, total: 10 });
    expect(r.lateCollapseDeg).toBeCloseTo(10, 9);
    expect(r.unjudged).toEqual({ count: 0, total: 10 });
    expect(r.bias).toBe('hip');
  });

  it('판정된 반복: skipped와 uncertain은 겹쳐도 한 번만 세고 heel·중앙값에서 뺀다', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 6)]);
    const a = analysis('s', 0, 0, {
      metrics: [
        rep(1),
        rep(2, { skipped: 'noPerson', descentMs: 9000 }),
        rep(3, { skipped: 'oneLeg' }),
        rep(4, { descentMs: 8000 }),
        rep(5),
        rep(6),
      ],
      uncertain: [3, 4],
      findings: [
        { index: 1, kind: 'heel', value: 0.3 },
        { index: 4, kind: 'heel', value: 0.3 }, // 판정 안 된 반복
      ],
    });
    const r = summarizeExercise(s, 0, [a]);
    expect(r.unjudged).toEqual({ count: 3, total: 6 }); // 2,3,4
    expect(r.heel).toEqual({ count: 1, total: 3 });
    expect(r.avgDescentSec).toBe(2);
  });

  it('shallow: metrics의 depth3d로 직접 센다(노트 유무와 무관, 문턱 83 미포함, skipped 반복도 깊이가 있으면 포함)', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 5), setLog(0, 1, 4)]);
    const a1 = analysis('s', 0, 0, { metrics: reps(5, () => ({ depth3d: 80 })) }); // 노트 없음, 0/5
    const a2 = analysis('s', 0, 1, {
      metrics: [rep(1, { depth3d: 90 }), rep(2, { depth3d: 83 }), rep(3, { depth3d: 100, skipped: 'noPerson' }), rep(4, { depth3d: null })],
      notes: [{ kind: 'shallow', count: 99, total: 99 }], // 노트는 무시
    });
    expect(summarizeExercise(s, 0, [a1]).shallow).toEqual({ count: 0, total: 5 });
    expect(summarizeExercise(s, 0, [a1, a2]).shallow).toEqual({ count: 2, total: 8 });
  });

  it('shallow: depth3d가 없는 옛 세트는 null(거짓 0%를 만들지 않는다)', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 5)]);
    expect(summarizeExercise(s, 0, [analysis('s', 0, 0, { metrics: reps(5) })]).shallow).toBeNull();
    expect(summarizeExercise(s, 0, [analysis('s', 0, 0, { metrics: reps(5, () => ({ depth3d: null })) })]).shallow).toBeNull();
  });

  it('lateCollapse: kneeDeg null 반복·판정 안 된 반복 제외, 6회 미만은 겹침 허용, 3회 미만은 null', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 5)]);
    const five = analysis('s', 0, 0, {
      metrics: [rep(1, { kneeDeg: 70 }), rep(2, { kneeDeg: null }), rep(3, { kneeDeg: 80 }), rep(4, { kneeDeg: 90 }), rep(5, { kneeDeg: 100 })],
    });
    // [70,80,90,100] -> 처음3 평균 80, 끝3 평균 90
    expect(summarizeExercise(s, 0, [five]).lateCollapseDeg).toBeCloseTo(10, 9);
    const two = analysis('s', 0, 0, { metrics: [rep(1), rep(2), rep(3, { kneeDeg: null })] });
    expect(summarizeExercise(s, 0, [two]).lateCollapseDeg).toBeNull();
    const exclUncertain = analysis('s', 0, 0, { metrics: reps(4, (i) => ({ kneeDeg: 70 + i * 10 })), uncertain: [1] });
    expect(summarizeExercise(s, 0, [exclUncertain]).lateCollapseDeg).toBeCloseTo(0, 9); // [90,100,110]
  });

  it('lateCollapse는 마지막 세트만 쓴다(마지막 세트 분석이 없으면 null)', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 6), setLog(0, 1, 6)]);
    const a1 = analysis('s', 0, 0, { metrics: reps(6, (i) => ({ kneeDeg: 70 + i * 5 })) });
    expect(summarizeExercise(s, 0, [a1]).lateCollapseDeg).toBeNull();
    const a2 = analysis('s', 0, 1, { metrics: reps(6, (i) => ({ kneeDeg: i <= 3 ? 80 : 84 })) });
    expect(summarizeExercise(s, 0, [a1, a2]).lateCollapseDeg).toBeCloseTo(4, 9);
  });

  it('avgDescentSec은 소수 한 자리, 내려가는 시간이 없으면 null', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 3)]);
    const a = analysis('s', 0, 0, { metrics: [rep(1, { descentMs: 1234 }), rep(2, { descentMs: 1300 }), rep(3, { descentMs: 5000 })] });
    expect(summarizeExercise(s, 0, [a]).avgDescentSec).toBe(1.3);
    const n = analysis('s', 0, 0, { metrics: reps(3, () => ({ descentMs: null })) });
    expect(summarizeExercise(s, 0, [n]).avgDescentSec).toBeNull();
  });

  it('bias는 squatBias 노트 최빈값, 없으면 null', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 3), setLog(0, 1, 3), setLog(0, 2, 3)]);
    const nb = (bias: 'hip' | 'neutral' | 'knee'): SetNote[] => [{ kind: 'squatBias', bias, medianDeg: 0, n: 3 }];
    const as = [
      analysis('s', 0, 0, { metrics: reps(3), notes: nb('knee') }),
      analysis('s', 0, 1, { metrics: reps(3), notes: nb('neutral') }),
      analysis('s', 0, 2, { metrics: reps(3), notes: nb('neutral') }),
    ];
    expect(summarizeExercise(s, 0, as).bias).toBe('neutral');
    expect(summarizeExercise(s, 0, [analysis('s', 0, 0, { metrics: reps(3) })]).bias).toBeNull();
  });

  it('다른 세션·다른 운동 인덱스의 분석은 쓰지 않는다', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 3)]);
    const other = analysis('x', 0, 0, { metrics: reps(3) });
    const otherEx = analysis('s', 1, 0, { metrics: reps(3) });
    expect(summarizeExercise(s, 0, [other, otherEx]).shallow).toBeNull();
  });
});

describe('findLastSummary', () => {
  const mk = (id: string, day: number, routineId: string, exercise: 'squat' | 'pushup' = 'squat') =>
    session(id, at(5, day), [setLog(0, 0, 5, { exercise })], routineId);

  it('다른 루틴이라도 같은 운동의 가장 최근 이전 세션을 고르고, 현재·이후 세션과 다른 운동은 고르지 않는다', () => {
    const cur = mk('cur', 10, 'a');
    const sessions = [mk('old', 1, 'b'), mk('prev', 8, 'c'), mk('pushupDay', 9, 'a', 'pushup'), cur, mk('later', 12, 'a')];
    const r = findLastSummary(sessions, cur, 'squat', () => []);
    expect(r?.date).toBe('05/08');
    expect(r?.repsPerSet).toEqual([5]);
  });

  it('이전 세션에 같은 운동이 두 블록이면 오늘과 같은 라벨 -> 분석 있는 블록 -> 마지막 블록 순으로 고른다', () => {
    const prev = session('prev', at(5, 8), [
      setLog(0, 0, 10), // 맨몸 워밍업
      setLog(1, 0, 5, { weightKg: 60 }), // 바벨 본 세트
      setLog(2, 0, 6, { weightKg: 60 }), // 바벨 본 세트 2
    ]);
    const mkCur = (w?: number) => session('cur', at(5, 10), [setLog(0, 0, 5, w ? { weightKg: w } : {})]);
    const none = () => [] as SetAnalysis[];
    // 오늘 바벨 -> 바벨 블록 중 마지막
    expect(findLastSummary([prev, mkCur(70)], mkCur(70), 'squat', none)?.repsPerSet).toEqual([6]);
    // 바벨 블록 중 분석 있는 쪽 우선
    const only1 = () => [analysis('prev', 1, 0, { metrics: reps(5) })];
    expect(findLastSummary([prev, mkCur(70)], mkCur(70), 'squat', only1)?.repsPerSet).toEqual([5]);
    // 오늘 맨몸 -> 맨몸 블록
    expect(findLastSummary([prev, mkCur()], mkCur(), 'squat', only1)?.repsPerSet).toEqual([10]);
    // 같은 라벨이 없으면 전체에서 고름(분석 없으면 마지막)
    const bare = session('prev', at(5, 8), [setLog(0, 0, 10), setLog(1, 0, 8)]);
    expect(findLastSummary([bare, mkCur(70)], mkCur(70), 'squat', none)?.repsPerSet).toEqual([8]);
  });

  it('이전 세션이 없으면 null, 그 세션의 분석을 analysesOf로 받는다', () => {
    const cur = mk('cur', 10, 'a');
    expect(findLastSummary([cur, mk('later', 12, 'a')], cur, 'squat', () => [])).toBeNull();
    const prev = mk('prev', 8, 'a');
    const asked: string[] = [];
    const r = findLastSummary([prev, cur], cur, 'squat', (id) => {
      asked.push(id);
      return [analysis('prev', 0, 0, { metrics: reps(5) })];
    });
    expect(asked).toEqual(['prev']);
    expect(r?.heel).toEqual({ count: 0, total: 5 });
  });
});

describe('요약 -> buildCoachFacts 통합', () => {
  it('무게를 올리고 덜 앉은 반복이 늘면 weightUpWorse와 숫자가 맞게 나온다', () => {
    const last = session('last', at(11, 20), [setLog(0, 0, 5, { weightKg: 50 })]);
    const lastA = [analysis('last', 0, 0, { metrics: reps(5, () => ({ depth3d: 80 })) })]; // 덜 앉음 0/5
    const cur = session('cur', at(12, 4), [setLog(0, 0, 5, { weightKg: 60 })]);
    const curA = [
      analysis('cur', 0, 0, { metrics: reps(5, (i) => ({ depth3d: i <= 3 ? 95 : 80 })) }), // 3/5
    ];
    const today = summarizeExercise(cur, 0, curA);
    const prev = findLastSummary([last, cur], cur, 'squat', (id) => (id === 'last' ? lastA : curA));
    const f = buildCoachFacts(today, prev);
    expect(f.kind).toBe('weightUpWorse');
    expect(f.운동).toBe('바벨 스쿼트');
    expect(f.오늘['날짜']).toBe('12/04');
    expect(f.오늘['무게']).toBe('60kg');
    expect(f.오늘['덜 앉은 반복']).toBe('5회 중 3회');
    expect(f.지난번?.['덜 앉은 반복']).toBe('5회 중 0회');
    expect(f.지난번?.['날짜']).toBe('11/20');
  });

  it('판정 못 한 반복이 절반을 넘으면 camera, 이전 기록이 없으면 first', () => {
    const cur = session('cur', at(12, 4), [setLog(0, 0, 4)]);
    const camA = [analysis('cur', 0, 0, { metrics: reps(4, (i) => (i <= 3 ? { skipped: 'noPerson' } : {})) })];
    expect(buildCoachFacts(summarizeExercise(cur, 0, camA), null).kind).toBe('camera');
    const okA = [analysis('cur', 0, 0, { metrics: reps(4) })];
    expect(buildCoachFacts(summarizeExercise(cur, 0, okA), null).kind).toBe('first');
  });
});
