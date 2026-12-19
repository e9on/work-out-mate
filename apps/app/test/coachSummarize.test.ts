import { describe, expect, it } from 'vitest';
import { buildCoachFacts, type CheckResult, type SetLog, type SquatRepMetrics, type WorkoutSession } from '@wom/core';
import { findLastSummary, summarizeExercise } from '../src/coach/summarize';
import type { SetAnalysis } from '../src/form/types';
import { makeSession, makeSetLog } from './fixtures';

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

const setLog = (exerciseIndex: number, setIndex: number, count: number, o: Partial<SetLog> = {}): SetLog =>
  makeSetLog({ target: { kind: 'reps', reps: count }, count, exerciseIndex, setIndex, ...o });

const at = (m: number, d: number) => new Date(2026, m - 1, d, 10, 0).getTime();

const session = (id: string, startedAt: number, sets: SetLog[], routineId = 'r1'): WorkoutSession =>
  makeSession({ id, routineId, startedAt, endedAt: startedAt + 1000, sets });

const reps = (n: number, f: (i: number) => Partial<SquatRepMetrics> = () => ({})) =>
  Array.from({ length: n }, (_, i) => rep(i + 1, f(i + 1)));

const cr = (id: string, o: Partial<CheckResult> = {}): CheckResult => ({
  id,
  tier: 'judge',
  value: null,
  hit: false,
  hitIndexes: [],
  judged: 5,
  total: 5,
  skipped: null,
  ...o,
});

const judged = (exercise: string, checks: CheckResult[]): Partial<SetAnalysis> => ({
  judgement: { exercise, view: 'side', checks },
});

