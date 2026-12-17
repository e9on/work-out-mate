// 운동 카탈로그 항목: nordicCurl
import { CALIBRATE, COMMON, IDLE_END_MS, thighTiltWorld, uprightReady } from '../signals';
import { defineExercise, type ExerciseDef } from './types';

// 노르딕 햄스트링 컬: 무릎 꿇고 몸통을 세운 자세가 준비 자세. 신호는 허벅지 기울기(world)
export const NORDIC_CURL = defineExercise({
  id: 'nordicCurl',
  tracker: {
    id: 'nordicCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: thighTiltWorld, ready: uprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤.
    // 노르딕 햄스트링 컬: 허벅지가 수직과 이루는 각, 무릎 꿇고 선 ~5° → 내려간 ~70°. 처음엔 짧은 범위라 depth를 작게. 'low'라 minBaseline은 상한
    adaptive: { restSide: 'low', depth: 25, rebound: 12, startDrop: 6, defaultBaseline: 5, minBaseline: 30, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
