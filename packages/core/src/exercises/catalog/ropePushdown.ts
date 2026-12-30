// 운동 카탈로그 항목: ropePushdown
import { COMMON, IDLE_END_MS, armImageAngle, uprightReady } from '../signals';
import { ROPE_PUSHDOWN_SPEC } from '../../form/specs/ropePushdown';
import { defineExercise, type ExerciseDef } from './types';

// 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
export const ROPE_PUSHDOWN = defineExercise({
  id: 'ropePushdown',
  label: '로프 트라이셉스 푸시다운',
  plainName: '로프 트라이셉스 푸시다운',
  category: 'arms',
  equipment: ['cable'],
  coachV2: true,
  guide: {
    setup: [
      { text: '몸통을 곧게 세우고 위팔을 몸통 옆에 붙인 채 시작하는 것이 기준입니다.', checks: ['upperArmForward'], refs: ['augustin2025'] },
    ],
    movement: [
      { text: '위팔은 움직이지 말고 팔꿈치를 펴는 움직임만 일어나게 하시길 바랍니다.', checks: ['upperArmForward'], refs: ['augustin2025'] },
      { text: '되돌아 올라올 때는 팔꿈치를 충분히 굽혀 삼두가 늘어나는 위치까지 오시길 바랍니다.', checks: ['stretch'], refs: ['wolf2025', 'pedrosa2026'] },
      { text: '삼두가 가장 늘어난 위치에서 약 1초 멈추는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '되돌아 올라오는 구간은 약 2초에 걸쳐 천천히 하는 것이 기준입니다.', checks: [], refs: ['augustin2025', 'wolf2025'] },
    ],
    mistakes: [
      { text: '몸을 앞으로 숙이거나 무릎을 굽혀 체중으로 누르면 힘이 삼두 대신 다른 부위로 나뉘어 실릴 수 있으므로 그렇게 하지 않으시길 바랍니다.', checks: ['torsoSwing'], refs: ['augustin2025'] },
      { text: '팔꿈치를 양옆으로 벌리며 누르는 것은 반동을 섞는 방식에 해당하므로 하지 않으시길 바랍니다.', checks: [], refs: ['augustin2025'] },
    ],
  },
  muscles: {
    primary: [{ name: '팔 뒤쪽', refs: ['augustin2025', 'maeo2023'] }],
    synergist: [],
  },
  spec: ROPE_PUSHDOWN_SPEC,
  coach: {
    vocab: ['푸시다운', '로프'],
    evidence: {
      // torsoSwing은 C2에 따라 공통 문장(COMMON_BY_CHECK)을 쓴다
      byCheck: {
        stretch: { text: '팔꿈치를 굽힌 쪽, 곧 삼두가 늘어난 쪽에서 하는 반복이 전체 범위 반복과 같은 근성장을 냈습니다', source: 'Wolf 2025' },
        upperArmForward: { text: '연구의 기준 자세는 위팔을 몸통 옆에 붙인 자세입니다', source: 'Augustin 2025' },
      },
    },
    itemActions: {
      torsoSwing: { action: '몸통 반동 없이 누르', terms: ['반동'] },
      upperArmForward: { action: '위팔을 몸통 옆에 붙이', terms: ['위팔'] },
    },
    weightRanges: { cable: { min: 10, max: 45, step: 2.5 } },
  },
  tracker: {
    id: 'ropePushdown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    // 옆에서 찍으니 사진 위 2D 각도로 센다(2026-12-30). 아래 기준은 2D 값이다: 끝까지 편 팔 155~166°, 위로 돌아온 팔 66~111°.
    // turn 155: 150이면 세트 전 로프를 잡고 자리 잡는 동작을 1~2회로 셌다. 영상으로 센 횟수와 맞춰 고름(12/17·12/30 세 세트)
    signal: armImageAngle, startPose: uprightReady,
    rep: { restSide: 'low', enter: 120, turn: 155, exit: 110, ...COMMON },
  } as const satisfies ExerciseDef,
});
