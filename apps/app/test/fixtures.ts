import type { SetLog, WorkoutSession } from '@wom/core';

/** 시험용 세트 기록. 칸이 없던 것과 값이 undefined인 것은 다르므로 기본값에 없는 칸(weightKg, reps, side 등)은 over로만 넣는다. */
export function makeSetLog(over: Partial<SetLog> = {}): SetLog {
  return {
    exercise: 'squat',
    target: { kind: 'reps', reps: 10 },
    count: 10,
    heldMs: 0,
    negativeDescentMs: [],
    startT: 0,
    endT: 0,
    endReason: 'target',
    exerciseIndex: 0,
    setIndex: 0,
    restTakenMs: null,
    ...over,
  };
}

/** 시험용 세션 기록. */
export function makeSession(over: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: 's1',
    routineId: 'r1',
    routineName: '루틴',
    startedAt: 1,
    endedAt: 1000,
    completed: true,
    sets: [],
    ...over,
  };
}