describe('summarizeExercise', () => {
  it('날짜는 로컬 MM/DD, repsPerSet은 setIndex 순서, 맨몸 라벨', () => {
    const s = session('s', at(3, 5), [setLog(0, 1, 7), setLog(0, 0, 8), setLog(1, 0, 99)]);
    const r = summarizeExercise(s, 0, []);
    expect(r.date).toBe('03/05');
    expect(r.repsPerSet).toEqual([8, 7]);
    expect(r.label).toBe('맨몸 스쿼트');
    expect(r.weightKg).toBeNull();
    expect(r.sides).toBeUndefined();
    expect(r.heldSec).toBeNull();
  });

  it('무게가 있으면 바벨 스쿼트, 다른 운동은 기존 운동 이름', () => {
    const s = session('s', at(12, 4), [setLog(0, 0, 5, { weightKg: 60 }), setLog(1, 0, 10, { exercise: 'pushup' })]);
    expect(summarizeExercise(s, 0, []).label).toBe('바벨 스쿼트');
    expect(summarizeExercise(s, 1, []).label).toBe('푸시업');
  });

  it('weightKg는 정규화 후 최댓값(탑세트), 0 이하는 무시', () => {
    const mk = (ws: (number | undefined)[]) =>
      session('s', at(1, 1), ws.map((w, i) => setLog(0, i, 5, w === undefined ? {} : { weightKg: w })));
    expect(summarizeExercise(mk([50, 60, 60]), 0, []).weightKg).toBe(60);
    expect(summarizeExercise(mk([50, 60]), 0, []).weightKg).toBe(60);
    expect(summarizeExercise(mk([60, 50]), 0, []).weightKg).toBe(60);
    expect(summarizeExercise(mk([0, -5, undefined]), 0, []).weightKg).toBeNull();
    expect(summarizeExercise(mk([0, 40]), 0, []).weightKg).toBe(40);
    expect(summarizeExercise(mk([23, 33, 33, 23, 23]), 0, []).weightKg).toBe(33);
    expect(summarizeExercise(mk([20, 20, 20]), 0, []).weightKg).toBe(20);
  });

  it('분석이 없거나 모두 failed면 항목이 없고 unjudged는 null', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 5)]);
    const failed = analysis('s', 0, 0, { status: 'failed', reason: 'error', ...judged('squat', [cr('depth')]) });
    for (const a of [[], [failed]]) {
      const r = summarizeExercise(s, 0, a);
      expect(r.checks).toEqual([]);
      expect(r.unjudged).toBeNull();
      expect(r.repsPerSet).toEqual([5]);
    }
  });

  it('푸시업 2세트: perRep은 hit·judged 합, set은 중앙값과 세트 다수결', () => {
    const s = session('s', at(12, 4), [setLog(0, 0, 5, { exercise: 'pushup' }), setLog(0, 1, 5, { exercise: 'pushup' })]);
    const a1 = analysis('s', 0, 0, judged('pushup', [
      cr('depth', { hitIndexes: [1, 2], judged: 5 }),
      cr('fatigue', { tier: 'info', value: 1.5, hit: true }),
    ]));
    const a2 = analysis('s', 0, 1, judged('pushup', [
      cr('depth', { hitIndexes: [3], judged: 4, total: 5 }),
      cr('fatigue', { tier: 'info', value: 1.1, hit: false, judged: 4 }),
    ]));
    const r = summarizeExercise(s, 0, [a2, a1]);
    const depth = r.checks.find((c) => c.id === 'depth')!;
    expect(depth).toMatchObject({ kind: 'perRep', tier: 'judge', hit: 3, judged: 9, value: null });
    const fat = r.checks.find((c) => c.id === 'fatigue')!;
    expect(fat).toMatchObject({ kind: 'set', judged: 2, value: 1.3, hit: 0 }); // 중앙값 (1.5+1.1)/2, 1대1 동수는 hit 아님
    expect(r.unjudged).toEqual({ count: 1, total: 10 });
  });

  it('set 항목 다수결: 세트 3개 중 2개가 걸리면 hit', () => {
    const s = session('s', at(12, 4), [0, 1, 2].map((i) => setLog(0, i, 5, { exercise: 'pushup' })));
    const mk = (i: number, v: number | null, hit: boolean) =>
      analysis('s', 0, i, judged('pushup', [cr('fatigue', { tier: 'info', value: v, hit, judged: v === null ? 0 : 1 })]));
    const r = summarizeExercise(s, 0, [mk(0, 1.5, true), mk(1, 1.6, true), mk(2, 1.0, false)]);
    expect(r.checks.find((c) => c.id === 'fatigue')).toMatchObject({ hit: 1, judged: 3, value: 1.5 });
    const r2 = summarizeExercise(s, 0, [mk(0, 1.5, true), mk(1, null, false), mk(2, 1.0, false)]);
    expect(r2.checks.find((c) => c.id === 'fatigue')).toMatchObject({ hit: 0, judged: 2 });
  });

  it('컬: 하위 세트 4개가 루틴 세트 2개로 합쳐지고 sides와 repsPerSet(왼+오)이 채워진다', () => {
    const c = (i: number, side: 'left' | 'right', n: number) =>
      setLog(0, i, n, { exercise: 'dumbbellCurl', side });
    const s = session('s', at(12, 4), [c(0, 'left', 8), c(1, 'right', 7), c(2, 'left', 6), c(3, 'right', 6)]);
    const r = summarizeExercise(s, 0, []);
    expect(r.sides).toEqual({ left: [8, 6], right: [7, 6] });
    expect(r.repsPerSet).toEqual([15, 12]);
    // 판정은 4개 하위 세트 전체에서 합친다
    const as = [0, 1, 2, 3].map((i) =>
      analysis('s', 0, i, judged('dumbbellCurl', [cr('bottomExtension', { hitIndexes: [1], judged: 5 })])),
    );
    const r2 = summarizeExercise(s, 0, as);
    expect(r2.checks.find((x) => x.id === 'bottomExtension')).toMatchObject({ hit: 4, judged: 20 });
  });

  it('플랭크: heldSec은 세트 heldMs 합 ÷ 1000', () => {
    const p = (i: number, ms: number) => setLog(0, i, 0, { exercise: 'plank', heldMs: ms });
    const s = session('s', at(12, 4), [p(0, 30000), p(1, 25500)]);
    expect(summarizeExercise(s, 0, []).heldSec).toBe(55.5);
  });

  it('판정이 없는 옛 스쿼트 분석이 섞여도 예외 없이 그 세트는 항목을 만들지 않는다', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 5), setLog(0, 1, 5)]);
    const old = analysis('s', 0, 0, { metrics: reps(5, () => ({ depth3d: 95 })) });
    expect(summarizeExercise(s, 0, [old]).checks).toEqual([]);
    expect(summarizeExercise(s, 0, [old]).unjudged).toBeNull();
    const nw = analysis('s', 0, 1, judged('squat', [cr('depth', { hitIndexes: [1] })]));
    const r = summarizeExercise(s, 0, [old, nw]);
    expect(r.checks.find((c) => c.id === 'depth')).toMatchObject({ hit: 1, judged: 5 });
  });

  it('다른 세션·다른 운동 인덱스의 분석은 쓰지 않는다', () => {
    const s = session('s', at(1, 1), [setLog(0, 0, 3)]);
    const other = analysis('x', 0, 0, judged('squat', [cr('depth')]));
    const otherEx = analysis('s', 1, 0, judged('squat', [cr('depth')]));
    expect(summarizeExercise(s, 0, [other, otherEx]).checks).toEqual([]);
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

  it('이전 세션에 같은 운동이 두 블록이면 오늘과 같은 도구 -> 분석 있는 블록 -> 마지막 블록 순으로 고른다', () => {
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
    const only1 = () => [analysis('prev', 1, 0, judged('squat', [cr('depth')]))];
    expect(findLastSummary([prev, mkCur(70)], mkCur(70), 'squat', only1)?.repsPerSet).toEqual([5]);
    // 오늘 맨몸 -> 맨몸 블록
    expect(findLastSummary([prev, mkCur()], mkCur(), 'squat', only1)?.repsPerSet).toEqual([10]);
    // 같은 도구 블록이 없으면 고르지 않는다(맨몸 기록과 바벨을 비교하지 않는다, 설계 6절)
    const bare = session('prev', at(5, 8), [setLog(0, 0, 10), setLog(1, 0, 8)]);
    expect(findLastSummary([bare, mkCur(70)], mkCur(70), 'squat', none)).toBeNull();
    // 같은 도구 블록 여럿 중 분석이 없으면 마지막
    expect(findLastSummary([bare, mkCur()], mkCur(), 'squat', none)?.repsPerSet).toEqual([8]);
  });

  it('이전 세션이 없으면 null, 그 세션의 분석을 analysesOf로 받는다', () => {
    const cur = mk('cur', 10, 'a');
    expect(findLastSummary([cur, mk('later', 12, 'a')], cur, 'squat', () => [])).toBeNull();
    const prev = mk('prev', 8, 'a');
    const asked: string[] = [];
    const r = findLastSummary([prev, cur], cur, 'squat', (id) => {
      asked.push(id);
      return [analysis('prev', 0, 0, judged('squat', [cr('depth', { hitIndexes: [1] })]))];
    });
    expect(asked).toEqual(['prev']);
    expect(r?.checks.find((c) => c.id === 'depth')).toMatchObject({ hit: 1, judged: 5 });
  });
});

