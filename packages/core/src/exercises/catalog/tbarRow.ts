// 운동 카탈로그 항목: tbarRow
import { COMMON, IDLE_END_MS, armAngle, bentReady } from '../signals';
import { TBAR_ROW_SPEC } from '../../form/specs/tbarRow';
import { defineExercise, type ExerciseDef } from './types';

// 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
export const TBAR_ROW = defineExercise({
  id: 'tbarRow',
  label: '티바로우',
  plainName: '티바로우',
  category: 'back',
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
  coach: {
    vocab: ['티바로우', '티바'],
    evidence: {
      byCheck: {
        bottomExtension: { text: '다른 상체 운동에서 근육이 늘어난 자세를 지나는 것이 근성장에 중요했고, 같은 원리로 아래에서 팔을 다 폅니다', source: 'Wolf 2025' },
        torsoChange: { text: '허리를 곧게 두라고 해도 허리가 굽기 쉬워, 이 운동은 허리 부담이 큰 편입니다', source: 'Fenwick 2009' },
      },
    },
    itemActions: {
      bottomExtension: { action: '아래에서 팔을 끝까지 펴', terms: ['끝까지 펴'] },
      torsoChange: { action: '몸통 각도를 고정하', terms: ['몸통 각도'] },
    },
    weightRanges: { barbell: { min: 10, max: 80, step: 5 } },
  },
  tracker: {
    id: 'tbarRow', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: bentReady,
    // 촬영(2026-12-22): 아래 편 160° 넘게 → 당김 80~95°인데, 운동 중 3D 각도는 84~104°로 나와 105°는 자주 못 넘었다
    rep: { restSide: 'high', enter: 140, turn: 120, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
