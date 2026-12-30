/**
 * 운동 반복 세기 정의의 옛 경로. 값은 운동 카탈로그(catalog/)와 신호 함수(signals.ts)에 있고, 여기서는 다시 내보내기만 한다.
 */
export { EXERCISES, isExerciseId, exerciseDefFor } from './catalog';
export type {
  ExerciseId, StartMode, ExerciseDef, RepExerciseDef, FixedRepExerciseDef, AdaptiveRepExerciseDef, HoldExerciseDef,
} from './catalog';
export { EMA_ALPHA, armAngleOf, armImageAngleOf } from './signals';