describe('요약 -> buildCoachFacts 통합', () => {
  it('무게를 올리고 판정 항목 걸림이 늘면 weightUpWorse와 숫자가 맞게 나온다', () => {
    const last = session('last', at(11, 20), [setLog(0, 0, 5, { weightKg: 50 })]);
    const lastA = [analysis('last', 0, 0, judged('squat', [cr('depth')]))]; // 걸림 0/5
    const cur = session('cur', at(12, 4), [setLog(0, 0, 5, { weightKg: 60 })]);
    const curA = [analysis('cur', 0, 0, judged('squat', [cr('depth', { hitIndexes: [1, 2, 3] })]))]; // 3/5
    const today = summarizeExercise(cur, 0, curA);
    const prev = findLastSummary([last, cur], cur, 'squat', (id) => (id === 'last' ? lastA : curA));
    const f = buildCoachFacts(today, prev);
    expect(f.kind).toBe('weightUpWorse');
    expect(f.운동).toBe('바벨 스쿼트');
    expect(f.오늘['날짜']).toBe('12/04');
    expect(f.오늘['무게']).toBe('60kg');
    expect(Object.values(f.오늘).some((v) => v === '5회 중 3회')).toBe(true);
    expect(Object.values(f.지난번 ?? {}).some((v) => v === '5회 중 0회')).toBe(true);
    expect(f.지난번?.['날짜']).toBe('11/20');
  });

  it('I1: 옛 1초 기준으로 저장된 지난번 1.6초(안 걸림)·오늘 1.5초(걸림)는 둘 다 걸림으로 읽혀 "바뀌어 기준에 걸렸습니다"가 없다', () => {
    const last = session('last', at(11, 20), [setLog(0, 0, 5, { weightKg: 60 })]);
    const lastA = [analysis('last', 0, 0, judged('squat', [cr('depth'), cr('descent', { tier: 'guide', value: 1600, hit: false })]))];
    const cur = session('cur', at(12, 4), [setLog(0, 0, 5, { weightKg: 60 })]);
    const curA = [analysis('cur', 0, 0, judged('squat', [cr('depth'), cr('descent', { tier: 'guide', value: 1500, hit: true })]))];
    const today = summarizeExercise(cur, 0, curA);
    const prev = findLastSummary([last, cur], cur, 'squat', (id) => (id === 'last' ? lastA : curA));
    expect(prev?.checks.find((c) => c.id === 'descent')).toMatchObject({ hit: 1, value: 1.6 });
    const f = buildCoachFacts(today, prev);
    expect(f['나빠진 점'].join(' ')).not.toContain('기준에 걸렸습니다');
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('1.5초');
  });

  it('M6: 평균 1.97초는 2.0초로 찍히고 걸리지 않는다("2초로 기준에 걸렸습니다"가 없다)', () => {
    const cur = session('cur', at(12, 4), [setLog(0, 0, 5, { weightKg: 60 })]);
    const curA = [analysis('cur', 0, 0, judged('squat', [cr('depth'), cr('descent', { tier: 'guide', value: 1970, hit: true })]))];
    const f = buildCoachFacts(summarizeExercise(cur, 0, curA), null);
    expect(JSON.stringify(f)).not.toContain('기준에 걸렸습니다');
    expect(f.kind).not.toBe('stillHit');
  });

  it('판정 항목이 없으면 first, 판정 못 한 반복이 절반을 넘으면 camera', () => {
    const cur = session('cur', at(12, 4), [setLog(0, 0, 4)]);
    expect(buildCoachFacts(summarizeExercise(cur, 0, []), null).kind).toBe('first');
    const camA = [analysis('cur', 0, 0, judged('squat', [cr('depth', { judged: 1, total: 4 })]))];
    expect(buildCoachFacts(summarizeExercise(cur, 0, camA), null).kind).toBe('camera');
    const okA = [analysis('cur', 0, 0, judged('squat', [cr('depth', { judged: 4, total: 4 })]))];
    expect(buildCoachFacts(summarizeExercise(cur, 0, okA), null).kind).toBe('first');
  });
});

