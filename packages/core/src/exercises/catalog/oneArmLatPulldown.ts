// 운동 카탈로그 항목: oneArmLatPulldown
import { COMMON, IDLE_END_MS, armAngle, sideHangHolding } from '../signals';
import { ONE_ARM_LAT_PULLDOWN_SPEC } from '../../form/specs/oneArmLatPulldown';
import { defineExercise, type ExerciseDef } from './types';

// 랫풀다운과 같은 고정 임계값 방식. 측면에서 당기는 팔이 카메라 쪽이라 잘 보이는 쪽 팔을 센다.
// 시작 자세는 팔을 위로 뻗어 손잡이를 잡음(한쪽 팔만 보여도 된다)
export const ONE_ARM_LAT_PULLDOWN = defineExercise({
  id: 'oneArmLatPulldown',
  label: '원암 랫풀다운',
  plainName: '원암 랫풀다운',
  category: 'back',
  equipment: ['cable'],
  unilateralWith: ['cable'],
  coachUntrained: true,
  guide: {
    setup: [],
    movement: [
      { text: '올라갈 때는 팔꿈치가 다 펴질 때까지 손잡이를 끝까지 올리시길 바랍니다.', checks: ['topExtension'], refs: ['wolf2025'] },
    ],
    mistakes: [],
  },
  muscles: { primary: [], synergist: [] },
  muscleGap: '한 팔로 하는 랫풀다운의 근육을 잰 논문을 아직 읽지 않았다. 두 팔 랫풀다운 논문은 손잡이와 몸 쓰는 방식이 달라 옮겨 쓰지 않았다.',
  unilateralGuideSentence: '당기는 팔이 카메라를 향하게 앉으시길 바랍니다.',
  unilateralVoice: {
    limb: '팔',
    sentence: (side) => `${side} 팔로 당기고, 당기는 팔이 카메라를 향하게 앉으시길 바랍니다`,
  },
  spec: ONE_ARM_LAT_PULLDOWN_SPEC,
  coach: {
    vocab: ['원암 랫풀다운'],
    evidence: {
      byCheck: {
        topExtension: { text: '위에서 팔꿈치를 다 펴 근육이 늘어난 자세를 지나는 것이 중요합니다', source: 'Wolf 2025' },
      },
    },
    itemActions: {
      torsoSwing: { action: '몸통 반동 없이 당기', terms: ['반동'] },
      topExtension: { action: '위에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
    },
    weightRanges: { cable: { min: 5, max: 50, step: 2.5 } },
  },
  tracker: {
    id: 'oneArmLatPulldown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: sideHangHolding,
    // 임시, 촬영으로 맞출 값: 랫풀다운과 같은 범위(위에서 편 ~165° → 당김 ~70~90°)
    rep: { restSide: 'high', enter: 140, turn: 95, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
