// 운동 카탈로그 항목: hipThrust
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, notUprightReady } from '../signals';
import { HIP_THRUST_SPEC } from '../../form/specs/hipThrust';
import { defineExercise, type ExerciseDef } from './types';

// 힙 쓰러스트는 등 윗부분을 벤치에 기대고 엉덩이를 내린 자세에서 시작한다. 몸통이 낮아(가로에 가까울 수 있음)
// 20° 하한(bentReady)은 바른 자세를 거를 수 있어, 서 있지만 않으면 준비 자세로 본다(임시, 촬영으로 확인할 값)
export const HIP_THRUST = defineExercise({
  id: 'hipThrust',
  label: '바벨 힙 쓰러스트',
  labelByEquipment: { dumbbell: '덤벨 힙 쓰러스트' },
  equipment: ['barbell', 'dumbbell'],
  singleDumbbell: true,
  spec: HIP_THRUST_SPEC,
  tracker: {
    id: 'hipThrust', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: notUprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤.
    // 힙 쓰러스트: 엉덩이 각(어깨-엉덩이-무릎), 내린 ~100° → 올린 ~175°. 'low'라 minBaseline은 상한(140°보다 편 자세는 준비 자세 아님)
    adaptive: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 100, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
