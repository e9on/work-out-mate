// 운동 카탈로그 항목: latPulldown
import { COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { LAT_PULLDOWN_SPEC } from '../../form/specs/latPulldown';
import { defineExercise, type ExerciseDef } from './types';

// 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
export const LAT_PULLDOWN = defineExercise({
  id: 'latPulldown',
  label: '랫풀다운',
  equipment: ['cable'],
  coachV2: true,
  spec: LAT_PULLDOWN_SPEC,
  tracker: {
    id: 'latPulldown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: uprightReady,
    // 임시, 촬영으로 맞춤: 랫풀다운(위에서 편 ~165° → 가슴까지 당김 ~70~90°). 턱걸이와 같은 방식
    rep: { restSide: 'high', enter: 140, turn: 95, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
