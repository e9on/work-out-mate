// 운동 카탈로그 항목: preacherCurl
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, bentReady } from '../signals';
import { PREACHER_CURL_SPEC } from '../../form/specs/preacherCurl';
import { defineExercise, type ExerciseDef } from './types';

// 프리처 컬은 받침대에 몸을 숙이므로 누워 있지만 않으면 준비 자세(bentReady). 카메라 쪽 팔
export const PREACHER_CURL = defineExercise({
  id: 'preacherCurl',
  label: '덤벨 프리처 컬',
  equipment: ['dumbbell'],
  unilateralWith: ['dumbbell'],
  singleDumbbell: true,
  spec: PREACHER_CURL_SPEC,
  tracker: {
    id: 'preacherCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: bentReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 프리처 컬: 덤벨 컬과 같은 값(편 ~170° → ~50°)
    adaptive: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
