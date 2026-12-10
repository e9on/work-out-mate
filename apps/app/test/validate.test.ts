import { describe, expect, it } from 'vitest';
import { EXERCISES, type ExerciseId, type Routine, type RoutineExercise } from '@wom/core';
import { EXERCISE_IDS, EXERCISE_NAMES, newRoutine, PENDING_EXERCISE_IDS, validateRoutine } from '../src/domain/validate';

const ex = (o: Partial<RoutineExercise> = {}): RoutineExercise => ({
  exercise: 'squat',
  sets: 3,
  target: { kind: 'reps', reps: 10 },
  restSec: 60,
  ...o,
});
const routine = (o: Partial<Routine> = {}): Routine => ({ ...newRoutine('아침', 0, 1000, 'r1'), exercises: [ex()], ...o });

describe('newRoutine', () => {
  it('빈 운동 목록과 같은 시각의 createdAt·updatedAt으로 만든다', () => {
    expect(newRoutine('아침', 2, 500, 'x')).toEqual({
      id: 'x', name: '아침', order: 2, exercises: [], createdAt: 500, updatedAt: 500,
    });
  });
});

describe('validateRoutine', () => {
  it('정상 루틴은 오류가 없다', () => {
    expect(validateRoutine(routine())).toEqual([]);
  });
  it('이름: 빈칸·공백만은 오류, 20자는 통과, 21자는 오류', () => {
    expect(validateRoutine(routine({ name: '' })).length).toBeGreaterThan(0);
    expect(validateRoutine(routine({ name: '   ' })).length).toBeGreaterThan(0);
    expect(validateRoutine(routine({ name: ' ' + 'a'.repeat(20) + ' ' }))).toEqual([]);
    expect(validateRoutine(routine({ name: 'a'.repeat(21) })).length).toBeGreaterThan(0);
  });
  it('운동이 0개면 오류', () => {
    expect(validateRoutine(routine({ exercises: [] })).length).toBeGreaterThan(0);
  });
  it.each([[0, false], [1, true], [10, true], [11, false], [2.5, false], [NaN, false]])('세트 %s -> 통과 %s', (sets, ok) => {
    expect(validateRoutine(routine({ exercises: [ex({ sets })] })).length === 0).toBe(ok);
  });
  it.each([[0, false], [1, true], [100, true], [101, false], [1.5, false], [NaN, false]])('횟수 %s -> 통과 %s', (reps, ok) => {
    expect(validateRoutine(routine({ exercises: [ex({ target: { kind: 'reps', reps } })] })).length === 0).toBe(ok);
  });
  it.each([[4, false], [5, true], [600, true], [601, false], [NaN, false]])('초 %s -> 통과 %s', (seconds, ok) => {
    const e = ex({ exercise: 'deadHang', target: { kind: 'seconds', seconds } });
    expect(validateRoutine(routine({ exercises: [e] })).length === 0).toBe(ok);
  });
  it.each([[-1, false], [0, true], [600, true], [601, false], [1.5, false], [NaN, false]])('쉬는 시간 %s -> 통과 %s', (restSec, ok) => {
    expect(validateRoutine(routine({ exercises: [ex({ restSec })] })).length === 0).toBe(ok);
  });
  it('저장된 루틴에 모르는 운동 id가 있어도 예외 없이 검사한다', () => {
    const r = routine({ exercises: [ex({ exercise: 'gone' as ExerciseId })] });
    expect(() => validateRoutine(r)).not.toThrow();
    expect(validateRoutine(r)).toEqual([]);
  });
  it('deadHang에 reps 목표면 오류, 다른 운동에 seconds 목표도 오류', () => {
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'deadHang' })] })).length).toBeGreaterThan(0);
    expect(
      validateRoutine(routine({ exercises: [ex({ target: { kind: 'seconds', seconds: 30 } })] })).length,
    ).toBeGreaterThan(0);
  });
});

describe('새 운동 연결(선택 목록은 비공개)', () => {
  it('모든 운동 id에 이름이 있다', () => {
    for (const id of Object.keys(EXERCISES) as ExerciseId[]) expect(EXERCISE_NAMES[id], id).toBeTruthy();
  });
  it('EXERCISE_IDS는 기존 6개 그대로이고, 새 11개는 PENDING_EXERCISE_IDS에 있다', () => {
    expect(EXERCISE_IDS).toEqual(['squat', 'pushup', 'dumbbellBench', 'pullup', 'negative', 'deadHang']);
    expect(PENDING_EXERCISE_IDS).toHaveLength(11);
    for (const id of PENDING_EXERCISE_IDS) expect(EXERCISE_IDS).not.toContain(id);
    expect([...EXERCISE_IDS, ...PENDING_EXERCISE_IDS].sort()).toEqual(Object.keys(EXERCISES).sort());
  });
  it('플랭크는 초 목표를 요구한다(횟수 목표는 오류, 5~600초는 통과)', () => {
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'plank' })] })).length).toBeGreaterThan(0);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'plank', target: { kind: 'seconds', seconds: 30 } })] }))).toEqual([]);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'plank', target: { kind: 'seconds', seconds: 4 } })] })).length).toBeGreaterThan(0);
  });
  it('런지 같은 횟수 운동에 초 목표는 오류', () => {
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'lunge', target: { kind: 'seconds', seconds: 30 } })] })).length).toBeGreaterThan(0);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'lunge' })] }))).toEqual([]);
  });
});
