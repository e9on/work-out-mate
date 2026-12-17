// 운동 카탈로그 항목: gluteBridge
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, lyingReady } from '../signals';
import { GLUTE_BRIDGE_SPEC } from '../../form/specs/gluteBridge';
import { defineExercise, type ExerciseDef } from './types';

// 글루트 브리지: 바닥에 누운 자세가 준비 자세. 신호는 힙 쓰러스트와 같은 엉덩이 각
export const GLUTE_BRIDGE = defineExercise({
  id: 'gluteBridge',
  label: '글루트 브리지',
  equipment: ['bodyweight'],
  spec: GLUTE_BRIDGE_SPEC,
  tracker: {
    id: 'gluteBridge', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: lyingReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤.
    // 글루트 브리지: 엉덩이 각, 내린 ~135° → 올린 ~175°. 'low'라 minBaseline은 상한
    adaptive: { restSide: 'low', depth: 25, rebound: 15, startDrop: 8, defaultBaseline: 135, minBaseline: 155, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
