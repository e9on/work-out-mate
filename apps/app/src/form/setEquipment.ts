import { isExerciseId, resolveItem, type Equipment, type SetLog, type Variant } from '@wom/core';

/**
 * 세트 기록의 도구. 도구 칸 없는 옛 기록은 resolveItem이 해석한다(스쿼트는 무게로 바벨·맨몸).
 * 알 수 없는 운동 id(테스트용 설정·옛 데이터)는 undefined를 돌려 specFor가 도구로 거르지 않게 한다.
 * 기록이 없거나 판정한 운동(judgedExercise)과 기록의 운동이 다르면 undefined(도구로 거르지 않는다).
 */
export function setEquipment(log: Pick<SetLog, 'exercise' | 'equipment' | 'weightKg'> | undefined, judgedExercise?: string): Equipment | undefined {
  if (!log || (judgedExercise !== undefined && log.exercise !== judgedExercise)) return undefined;
  if (!isExerciseId(log.exercise)) return undefined;
  return resolveItem({ exercise: log.exercise, equipment: log.equipment, weightKg: log.weightKg }).equipment;
}

/**
 * 세트 기록(또는 루틴 운동)의 방식. 방식 칸 없는 옛 기록은 resolveItem이 기본 방식으로 해석한다.
 * 알 수 없는 운동 id는 undefined(specFor가 방식으로 바꾸지 않게 한다).
 * 기록이 없거나 판정한 운동과 기록의 운동이 다르면 undefined.
 */
export function setVariant(log: Pick<SetLog, 'exercise' | 'variant' | 'equipment' | 'weightKg'> | undefined, judgedExercise?: string): Variant | undefined {
  if (!log || (judgedExercise !== undefined && log.exercise !== judgedExercise)) return undefined;
  if (!isExerciseId(log.exercise)) return undefined;
  return resolveItem({ exercise: log.exercise, equipment: log.equipment, weightKg: log.weightKg, variant: log.variant }).variant;
}
