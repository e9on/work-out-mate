// 운동 카탈로그 항목: ropePushdown
import { COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { ROPE_PUSHDOWN_SPEC } from '../../form/specs/ropePushdown';
import { defineExercise, type ExerciseDef } from './types';

// 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
export const ROPE_PUSHDOWN = defineExercise({
  id: 'ropePushdown',
  label: '로프 트라이셉스 푸시다운',
  equipment: ['cable'],
  coachV2: true,
  spec: ROPE_PUSHDOWN_SPEC,
  tracker: {
    id: 'ropePushdown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: uprightReady,
    // 임시, 촬영으로 맞춤: 로프 푸시다운(위에서 굽힌 자세 ~60~100° → 아래 편 ~165°, 윗자세가 90~100°여도 복귀를 잡도록 exit 105)
    rep: { restSide: 'low', enter: 115, turn: 150, exit: 105, ...COMMON },
  } as const satisfies ExerciseDef,
});
