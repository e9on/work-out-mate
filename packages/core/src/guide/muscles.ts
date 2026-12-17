import type { ExerciseId } from '../exercises/definitions';
import { CATALOG } from '../exercises/catalog';
import type { ExerciseMuscles } from './types';

/**
 * 운동별 주로 쓰는 근육과 함께 쓰는 근육. 근거와 본문 위치는 docs/reports/올바른 자세 보기 근거.md에 있다.
 * - 주로 쓰는 근육: 근전도로 가장 크게 쓰였거나, 그 운동으로 자랐거나, 논문 본문이 주동근이라고 적은 근육.
 * - 함께 쓰는 근육: 논문이 실제로 재서 꽤 쓰였다고 확인한 근육만(재지 않았으면 비워 둔다).
 * 같은 움직임을 다른 도구로 잰 연구(예: 바벨 벤치 → 덤벨 벤치)는 옮겨 썼고, 보고서에 적었다.
 * refs는 근거 논문 id(화면에 안 보임).
 */
export const EXERCISE_MUSCLES: Record<ExerciseId, ExerciseMuscles> = Object.fromEntries(CATALOG.map((e) => [e.id, e.muscles])) as unknown as Record<ExerciseId, ExerciseMuscles>;

/**
 * 본문을 확인한 근거가 없어 근육을 하나도 적지 않은 운동과 그 까닭(보고서·개발자용, 화면에 쓰지 않는다).
 * 여기 있는 운동은 EXERCISE_MUSCLES가 비어 있어야 한다(시험이 확인한다).
 */
export const MUSCLE_GAPS: Partial<Record<ExerciseId, string>> = Object.fromEntries(
  CATALOG.flatMap((e) => ('muscleGap' in e ? [[e.id, e.muscleGap]] : [])),
);
