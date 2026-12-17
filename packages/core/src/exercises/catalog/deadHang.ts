// 운동 카탈로그 항목: deadHang
import { HOLD_CFG, IDLE_END_MS, deadHangHolding } from '../signals';
import { defineExercise, type ExerciseDef } from './types';

export const DEAD_HANG = defineExercise({
  id: 'deadHang',
  tracker: {
    id: 'deadHang', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: deadHangHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
