import { CATALOG, EXERCISES, equipmentsOf, resolveEquipment, variantsOf, type ExerciseId, type Routine } from '@wom/core';

/**
 * 운동 목록에 보이는 도구 없는 기본 이름(카탈로그 plainName). 도구 붙은 이름(바벨 스쿼트·덤벨 컬 등)은 core exerciseLabel이 만든다
 * (화면에서는 domain/format.ts exerciseName). 코치 학습 이름(core COACH_EXERCISE_NAMES)과는 따로 둔다.
 */
export const EXERCISE_NAMES = Object.fromEntries(CATALOG.map((e) => [e.id, e.plainName])) as Record<ExerciseId, string>;

/** 운동 선택 목록 순서(카탈로그 순서 A). 앞 6개는 처음부터 있던 운동, 다음 11개는 2026-12 추가, 다음 6개는 2026-12-11 추가, 뒤는 맨몸 작업 새 운동 */
export const EXERCISE_IDS: ExerciseId[] = CATALOG.map((e) => e.id);

export function newRoutine(name: string, order: number, now: number, id: string): Routine {
  return { id, name, order, exercises: [], createdAt: now, updatedAt: now };
}

const inRange = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max;
const inIntRange = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

export const WEIGHT_ERROR = '무게는 0~500 사이, 0.5kg 단위로 입력해야 합니다.';
export const EQUIPMENT_ERROR = '고를 수 없는 도구입니다.';
export const VARIANT_ERROR = '고를 수 없는 방식입니다.';
/** 무게 입력 범위: 0~500kg, 0.5kg 단위 */
export const isValidWeightKg = (v: number) => inRange(v, 0, 500) && Number.isInteger(v * 2);

/** 한국어 오류 문구 목록. 비어 있으면 통과. */
export function validateRoutine(r: Routine): string[] {
  const errors: string[] = [];
  const nameLen = r.name.trim().length;
  if (nameLen < 1 || nameLen > 20) errors.push('루틴 이름은 1자 이상 20자 이하로 입력해야 합니다.');
  if (r.exercises.length < 1) errors.push('운동을 1개 이상 추가해야 합니다.');
  r.exercises.forEach((e, i) => {
    const label = `${i + 1}번 ${EXERCISE_NAMES[e.exercise]}`;
    if (!inIntRange(e.sets, 1, 10)) errors.push(`${label}: 세트는 1~10 사이 정수로 입력해야 합니다.`);
    // 저장된 루틴에 지금은 없는 운동 id가 있어도 예외가 나지 않게 안전하게 접근한다
    if (EXERCISES[e.exercise]?.kind === 'hold') {
      if (e.target.kind !== 'seconds') errors.push(`${label}: 목표는 초로 정해야 합니다.`);
      else if (!inRange(e.target.seconds, 5, 600)) errors.push(`${label}: 초는 5~600 사이로 입력해야 합니다.`);
    } else if (e.target.kind !== 'reps') {
      errors.push(`${label}: 목표는 횟수로 정해야 합니다.`);
    } else if (!inIntRange(e.target.reps, 1, 100)) {
      errors.push(`${label}: 횟수는 1~100 사이 정수로 입력해야 합니다.`);
    }
    if (!inIntRange(e.restSec, 0, 600)) errors.push(`${label}: 쉬는 시간은 0~600 사이 정수로 입력해야 합니다.`);
    if (e.setWeightsKg === undefined && e.weightKg !== undefined && !isValidWeightKg(e.weightKg)) errors.push(`${label}: ${WEIGHT_ERROR}`);
    if (e.setWeightsKg !== undefined) {
      if (inIntRange(e.sets, 1, 10) && e.setWeightsKg.length !== e.sets) errors.push(`${label}: 세트별 무게 칸 수가 세트 수와 다릅니다.`);
      if (e.setWeightsKg.some((w) => !isValidWeightKg(w))) errors.push(`${label}: ${WEIGHT_ERROR}`);
    }
    if (e.equipment !== undefined && EXERCISES[e.exercise] && !equipmentsOf(e.exercise).includes(e.equipment)) {
      errors.push(`${label}: ${EQUIPMENT_ERROR}`);
    }
    // 저장된 방식 값 자체가 허용 목록에 있는지 보므로 resolveItem(기본 방식으로 바꿔 읽는다)으로 모으지 않는다
    if (e.variant !== undefined && EXERCISES[e.exercise] && !variantsOf(e.exercise, resolveEquipment(e.exercise, e.equipment, e.weightKg)).includes(e.variant)) {
      errors.push(`${label}: ${VARIANT_ERROR}`);
    }
  });
  return errors;
}
