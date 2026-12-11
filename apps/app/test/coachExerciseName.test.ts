import { describe, expect, test } from 'vitest';
import { COACH_EXERCISE_NAMES, EXERCISES, coachExerciseLabel, equipmentsOf, exerciseFromName, exerciseLabel, resolveEquipment, type ExerciseId } from '@wom/core';
import { EXERCISE_NAMES } from '../src/domain/validate';

const IDS = Object.keys(EXERCISES) as ExerciseId[];

// 코치 답 검사(다른 운동 말)와 대체 문단은 코치 입력의 운동 이름(exerciseLabel)으로 운동을 찾는다.
describe('exerciseFromName — 코치 이름', () => {
  test('기본 도구 이름(학습 이름)이 모두 자기 id로 돌아온다', () => {
    for (const id of IDS) {
      const name = exerciseLabel(id, equipmentsOf(id)[0]!);
      expect(exerciseFromName(name), name).toBe(id);
    }
  });
  test('스쿼트는 바벨·맨몸 이름도 찾는다', () => {
    expect(exerciseFromName('바벨 스쿼트')).toBe('squat');
    expect(exerciseFromName('맨몸 스쿼트')).toBe('squat');
  });
});

// 앱 목록 이름(EXERCISE_NAMES)은 도구 없는 기본 이름이고, 도구 붙은 이름은 exerciseLabel 하나가 만든다.
describe('앱 기본 이름 표와 exerciseLabel', () => {
  test('모든 운동·도구의 exerciseLabel에는 앱 기본 이름이 들어 있다', () => {
    for (const id of IDS) {
      for (const eq of equipmentsOf(id)) expect(exerciseLabel(id, eq), `${id}/${eq}`).toContain(EXERCISE_NAMES[id]);
    }
  });
  // 프리처 컬은 목록 이름 '프리처 컬', 학습 이름 '덤벨 프리처 컬'로 계획에서 일부러 다르게 정했다(위 테스트의 포함 관계는 지킨다)
  test('도구가 하나뿐인 운동은 기본 이름과 exerciseLabel이 같다(프리처 컬 말고)', () => {
    for (const id of IDS) {
      if (id === 'preacherCurl' || equipmentsOf(id).length !== 1) continue;
      expect(exerciseLabel(id, equipmentsOf(id)[0]!)).toBe(EXERCISE_NAMES[id]);
    }
    expect(exerciseLabel('preacherCurl', 'dumbbell')).toBe('덤벨 프리처 컬');
  });
  test('core 코치 이름 표(학습 때 이름)는 스쿼트 말고는 기본 도구의 exerciseLabel과 같다(화면 이름이 바뀌어도 학습 이름은 그대로)', () => {
    for (const id of IDS) {
      if (id === 'squat') continue;
      expect(COACH_EXERCISE_NAMES[id], id).toBe(exerciseLabel(id, equipmentsOf(id)[0]!));
    }
  });
  test('스쿼트 label은 앱 요약과 같은 규칙(무게 있으면 바벨, 없으면 맨몸)', () => {
    expect(coachExerciseLabel('squat', resolveEquipment('squat', undefined, 40))).toBe('바벨 스쿼트');
    expect(coachExerciseLabel('squat', resolveEquipment('squat', undefined, undefined))).toBe('맨몸 스쿼트');
    expect(coachExerciseLabel('deadlift', resolveEquipment('deadlift', undefined, 100))).toBe(EXERCISE_NAMES.deadlift);
  });
});
