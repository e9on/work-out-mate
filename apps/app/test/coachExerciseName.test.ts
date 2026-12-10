import { describe, expect, test } from 'vitest';
import { exerciseFromName, type ExerciseId } from '@wom/core';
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
