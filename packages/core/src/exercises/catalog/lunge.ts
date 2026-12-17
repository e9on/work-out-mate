// 운동 카탈로그 항목: lunge
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const LUNGE = defineExercise({
  id: 'lunge',
  tracker: {
    id: 'lunge', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 런지: 앞무릎 ~170° → ~95°
    adaptive: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
