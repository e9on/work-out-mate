import { describe, expect, test } from 'vitest';
import { COACH_EXERCISE_NAMES, coachExerciseLabel, exerciseFromName, resolveEquipment, type ExerciseId } from '@wom/core';
import { EXERCISE_NAMES } from '../src/domain/validate';

// 코치 답 검사(다른 운동 말)와 대체 문단은 운동 이름으로 운동을 찾는다. 앱 화면 이름이 모두 맞게 찾아져야 한다.
describe('exerciseFromName — 앱 화면 이름', () => {
  test('모든 운동 이름이 자기 id로 돌아온다', () => {
    for (const [id, name] of Object.entries(EXERCISE_NAMES) as [ExerciseId, string][]) {
      expect(exerciseFromName(name), name).toBe(id);
    }
  });
  test('스쿼트는 바벨·맨몸 이름도 찾는다', () => {
    expect(exerciseFromName('바벨 스쿼트')).toBe('squat');
    expect(exerciseFromName('맨몸 스쿼트')).toBe('squat');
  });
});

// 학습·평가 입력(core coach-inputs)은 core의 이름 표로 운동 이름을 만든다. 앱 화면 이름과 같아야 앱 입력과 글자 단위로 같다.
describe('core 코치 이름 표 = 앱 화면 이름', () => {
  test('COACH_EXERCISE_NAMES가 EXERCISE_NAMES와 같다', () => {
    expect(COACH_EXERCISE_NAMES).toEqual(EXERCISE_NAMES);
  });
  test('스쿼트 label은 앱 요약과 같은 규칙(무게 있으면 바벨, 없으면 맨몸)', () => {
    expect(coachExerciseLabel('squat', resolveEquipment('squat', undefined, 40))).toBe('바벨 스쿼트');
    expect(coachExerciseLabel('squat', resolveEquipment('squat', undefined, undefined))).toBe('맨몸 스쿼트');
    expect(coachExerciseLabel('deadlift', resolveEquipment('deadlift', undefined, 100))).toBe(EXERCISE_NAMES.deadlift);
  });
});
