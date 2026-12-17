// 운동 카탈로그 항목: invertedRow
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, notUprightReady } from '../signals';
import { INVERTED_ROW_SPEC } from '../../form/specs/invertedRow';
import { defineExercise, type ExerciseDef } from './types';

// 인버티드 로우는 비스듬히 누워, 인클라인 덤벨 프레스는 기운 벤치에 기대어 하므로 서 있지만 않으면 준비 자세(측면이라 잘 보이는 쪽 팔)
export const INVERTED_ROW = defineExercise({
  id: 'invertedRow',
  label: '인버티드 로우',
  equipment: ['bodyweight'],
  safety: { note: '튼튼한 바나 받침을 써야 합니다. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인해야 합니다.' },
  spec: INVERTED_ROW_SPEC,
  tracker: {
    id: 'invertedRow', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 인버티드 로우: 편 ~165° → 당긴 ~80°(원암 로우와 같은 값)
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
