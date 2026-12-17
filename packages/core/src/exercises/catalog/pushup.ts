// 운동 카탈로그 항목: pushup
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, lyingReady, notUprightReady } from '../signals';
import { PUSHUP_SPEC } from '../../form/specs/pushup';
import { defineExercise, type ExerciseDef } from './types';

export const PUSHUP = defineExercise({
  id: 'pushup',
  label: '푸시업',
  equipment: ['bodyweight'],
  coachV2: true,
  variants: [{ id: 'standard' }, { id: 'incline', label: '인클라인 푸시업' }],
  spec: PUSHUP_SPEC,
  tracker: {
    id: 'pushup', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: lyingReady,
    adaptive: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
  // 방식별 정의 덮어쓰기(exerciseDefFor가 tracker 위에 얹는다).
  // 인클라인 푸시업은 손을 높은 곳에 짚어 몸통이 기울므로(lyingReady의 35°를 넘을 수 있음) 서 있지만 않으면,
  // 곧 몸통이 수평에서 70° 이하(notUprightReady, NOT_UPRIGHT_MAX_DEG)면 준비 자세다.
  // 반복 설정(tracker.adaptive)은 팔꿈치 각도 범위가 같아 그대로 쓴다(임시, 촬영으로 확인할 값)
  variantTrackers: { incline: { ready: notUprightReady } },
});
