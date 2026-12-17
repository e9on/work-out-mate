// 운동 카탈로그 항목: overheadTricepsExtension
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { OVERHEAD_TRICEPS_EXTENSION_SPEC } from '../../form/specs/overheadTricepsExtension';
import { defineExercise, type ExerciseDef } from './types';

// 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
// 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
export const OVERHEAD_TRICEPS_EXTENSION = defineExercise({
  id: 'overheadTricepsExtension',
  label: '덤벨 오버헤드 트라이셉스 익스텐션',
  equipment: ['dumbbell'],
  singleDumbbell: true,
  safety: { note: '덤벨이 머리 뒤로 지나갑니다. 실패 지점까지 하지 않아야 합니다.' },
  spec: OVERHEAD_TRICEPS_EXTENSION_SPEC,
  tracker: {
    id: 'overheadTricepsExtension', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 오버헤드 트라이셉스 익스텐션: 머리 위로 편 ~170° → 머리 뒤로 내린 ~80°
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
