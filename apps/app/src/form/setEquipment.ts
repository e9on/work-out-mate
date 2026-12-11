import { EXERCISES, resolveEquipment, type Equipment, type SetLog } from '@wom/core';

/**
 * 세트 기록의 도구. 도구 칸 없는 옛 기록은 resolveEquipment가 해석한다(스쿼트는 무게로 바벨·맨몸).
 * 알 수 없는 운동 id(테스트용 설정·옛 데이터)는 undefined를 돌려 specFor가 도구로 거르지 않게 한다.
 */
export function setEquipment(log: Pick<SetLog, 'exercise' | 'equipment' | 'weightKg'>): Equipment | undefined {
  if (!Object.prototype.hasOwnProperty.call(EXERCISES, log.exercise)) return undefined;
  return resolveEquipment(log.exercise, log.equipment, log.weightKg);
}
