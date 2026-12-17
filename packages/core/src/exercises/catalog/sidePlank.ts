// 운동 카탈로그 항목: sidePlank
import { HOLD_CFG, IDLE_END_MS, sidePlankHolding } from '../signals';
import { defineExercise, type ExerciseDef } from './types';

// 사이드 플랭크: 버티기(플랭크와 같은 방식, 한쪽씩). 정면 촬영
export const SIDE_PLANK = defineExercise({
  id: 'sidePlank',
  tracker: {
    id: 'sidePlank', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: sidePlankHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
