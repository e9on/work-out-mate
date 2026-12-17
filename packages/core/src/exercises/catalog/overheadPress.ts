// 운동 카탈로그 항목: overheadPress
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { OVERHEAD_PRESS_SPEC } from '../../form/specs/overheadPress';
import { defineExercise, type ExerciseDef } from './types';

// 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
// 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
export const OVERHEAD_PRESS = defineExercise({
  id: 'overheadPress',
  label: '바벨 오버헤드 프레스',
  equipment: ['barbell'],
  spec: OVERHEAD_PRESS_SPEC,
  tracker: {
    id: 'overheadPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 바벨 오버헤드 프레스: 바를 쇄골 앞에 둔 ~70° → 머리 위 ~170°
    adaptive: { restSide: 'low', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 75, minBaseline: 120, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
