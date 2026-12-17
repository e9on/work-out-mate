// 운동 카탈로그 항목: squat
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { SQUAT_SPEC } from '../../form/specs/squat';
import { defineExercise, type ExerciseDef } from './types';

export const SQUAT = defineExercise({
  id: 'squat',
  label: '바벨 스쿼트',
  labelByEquipment: { dumbbell: '고블릿 스쿼트', bodyweight: '맨몸 스쿼트' },
  equipment: ['barbell', 'dumbbell', 'bodyweight'],
  legacyEquipment: { withWeight: 'barbell', withoutWeight: 'bodyweight' },
  singleDumbbell: true,
  coachV2: true,
  spec: SQUAT_SPEC,
  tracker: {
    id: 'squat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    adaptive: { restSide: 'high', depth: 60, rebound: 35, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
