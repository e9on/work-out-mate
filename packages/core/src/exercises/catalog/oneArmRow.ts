// 운동 카탈로그 항목: oneArmRow
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, notUprightReady } from '../signals';
import { ONE_ARM_ROW_SPEC } from '../../form/specs/oneArmRow';
import { defineExercise, type ExerciseDef } from './types';

// 원암 로우는 벤치에 손·무릎을 짚어 몸통이 거의 가로라 서 있지만 않으면 준비 자세(notUprightReady). 측면이라 잘 보이는 쪽 팔
export const ONE_ARM_ROW = defineExercise({
  id: 'oneArmRow',
  label: '원암 덤벨 로우',
  equipment: ['dumbbell'],
  unilateralWith: ['dumbbell'],
  singleDumbbell: true,
  spec: ONE_ARM_ROW_SPEC,
  tracker: {
    id: 'oneArmRow', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 원암 덤벨 로우: 팔꿈치, 아래로 편 ~165° → 당긴 ~80°(티바로우와 같은 범위)
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
