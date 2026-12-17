// 운동 카탈로그 항목: pullup
import { COMMON, IDLE_END_MS, deadHangHolding, meanVisibleArms } from '../signals';
import { PULLUP_SPEC } from '../../form/specs/pullup';
import { defineExercise, type ExerciseDef } from './types';

// 사용자 결정: 턱걸이는 팔꿈치 각도로만 판별한다(코·손목·철봉 위치는 보지 않음).
export const PULLUP = defineExercise({
  id: 'pullup',
  label: '턱걸이',
  equipment: ['bodyweight'],
  coachV2: true,
  variants: [{ id: 'overhand' }, { id: 'chinup', label: '친업' }],
  spec: PULLUP_SPEC,
  tracker: {
    id: 'pullup', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, startPose: deadHangHolding,
    rep: { restSide: 'high', enter: 140, turn: 80, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
