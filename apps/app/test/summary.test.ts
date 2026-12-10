import { describe, expect, it } from 'vitest';
import type { SetLog, WorkoutSession } from '@wom/core';
import { elapsedClock, summaryStats } from '../src/domain/summary';

const log = (p: Partial<SetLog>): SetLog => ({
  exercise: 'squat', target: { kind: 'reps', reps: 10 }, count: 8, heldMs: 0, negativeDescentMs: [],
  startT: 0, endT: 1, endReason: 'target', exerciseIndex: 0, setIndex: 0, restTakenMs: null, ...p,
});
const session = (sets: SetLog[], startedAt = 1000, endedAt = 1000 + 125_000): WorkoutSession => ({
  id: 's', routineId: 'r', routineName: '루틴', startedAt, endedAt, completed: true, sets,
});

describe('summaryStats', () => {
  it('횟수 세트 count만 더한다(매달리기 heldMs는 빼고)', () => {
    const s = session([
      log({ count: 10 }),
      log({ count: 8, setIndex: 1 }),
      log({ exercise: 'deadHang', target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 21_600, exerciseIndex: 1 }),
    ]);
    expect(summaryStats(s)).toEqual({ durationMs: 125_000, totalReps: 18, setCount: 3 });
  });

  it('세트가 없으면 0, 0, durationMs', () => {
    expect(summaryStats(session([], 5000, 65_000))).toEqual({ durationMs: 60_000, totalReps: 0, setCount: 0 });
  });
});

describe('elapsedClock', () => {
  it('m:ss, 1시간이 넘으면 h:mm:ss', () => {
    expect(elapsedClock(0)).toBe('0:00');
    expect(elapsedClock(5 * 60_000 + 3_000)).toBe('5:03');
    expect(elapsedClock(18 * 60_000 + 42_000)).toBe('18:42');
    expect(elapsedClock(3_600_000 + 2 * 60_000 + 7_000)).toBe('1:02:07');
    expect(elapsedClock(-5)).toBe('0:00');
  });
});
