// 운동 카탈로그 항목: oneArmRow
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, notUprightReady } from '../signals';
import { ONE_ARM_ROW_SPEC } from '../../form/specs/oneArmRow';
import { defineExercise, type ExerciseDef } from './types';

// 원암 로우는 벤치에 손·무릎을 짚어 몸통이 거의 가로라 서 있지만 않으면 준비 자세(notUprightReady). 측면이라 잘 보이는 쪽 팔
export const ONE_ARM_ROW = defineExercise({
  id: 'oneArmRow',
  label: '원암 덤벨 로우',
  plainName: '원암 덤벨 로우',
  category: 'back',
  equipment: ['dumbbell'],
  unilateralWith: ['dumbbell'],
  singleDumbbell: true,
  guide: {
    setup: [],
    movement: [
      { text: '팔꿈치를 굽혀 덤벨을 몸통 쪽으로 곧게 뒤로 당기시길 바랍니다.', checks: ['pullHeight'], refs: ['fenwick2009'] },
      { text: '당길 때는 힘차게 올리려고 하는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '덤벨은 약 2초에 걸쳐 팔이 다 펴질 때까지 내리는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '팔이 다 펴진 자세에서 잠깐 멈췄다가 다시 당기는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
    ],
    mistakes: [
      { text: '당길 때 몸통을 비틀어 열지 않으시길 바랍니다.', checks: ['torsoChange'], refs: ['fenwick2009'] },
    ],
  },
  muscles: {
    primary: [{ name: '등 가운데', refs: ['ekstrom2003'] }],
    synergist: [
      { name: '승모근 윗부분', refs: ['ekstrom2003'] },
      { name: '승모근 아랫부분', refs: ['ekstrom2003'] },
    ],
  },
  unilateralGuideSentence: '당기는 팔이 카메라를 향하게 서시길 바랍니다.',
  unilateralVoice: {
    limb: '팔',
    // 원암 로우는 잘 보이는 쪽 팔로 반복을 세므로 당기는 팔이 카메라 쪽에 오게 한다
    sentence: (side) => `${side} 팔로 당기고, 당기는 팔이 카메라를 향하게 서시길 바랍니다`,
  },
  spec: ONE_ARM_ROW_SPEC,
  coach: {
    // '로우'는 '티바로우' 안에 들어 있어 원암 로우 낱말로 두지 않는다(티바로우 답이 걸린다).
    vocab: ['원암'],
    evidence: {
      byCheck: {
        pullHeight: { text: '팔꿈치를 충분히 굽혀 덤벨을 몸 쪽으로 끝까지 당기는 것이 기준입니다', source: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명' },
        torsoChange: { text: '몸을 벤치에 받치고 하므로 당기는 동안 몸통은 거의 그대로여야 합니다', source: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명' },
      },
    },
    itemActions: {
      torsoChange: { action: '몸통을 그대로 두고 당기', terms: ['몸통'] },
    },
    weightRanges: { dumbbell: { min: 8, max: 50, step: 2 } }, // 덤벨 하나
  },
  tracker: {
    id: 'oneArmRow', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 원암 덤벨 로우: 팔꿈치, 아래로 편 ~165° → 당긴 ~80°(티바로우와 같은 범위)
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
