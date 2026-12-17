// 운동 카탈로그 항목: negative
import { COMMON, meanVisibleArms } from '../signals';
import { defineExercise, type ExerciseDef } from './types';

export const NEGATIVE = defineExercise({
  id: 'negative',
  tracker: {
    id: 'negative', kind: 'reps', mode: 'fixed', start: 'visible', idleEndMs: 8000,
    signal: meanVisibleArms,
    rep: { restSide: 'low', enter: 100, turn: 140, exit: 95, countAt: 'turn', ...COMMON, minRepMs: 250 },
  } as const satisfies ExerciseDef,
});