describe('도구별 지난번 찾기와 label', () => {
  const rdl = (equipment: 'barbell' | 'dumbbell', weightKg: number) =>
    setLog(0, 0, 8, { exercise: 'romanianDeadlift', equipment, weightKg });

  it('도구가 다른 지난 기록은 지난번으로 고르지 않는다', () => {
    const s1 = session('s1', at(12, 1), [rdl('barbell', 60)]);
    const s2 = session('s2', at(12, 3), [rdl('dumbbell', 20)]);
    expect(findLastSummary([s1, s2], s2, 'romanianDeadlift', () => [])).toBeNull();
  });

  it('같은 도구의 더 오래된 기록까지 거슬러 찾는다', () => {
    const s1 = session('s1', at(12, 1), [rdl('barbell', 60)]);
    const s2 = session('s2', at(12, 3), [rdl('dumbbell', 20)]);
    const s3 = session('s3', at(12, 5), [rdl('barbell', 62.5)]);
    const r = findLastSummary([s1, s2, s3], s3, 'romanianDeadlift', () => []);
    expect(r?.date).toBe('12/01');
    expect(r?.weightKg).toBe(60);
    expect(r?.equipment).toBe('barbell');
    expect(summarizeExercise(s2, 0, []).label).toBe('덤벨 루마니안 데드리프트');
    expect(summarizeExercise(s2, 0, []).equipment).toBe('dumbbell');
  });

  it('같은 세션 안에서도 같은 도구 블록만 후보로 삼는다', () => {
    const prev = session('prev', at(12, 1), [
      setLog(0, 0, 8, { exercise: 'romanianDeadlift', equipment: 'barbell', weightKg: 60 }),
      setLog(1, 0, 6, { exercise: 'romanianDeadlift', equipment: 'dumbbell', weightKg: 20 }),
    ]);
    const cur = session('cur', at(12, 3), [rdl('barbell', 62.5)]);
    expect(findLastSummary([prev, cur], cur, 'romanianDeadlift', () => [])?.repsPerSet).toEqual([8]);
  });

  it('같은 세션에 두 도구 블록이 있으면 각 블록이 자기 도구의 지난번을 찾는다', () => {
    const prev = session('prev', at(12, 1), [
      setLog(0, 0, 5, { equipment: 'barbell', weightKg: 60 }),
      setLog(1, 0, 12, { equipment: 'dumbbell', weightKg: 16 }),
    ]);
    // 오늘: 바벨 스쿼트(블록 0) 다음 고블릿 스쿼트(블록 1)
    const cur = session('cur', at(12, 3), [
      setLog(0, 0, 6, { equipment: 'barbell', weightKg: 62.5 }),
      setLog(1, 0, 10, { equipment: 'dumbbell', weightKg: 18 }),
    ]);
    const barbell = findLastSummary([prev, cur], cur, 'squat', () => [], 0);
    expect(barbell?.equipment).toBe('barbell');
    expect(barbell?.repsPerSet).toEqual([5]);
    const goblet = findLastSummary([prev, cur], cur, 'squat', () => [], 1);
    expect(goblet?.equipment).toBe('dumbbell');
    expect(goblet?.repsPerSet).toEqual([12]);
  });

  it('도구 칸 없는 옛 기록은 지금과 같은 label이다', () => {
    const s = session('old', at(12, 1), [setLog(0, 0, 5, { weightKg: 60 }), setLog(1, 0, 10)]);
    expect(summarizeExercise(s, 0, []).label).toBe('바벨 스쿼트');
    expect(summarizeExercise(s, 1, []).label).toBe('맨몸 스쿼트');
  });
});

