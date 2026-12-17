// 운동 카탈로그 항목: plank
import { HOLD_CFG, IDLE_END_MS, plankHolding } from '../signals';
import { PLANK_SPEC } from '../../form/specs/plank';
import { defineExercise, type ExerciseDef } from './types';

// 플랭크: 버티기(임시, 촬영으로 맞춤). 매달리기와 같은 방식(버티기는 holding만 보므로 startPose를 두지 않는다)
export const PLANK = defineExercise({
  id: 'plank',
  label: '플랭크',
  equipment: ['bodyweight'],
  coachV2: true,
  spec: PLANK_SPEC,
  tracker: {
    id: 'plank', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: plankHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
