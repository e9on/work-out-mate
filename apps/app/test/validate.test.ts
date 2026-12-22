import { describe, expect, it } from 'vitest';
import { EXERCISES, type ExerciseId, type Routine, type RoutineExercise } from '@wom/core';
import { EXERCISE_IDS, EXERCISE_NAMES, newRoutine, validateRoutine, WEIGHT_ERROR } from '../src/domain/validate';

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
  it('운동의 도구 목록에 없는 도구면 오류', () => {
    expect(validateRoutine(routine({ exercises: [ex({ equipment: 'dumbbell' })] }))).toEqual([]);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'hammerCurl', equipment: 'barbell' })] }))).toEqual(['1번 해머 컬: 고를 수 없는 도구입니다.']);
    expect(validateRoutine(routine({ exercises: [ex({ equipment: 'cable' })] }))).toEqual(['1번 스쿼트: 고를 수 없는 도구입니다.']);
  });
  it('고를 수 없는 방식이면 고를 수 없는 방식입니다 오류', () => {
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'pushup', variant: 'incline' })] }))).toEqual([]);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'pushup', variant: 'chinup' })] }))).toEqual(['1번 푸시업: 고를 수 없는 방식입니다.']);
    expect(validateRoutine(routine({ exercises: [ex({ variant: 'incline' })] }))).toEqual(['1번 스쿼트: 고를 수 없는 방식입니다.']);
  });
  it('번갈아는 덤벨 컬·해머 컬(덤벨)만 고를 수 있고 바벨 컬에는 오류다', () => {
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'dumbbellCurl', equipment: 'dumbbell', variant: 'alternating' })] }))).toEqual([]);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'hammerCurl', variant: 'alternating' })] }))).toEqual([]);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'dumbbellCurl', equipment: 'barbell', variant: 'alternating' })] })).length).toBe(1);
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'preacherCurl', variant: 'alternating' })] })).length).toBe(1);
  });
  it('deadHang에 reps 목표면 오류, 다른 운동에 seconds 목표도 오류', () => {
    expect(validateRoutine(routine({ exercises: [ex({ exercise: 'deadHang' })] })).length).toBeGreaterThan(0);
    expect(
      validateRoutine(routine({ exercises: [ex({ target: { kind: 'seconds', seconds: 30 } })] })).length,
    ).toBeGreaterThan(0);
  });
});

describe('새 운동 연결(선택 목록 공개)', () => {
  it('도구가 여럿인 운동의 목록 이름은 도구 없는 기본 이름', () => {
    expect(EXERCISE_NAMES.squat).toBe('스쿼트');
    expect(EXERCISE_NAMES.romanianDeadlift).toBe('루마니안 데드리프트');
    expect(EXERCISE_NAMES.dumbbellCurl).toBe('컬');
    expect(EXERCISE_NAMES.lunge).toBe('런지');
    expect(EXERCISE_NAMES.dumbbellBench).toBe('벤치프레스');
    expect(EXERCISE_NAMES.hammerCurl).toBe('해머 컬');
  });
  it('모든 운동 id에 이름이 있다', () => {
    for (const id of Object.keys(EXERCISES) as ExerciseId[]) expect(EXERCISE_NAMES[id], id).toBeTruthy();
  });
  it('EXERCISE_IDS는 32개 운동 모두이고 기존 6개가 앞에 그대로 있고 2026-12-11 6개, 맨몸 작업 새 운동이 차례로 뒤에 있다', () => {
    expect(EXERCISE_IDS.slice(0, 6)).toEqual(['squat', 'pushup', 'dumbbellBench', 'pullup', 'negative', 'deadHang']);
    expect(EXERCISE_IDS).toHaveLength(32);
    expect(EXERCISE_IDS.slice(17, 23)).toEqual([
      'shoulderPress', 'overheadPress', 'overheadTricepsExtension', 'oneArmRow', 'bulgarianSplitSquat', 'hipThrust',
    ]);
    expect(EXERCISE_IDS.slice(23)).toEqual([
      'invertedRow', 'inclineDumbbellPress', 'preacherCurl',
      'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge', 'oneArmLatPulldown',
    ]);
    expect([...EXERCISE_IDS].sort()).toEqual(Object.keys(EXERCISES).sort());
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
  it('세트별 무게 목록 길이가 세트 수와 다르면 오류다', () => {
    const errors = validateRoutine(routine({ exercises: [ex({ sets: 3, setWeightsKg: [20, 20] })] }));
    expect(errors).toEqual([`1번 ${EXERCISE_NAMES.squat}: 세트별 무게 칸 수가 세트 수와 다릅니다.`]);
  });
  it('세트 수가 범위 밖이면 칸 수 오류는 내지 않고 세트 범위 문구만 낸다', () => {
    const errors = validateRoutine(routine({ exercises: [ex({ sets: 11, setWeightsKg: [20, 30] })] }));
    expect(errors).toEqual([`1번 ${EXERCISE_NAMES.squat}: 세트는 1~10 사이 정수로 입력해야 합니다.`]);
  });
  it('세트별 무게 하나라도 범위 밖이면 WEIGHT_ERROR다', () => {
    const errors = validateRoutine(routine({ exercises: [ex({ sets: 3, setWeightsKg: [20, 600, 20] })] }));
    expect(errors).toEqual([`1번 ${EXERCISE_NAMES.squat}: ${WEIGHT_ERROR}`]);
  });
  it('첫 세트만 범위 밖이어도 무게 오류는 한 줄뿐이다', () => {
    const errors = validateRoutine(routine({ exercises: [ex({ sets: 3, weightKg: 600, setWeightsKg: [600, 20, 20] })] }));
    expect(errors).toEqual([`1번 ${EXERCISE_NAMES.squat}: ${WEIGHT_ERROR}`]);
  });
});
