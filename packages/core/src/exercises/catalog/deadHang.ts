// 운동 카탈로그 항목: deadHang
import { HOLD_CFG, IDLE_END_MS, deadHangHolding } from '../signals';
import { DEAD_HANG_SPEC } from '../../form/specs/deadHang';
import { defineExercise, type ExerciseDef } from './types';

export const DEAD_HANG = defineExercise({
  id: 'deadHang',
  label: '매달리기',
  equipment: ['bodyweight'],
  coachV2: true,
  spec: DEAD_HANG_SPEC,
  tracker: {
    id: 'deadHang', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: deadHangHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