describe('방식별 지난번 찾기와 label', () => {
  const pull = (count: number, variant?: 'overhand' | 'chinup') =>
    setLog(0, 0, count, { exercise: 'pullup', ...(variant ? { variant } : {}) });

  it('방식이 다른 지난 기록은 지난번으로 고르지 않는다', () => {
    const s1 = session('s1', at(12, 1), [pull(8, 'overhand')]);
    const s2 = session('s2', at(12, 3), [pull(10, 'chinup')]);
    expect(findLastSummary([s1, s2], s2, 'pullup', () => [])).toBeNull();
  });

  it('같은 방식의 더 오래된 기록까지 거슬러 찾는다', () => {
    const s1 = session('s1', at(12, 1), [pull(8, 'overhand')]);
    const s2 = session('s2', at(12, 3), [pull(10, 'chinup')]);
    const s3 = session('s3', at(12, 5), [pull(9, 'overhand')]);
    const r = findLastSummary([s1, s2, s3], s3, 'pullup', () => []);
    expect(r?.date).toBe('12/01');
    expect(r?.repsPerSet).toEqual([8]);
    expect(r?.variant).toBe('overhand');
    expect(summarizeExercise(s2, 0, []).variant).toBe('chinup');
    expect(summarizeExercise(s2, 0, []).label).toBe('친업');
  });

  it('방식 칸 없는 옛 턱걸이 기록은 오버그립으로 비교된다', () => {
    const old = session('old', at(12, 1), [pull(7)]);
    const cur = session('cur', at(12, 3), [pull(9, 'overhand')]);
    const r = findLastSummary([old, cur], cur, 'pullup', () => []);
    expect(r?.repsPerSet).toEqual([7]);
    expect(r?.label).toBe('턱걸이');
    // 옛 기록 다음 친업은 지난번이 없다
    const chin = session('chin', at(12, 3), [pull(9, 'chinup')]);
    expect(findLastSummary([old, chin], chin, 'pullup', () => [])).toBeNull();
  });

  it('인클라인 푸시업 요약은 방식 이름과 인클라인 판정 항목을 쓴다', () => {
    const s = session('s', at(12, 1), [setLog(0, 0, 10, { exercise: 'pushup', variant: 'incline' })]);
    const r = summarizeExercise(s, 0, [analysis('s', 0, 0, judged('pushup', [cr('depth'), cr('chestFloor')]))]);
    expect(r.label).toBe('인클라인 푸시업');
    expect(r.variant).toBe('incline');
    expect(r.checks.map((c) => c.id)).toEqual(['depth']);
    expect(r.checks[0]!.tier).toBe('guide');
  });
});

describe('알 수 없는 운동 id', () => {
  it('summarizeExercise는 예외 없이 도구 없이 id를 이름으로 쓴다', () => {
    const s = session('s', at(12, 1), [setLog(0, 0, 5, { exercise: 'mystery' as never, weightKg: 10 })]);
    const r = summarizeExercise(s, 0, [analysis('s', 0, 0, judged('mystery', [cr('depth')]))]);
    expect(r.label).toBe('mystery');
    expect(r.equipment).toBeUndefined();
    expect(r.repsPerSet).toEqual([5]);
    expect(r.checks).toEqual([]);
  });
});
