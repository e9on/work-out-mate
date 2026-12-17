import type { Equipment } from '../form/spec';
import type { ExerciseId } from './definitions';
import { isUnilateral, resolveEquipment } from './equipment';
import { resolveVariant, type Variant } from './variant';

/** 도구·방식을 해석할 때 필요한 칸만 모은 것(루틴 운동·세트 기록 모두 맞는다) */
export type ResolvableItem = { exercise: ExerciseId; equipment?: string; weightKg?: number; variant?: string };

/**
 * 저장된 도구·방식 값을 해석한다. 도구(resolveEquipment) → 방식(resolveVariant, 해석한 도구를 넘긴다) →
 * 한쪽 운동 여부(isUnilateral) 순서다. 도구 칸이 없는 옛 기록·알 수 없는 값은 기본값으로 읽는다.
 */
export function resolveItem(item: ResolvableItem): { equipment: Equipment; variant: Variant; unilateral: boolean } {
  const equipment = resolveEquipment(item.exercise, item.equipment, item.weightKg);
  const variant = resolveVariant(item.exercise, item.variant, equipment);
  return { equipment, variant, unilateral: isUnilateral(item.exercise, equipment, variant) };
}
