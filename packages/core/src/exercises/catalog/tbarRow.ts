// 운동 카탈로그 항목: tbarRow
import { COMMON, IDLE_END_MS, armAngle, bentReady } from '../signals';
import { TBAR_ROW_SPEC } from '../../form/specs/tbarRow';
import { defineExercise, type ExerciseDef } from './types';

// 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
export const TBAR_ROW = defineExercise({
  id: 'tbarRow',
  label: '티바로우',
  equipment: ['barbell'],
  coachV2: true,
  spec: TBAR_ROW_SPEC,
  tracker: {
    id: 'tbarRow', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: bentReady,
    // 임시, 촬영으로 맞춤: 티바로우(아래 편 ~165° → 당김 ~80~100°)
    rep: { restSide: 'high', enter: 140, turn: 105, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
