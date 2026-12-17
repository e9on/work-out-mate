// 운동 카탈로그 항목: calfRaise
import { CALIBRATE, COMMON, IDLE_END_MS, L_CALF, R_CALF, betterSideAngle, uprightReady } from '../signals';
import { CALF_RAISE_SPEC } from '../../form/specs/calfRaise';
import { defineExercise, type ExerciseDef } from './types';

// 카프 레이즈: 선 자세에서 발목 각도(MediaPipe 발끝 점)
export const CALF_RAISE = defineExercise({
  id: 'calfRaise',
  label: '카프 레이즈',
  labelByEquipment: { dumbbell: '덤벨 카프 레이즈' },
  equipment: ['bodyweight', 'dumbbell'],
  spec: CALF_RAISE_SPEC,
  tracker: {
    id: 'calfRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_CALF, R_CALF), ready: uprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤.
    // 카프 레이즈: 발목 각(무릎-발목-발끝), 내린 ~110°(계단 턱 끝 ~90°) → 든 ~140°. 'low'라 minBaseline은 상한
    adaptive: { restSide: 'low', depth: 20, rebound: 10, startDrop: 5, defaultBaseline: 110, minBaseline: 130, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
