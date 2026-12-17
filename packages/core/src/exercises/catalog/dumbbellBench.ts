// 운동 카탈로그 항목: dumbbellBench
import { CALIBRATE, COMMON, IDLE_END_MS, lyingReady, meanVisibleArms } from '../signals';
import { defineExercise, type ExerciseDef } from './types';

export const DUMBBELL_BENCH = defineExercise({
  id: 'dumbbellBench',
  tracker: {
    id: 'dumbbellBench', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, ready: lyingReady,
    adaptive: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
