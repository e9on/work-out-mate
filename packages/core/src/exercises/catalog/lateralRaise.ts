// 운동 카탈로그 항목: lateralRaise
import { CALIBRATE, COMMON, IDLE_END_MS, L_RAISE, R_RAISE, meanVisible, uprightReady } from '../signals';
import { LATERAL_RAISE_SPEC } from '../../form/specs/lateralRaise';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const LATERAL_RAISE = defineExercise({
  id: 'lateralRaise',
  label: '사이드 레터럴 레이즈',
  equipment: ['dumbbell'],
  coachV2: true,
  spec: LATERAL_RAISE_SPEC,
  tracker: {
    id: 'lateralRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => meanVisible(f, L_RAISE, R_RAISE), ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 레터럴 레이즈: 엉덩이-어깨-팔꿈치 각도. 내린 ~15° → 든 ~90°
    adaptive: { restSide: 'low', depth: 40, rebound: 25, startDrop: 10, defaultBaseline: 15, minBaseline: 40, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
