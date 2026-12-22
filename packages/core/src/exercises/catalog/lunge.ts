// 운동 카탈로그 항목: lunge
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { LUNGE_SPEC } from '../../form/specs/lunge';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const LUNGE = defineExercise({
  id: 'lunge',
  label: '런지',
  plainName: '런지',
  category: 'legs',
  labelByEquipment: { dumbbell: '덤벨 런지', barbell: '바벨 런지' },
  equipment: ['bodyweight', 'dumbbell', 'barbell'],
  unilateralWith: ['bodyweight', 'dumbbell', 'barbell'],
  coachV2: true,
  guide: {
    setup: [
      { text: '두 발은 한 줄에 두지 말고 골반 너비만큼 옆으로 벌려 서시길 바랍니다. 발을 한 줄에 가깝게 두면 좌우로 더 흔들렸습니다.', checks: [], refs: ['marchetti2018'] },
      { text: '상체는 곧게 세우거나 조금만 앞으로 기울인 채 시작하는 것이 기준입니다.', checks: ['torsoLean'], refs: ['song2023', 'escamilla2022'] },
      { text: '덤벨은 양손에 하나씩 드는 것이 기준입니다.', checks: [], refs: ['escamilla2025'], only: { equipment: ['dumbbell'] } },
    ],
    movement: [
      { text: '앞으로 다리 길이 정도 크게 내딛어, 가장 낮은 자세에서 앞 정강이가 거의 수직이 되게 하시길 바랍니다.', checks: ['shortStep'], refs: ['escamilla2025', 'song2023'] },
      { text: '앞 허벅지가 바닥과 평행해지고 뒷무릎이 바닥에 닿을 듯할 때까지 내려가시길 바랍니다.', checks: ['depth', 'backKnee'], refs: ['escamilla2025', 'song2023'] },
      { text: '앞으로 내딛었다가 앞다리로 밀어 제자리로 돌아오면, 발을 고정한 채 할 때보다 올라올 때 엉덩이 근육이 더 많이 쓰였습니다.', checks: [], refs: ['escamilla2025'] },
      { text: '내려가는 데 약 2초를 들여 천천히 내려가는 것이 기준입니다.', checks: [], refs: ['song2023'] },
    ],
    mistakes: [
      { text: '보폭을 너무 짧게 하지 않으시길 바랍니다. 보폭이 짧으면 엉덩이와 허벅지 뒤 근육이 덜 쓰입니다.', checks: ['shortStep'], refs: ['escamilla2025', 'song2023'] },
      { text: '얕게만 굽혔다 펴지 않으시길 바랍니다. 스쿼트에서는 깊이 앉을수록 엉덩이 근육이 더 컸습니다.', checks: ['depth'], refs: ['krauseneto2025'] },
      { text: '무릎 앞쪽이 아프다면 무리해서 깊이 내려가지 않으시길 바랍니다. 무릎을 많이 굽힐수록 무릎뼈 관절을 누르는 힘이 커졌습니다.', checks: [], refs: ['escamilla2022'] },
    ],
  },
  muscles: {
    primary: [
      { name: '허벅지 앞', refs: ['escamilla2025'] },
      { name: '엉덩이', refs: ['escamilla2025', 'marchetti2018'] },
    ],
    synergist: [
      { name: '허벅지 안쪽', refs: ['escamilla2025'] },
      { name: '엉덩이 옆', refs: ['escamilla2025'] },
    ],
  },
  unilateralGuideSentence: '한쪽씩 하며, 하는 쪽 다리가 카메라를 향하게 서시길 바랍니다.',
  unilateralVoice: { limb: '다리' },
  spec: LUNGE_SPEC,
  coach: {
    vocab: ['런지', '보폭', '뒷무릎', '앞무릎', '앉'],
    evidence: {
      byCheck: {
        shortStep: { text: '보폭을 다리 길이 정도로 하면 짧은 보폭보다 엉덩이 근육과 허벅지 뒤 근육이 더 많이 쓰였습니다', source: 'Escamilla 2025, Song 2023' },
        backKnee: { text: '뒷무릎은 바닥 가까이까지 내리는 것이 기준입니다', source: '종합 보고서 3-8 ①' },
        depth: { text: '보폭이 긴 런지에서는 앞무릎을 거의 직각까지 굽혔습니다', source: 'Escamilla 2025, Song 2023' },
        torsoLean: { text: '몸통을 앞으로 조금 더 숙이면 엉덩이 근육이 더 많이 쓰였습니다', source: 'Aygun-Polat 2025' },
      },
    },
    itemActions: {
      depth: { action: '더 깊이 내려가', terms: ['깊이'] },
      shortStep: { action: '보폭을 더 넓히', terms: ['보폭'] },
      backKnee: { action: '뒷무릎을 바닥 가까이까지 내리', terms: ['뒷무릎'] },
    },
    weightRanges: {
      bodyweight: { min: 8, max: 48, step: 4, optional: 0.4 }, // 옛 기록(도구 칸 없음): 덤벨 두 개 합
      dumbbell: { min: 8, max: 48, step: 4 },
      barbell: { min: 20, max: 80, step: 5 },
    },
  },
  tracker: {
    id: 'lunge', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 런지: 앞무릎 ~170° → ~95°
    adaptive: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
