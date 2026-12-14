import { EXERCISES, exerciseLabel, isUnilateral, resolveEquipment, resolveVariant, type Equipment, type ExerciseId, type Target, type Variant } from '@wom/core';
import { EXERCISE_NAMES } from './validate';

/** 루틴 운동·세트 기록처럼 운동 id와 (선택) 도구·무게를 가진 것 */
export type ExerciseItem = { exercise: ExerciseId; equipment?: Equipment; weightKg?: number; variant?: Variant };

const isKnown = (id: string): id is ExerciseId => Object.prototype.hasOwnProperty.call(EXERCISES, id);

/**
 * 도구를 해석한다. 도구 칸 없는 옛 기록은 resolveEquipment(스쿼트는 무게로 바벨·맨몸).
 * 알 수 없는 운동 id(옛 데이터·테스트용 설정)는 undefined(예외를 내지 않는다).
 */
export function equipmentOf(item: ExerciseItem): Equipment | undefined {
  if (!isKnown(item.exercise)) return undefined;
  return resolveEquipment(item.exercise, item.equipment, item.weightKg);
}

/**
 * 방식을 해석한다. 방식 칸 없는 옛 기록은 그 운동의 기본 방식.
 * 알 수 없는 운동 id는 undefined(예외를 내지 않는다).
 */
export function variantOf(item: ExerciseItem): Variant | undefined {
  if (!isKnown(item.exercise)) return undefined;
  // 도구를 넘겨 바벨인데 번갈아가 저장된 기록은 기본 방식으로 읽는다
  return resolveVariant(item.exercise, item.variant, equipmentOf(item));
}

/** 화면에 보이는 도구 붙은 이름(바벨 스쿼트·덤벨 컬). 알 수 없는 운동 id는 기본 이름이나 id 그대로 */
export function exerciseName(item: ExerciseItem): string {
  const eq = equipmentOf(item);
  if (eq) return exerciseLabel(item.exercise, eq, variantOf(item));
  return EXERCISE_NAMES[item.exercise] ?? item.exercise;
}

/** 운동과 도구로 한쪽씩 하는가(바벨 컬은 아니다). 알 수 없는 운동은 아니다 */
export function isUnilateralItem(item: ExerciseItem): boolean {
  const eq = equipmentOf(item);
  return eq !== undefined && isUnilateral(item.exercise, eq, variantOf(item));
}

/**
 * 세트 이름: "2세트". 한쪽 운동(isUnilateral: 런지·덤벨 컬·해머 컬, 바벨 컬은 아님)은 setIndex가 하위 세트 번호
 * (왼쪽 짝수, 오른쪽 홀수)라 루틴 세트 번호와 쪽으로 푼다: "2세트 왼쪽". 번갈아 방식(variant)은 쪽이 없다.
 */
export function setName(exercise: ExerciseId, setIndex: number, equipment: Equipment, variant?: Variant): string {
  if (!isUnilateral(exercise, equipment, variant)) return `${setIndex + 1}세트`;
  return `${Math.floor(setIndex / 2) + 1}세트 ${setIndex % 2 === 0 ? '왼쪽' : '오른쪽'}`;
}

/** "바벨 컬 2세트", "덤벨 컬 1세트 왼쪽": 도구 붙은 이름과 세트 이름 */
export function setTitle(item: ExerciseItem, setIndex: number): string {
  const eq = equipmentOf(item);
  const set = eq ? setName(item.exercise, setIndex, eq, variantOf(item)) : `${setIndex + 1}세트`;
  return `${exerciseName(item)} ${set}`;
}

/** 세트 목표 표기: "10회" / "30초" */
export function targetText(t: Target): string {
  return t.kind === 'reps' ? `${t.reps}회` : `${t.seconds}초`;
}
