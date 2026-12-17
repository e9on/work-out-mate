// 운동 카탈로그 항목: dumbbellFly
import { CALIBRATE, COMMON, IDLE_END_MS, L_FLY, R_FLY, lyingReady, meanVisible } from '../signals';
import { DUMBBELL_FLY_SPEC } from '../../form/specs/dumbbellFly';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const DUMBBELL_FLY = defineExercise({
  id: 'dumbbellFly',
  label: '덤벨 플라이',
  equipment: ['dumbbell'],
  coachV2: true,
  spec: DUMBBELL_FLY_SPEC,
  tracker: {
    id: 'dumbbellFly', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => meanVisible(f, L_FLY, R_FLY), ready: lyingReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 플라이: 반대쪽 어깨-어깨-팔꿈치 각도. 위에서 모은 ~90° → 벌린 ~165°
    adaptive: { restSide: 'low', depth: 45, rebound: 25, startDrop: 10, defaultBaseline: 90, minBaseline: 120, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
