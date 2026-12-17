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
  guide: {
    setup: [
      { text: '엉덩이를 접어 몸통을 숙이고 허리는 곧게 편 채 시작하는 것이 기준입니다.', checks: [], refs: ['fenwick2009'] },
    ],
    movement: [
      { text: '팔꿈치를 굽혀 바를 가슴 쪽으로 당기시길 바랍니다.', checks: ['pullHeight'], refs: ['fenwick2009'] },
      { text: '내릴 때는 팔이 다 펴질 때까지 내려 근육이 가장 늘어난 자세를 지나는 것이 기준입니다.', checks: ['bottomExtension'], refs: ['wolf2025'] },
    ],
    mistakes: [
      { text: '숙여서 당기는 로우는 허리 부담이 커서 허리가 둥글게 말리지 않게 특히 신경 쓰시길 바랍니다.', checks: [], refs: ['fenwick2009'] },
    ],
  },
  muscles: {
    primary: [{ name: '등 넓은 근육', refs: ['fenwick2009'] }],
    synergist: [{ name: '허리 근육', refs: ['fenwick2009'] }],
  },
  spec: TBAR_ROW_SPEC,
  tracker: {
    id: 'tbarRow', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: bentReady,
    // 임시, 촬영으로 맞춤: 티바로우(아래 편 ~165° → 당김 ~80~100°)
    rep: { restSide: 'high', enter: 140, turn: 105, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
