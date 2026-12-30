import { describe, expect, test } from 'vitest';
import { asksShortEnd, cloneSetResult, normalizeWeightKg, type SetLog, type WorkoutSession } from '../../src/session/model';

const base: SetLog = {
  exercise: 'squat' as SetLog['exercise'],
  target: { kind: 'reps', reps: 10 },
  count: 10,
  heldMs: 0,
  negativeDescentMs: [],
  startT: 1000,
  endT: 20000,
  endReason: 'target',
  exerciseIndex: 0,
  setIndex: 0,
  restTakenMs: null,
};

function session(sets: SetLog[]): WorkoutSession {
  return { id: 's1', routineId: 'r1', routineName: '루틴', startedAt: 0, endedAt: 30000, completed: true, sets };
}

describe('SetLog.weightKg', () => {
  test('무게가 있는 세트는 JSON 왕복 뒤에도 유지된다', () => {
    const s = session([{ ...base, weightKg: 42.5 }]);
    const back = JSON.parse(JSON.stringify(s)) as WorkoutSession;
    expect(back.sets[0]?.weightKg).toBe(42.5);
  });

  test('무게가 없는 옛 기록도 오류 없이 읽힌다', () => {
    const s = session([base]);
    const back = JSON.parse(JSON.stringify(s)) as WorkoutSession;
    expect(back.sets[0]?.weightKg).toBeUndefined();
    expect(back.sets[0]?.count).toBe(10);
  });
});

describe('normalizeWeightKg', () => {
  test('양수는 그대로', () => {
    expect(normalizeWeightKg(20)).toBe(20);
    expect(normalizeWeightKg(2.5)).toBe(2.5);
  });
  test('0 이하·NaN·null·undefined는 undefined', () => {
    expect(normalizeWeightKg(0)).toBeUndefined();
    expect(normalizeWeightKg(-5)).toBeUndefined();
    expect(normalizeWeightKg(NaN)).toBeUndefined();
    expect(normalizeWeightKg(null)).toBeUndefined();
    expect(normalizeWeightKg(undefined)).toBeUndefined();
  });
  test('Infinity도 저장하지 않는다', () => {
    expect(normalizeWeightKg(Infinity)).toBeUndefined();
  });
});

describe('asksShortEnd', () => {
  test('반복을 1회 이상 한 반복 목표 세트는 목표를 채웠어도 묻는다', () => {
    expect(asksShortEnd({ ...base, count: 9 })).toBe(true);
    expect(asksShortEnd(base)).toBe(true);
    expect(asksShortEnd({ ...base, count: 11 })).toBe(true);
    expect(asksShortEnd({ ...base, count: 0 })).toBe(false);
    expect(asksShortEnd({ ...base, target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 5000 })).toBe(false);
  });

  test('복사해도 shortEnd가 남는다', () => {
    expect(cloneSetResult({ ...base, shortEnd: 'failure' as const }).shortEnd).toBe('failure');
  });
});
