import { describe, expect, test } from 'vitest';
import type { SetLog, WorkoutSession } from '../../src/session/model';
import { weeklyVolumeKg } from '../../src/session/volume';

const set = (count: number, weightKg?: number): SetLog => ({
  exercise: 'squat' as SetLog['exercise'],
  target: { kind: 'reps', reps: 10 },
  count,
  heldMs: 0,
  negativeDescentMs: [],
  startT: 0,
  endT: 1,
  endReason: 'target',
  exerciseIndex: 0,
  setIndex: 0,
  restTakenMs: null,
  ...(weightKg === undefined ? {} : { weightKg }),
});

const session = (startedAt: number, sets: SetLog[]): WorkoutSession => ({
  id: `s${startedAt}`, routineId: 'r', routineName: 'r', startedAt, endedAt: startedAt + 1, completed: true, sets,
});

describe('weeklyVolumeKg', () => {
  test('빈 배열이면 0이다', () => {
    expect(weeklyVolumeKg([], 0, 100)).toBe(0);
  });

  test('시작은 포함하고 끝은 제외한다', () => {
    const a = session(100, [set(10, 60)]);
    const b = session(200, [set(10, 60)]);
    expect(weeklyVolumeKg([a, b], 100, 200)).toBe(600);
  });

  test('기간 밖 세션은 더하지 않는다', () => {
    expect(weeklyVolumeKg([session(99, [set(10, 60)]), session(250, [set(10, 60)])], 100, 200)).toBe(0);
  });

  test('무게가 없거나 0 이하인 세트와 버티기(count 0)는 뺀다', () => {
    const s = session(150, [set(10), set(10, 0), set(10, -5), set(0, 40), set(5, 20)]);
    expect(weeklyVolumeKg([s], 100, 200)).toBe(100);
  });

  test('여러 세션과 세트를 합한다', () => {
    const a = session(110, [set(10, 60), set(8, 60)]);
    const b = session(120, [set(10, 60)]);
    expect(weeklyVolumeKg([a], 100, 200)).toBe(1080);
    expect(weeklyVolumeKg([a, b], 100, 200)).toBe(1680);
  });
});
