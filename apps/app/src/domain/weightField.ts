import { equipmentsOf, isExerciseId, type Equipment } from '@wom/core';

/** 도구를 고를 수 있는 운동에서 맨몸을 골랐는가 */
export function choseBodyweight(exercise: string, equipment: Equipment | undefined): boolean {
  return equipment === 'bodyweight' && isExerciseId(exercise) && equipmentsOf(exercise).length > 1;
}

/**
 * 무게 칸을 보이는가(루틴 편집·세트 무게 고치기 공통 규칙).
 * 버티기(매달리기·플랭크)는 없다. 도구를 고를 수 있는 운동에서 맨몸을 고르면 없다.
 * 맨몸 하나뿐인 운동(턱걸이·푸시업)은 더한 무게 칸으로 둔다.
 * keepsLegacy: 도구 칸 없는 옛 기록·루틴이라 값을 잃지 않게 늘 보이는 경우.
 */
export function showsWeightField(a: { hold: boolean; exercise: string; equipment: Equipment | undefined; keepsLegacy: boolean }): boolean {
  if (a.hold) return false;
  if (a.keepsLegacy) return true;
  return !choseBodyweight(a.exercise, a.equipment);
}
