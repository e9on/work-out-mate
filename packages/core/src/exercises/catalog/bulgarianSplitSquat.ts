// 운동 카탈로그 항목: bulgarianSplitSquat
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { BULGARIAN_SPLIT_SQUAT_SPEC } from '../../form/specs/bulgarianSplitSquat';
import { defineExercise, type ExerciseDef } from './types';

export const BULGARIAN_SPLIT_SQUAT = defineExercise({
  id: 'bulgarianSplitSquat',
  label: '불가리안 스플릿 스쿼트',
  labelByEquipment: { dumbbell: '덤벨 불가리안 스플릿 스쿼트', barbell: '바벨 불가리안 스플릿 스쿼트' },
  equipment: ['bodyweight', 'dumbbell', 'barbell'],
  unilateralWith: ['bodyweight', 'dumbbell', 'barbell'],
  spec: BULGARIAN_SPLIT_SQUAT_SPEC,
  tracker: {
    id: 'bulgarianSplitSquat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤.
    // 불가리안 스플릿 스쿼트: 앞무릎 ~170° → ~100°(런지와 같은 값)
    adaptive: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
