// 운동 카탈로그 항목: inclineDumbbellPress
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, notUprightReady } from '../signals';
import { INCLINE_DUMBBELL_PRESS_SPEC } from '../../form/specs/inclineDumbbellPress';
import { defineExercise, type ExerciseDef } from './types';

// 인버티드 로우는 비스듬히 누워, 인클라인 덤벨 프레스는 기운 벤치에 기대어 하므로 서 있지만 않으면 준비 자세(측면이라 잘 보이는 쪽 팔)
export const INCLINE_DUMBBELL_PRESS = defineExercise({
  id: 'inclineDumbbellPress',
  label: '인클라인 덤벨 프레스',
  equipment: ['dumbbell'],
  spec: INCLINE_DUMBBELL_PRESS_SPEC,
  tracker: {
    id: 'inclineDumbbellPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 인클라인 덤벨 프레스: 덤벨 벤치프레스와 같은 값
    adaptive: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
