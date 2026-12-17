// 운동 카탈로그 항목: shoulderPress
import { CALIBRATE, COMMON, IDLE_END_MS, meanVisibleArms, uprightReady } from '../signals';
import { SHOULDER_PRESS_SPEC } from '../../form/specs/shoulderPress';
import { defineExercise, type ExerciseDef } from './types';

// 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
// 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
export const SHOULDER_PRESS = defineExercise({
  id: 'shoulderPress',
  label: '덤벨 숄더 프레스',
  equipment: ['dumbbell'],
  spec: SHOULDER_PRESS_SPEC,
  tracker: {
    id: 'shoulderPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 덤벨 숄더 프레스: 어깨 높이로 내린 ~90° → 머리 위 ~170°. 'low'라 minBaseline은 상한(130°보다 편 자세는 준비 자세 아님)
    adaptive: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 90, minBaseline: 130, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
