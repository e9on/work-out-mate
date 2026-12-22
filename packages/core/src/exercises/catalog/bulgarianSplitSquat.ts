// 운동 카탈로그 항목: bulgarianSplitSquat
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { BULGARIAN_SPLIT_SQUAT_SPEC } from '../../form/specs/bulgarianSplitSquat';
import { defineExercise, type ExerciseDef } from './types';

export const BULGARIAN_SPLIT_SQUAT = defineExercise({
  id: 'bulgarianSplitSquat',
  label: '불가리안 스플릿 스쿼트',
  plainName: '불가리안 스플릿 스쿼트',
  category: 'legs',
  labelByEquipment: { dumbbell: '덤벨 불가리안 스플릿 스쿼트', barbell: '바벨 불가리안 스플릿 스쿼트' },
  equipment: ['bodyweight', 'dumbbell', 'barbell'],
  unilateralWith: ['bodyweight', 'dumbbell', 'barbell'],
  guide: {
    setup: [
      { text: '뒷발은 등 뒤 벤치 위에 발등을 얹어 두고, 벤치 높이는 정강이 길이 정도로 맞추는 것이 기준입니다.', checks: [], refs: ['aygunpolat2025', 'wang2026'] },
      { text: '앞발은 벤치에서 다리 길이 정도 떨어진 곳에 두는 것이 기준입니다.', checks: ['shortStep'], refs: ['arakawa2025'] },
    ],
    movement: [
      { text: '앞 허벅지가 바닥과 평행해지고 뒷무릎이 바닥에 닿을 듯할 때까지 내려가시길 바랍니다.', checks: ['depth', 'backKnee'], refs: ['aygunpolat2025', 'wang2026'] },
      { text: '엉덩이와 허벅지 뒤 근육을 더 쓰고 싶다면 상체를 앞으로 약 40° 기울인 채 내려가시길 바랍니다.', checks: ['torsoLean'], refs: ['aygunpolat2025', 'arakawa2025'] },
      { text: '내려가는 데 약 2초를 들여 천천히 내려가는 것이 기준입니다.', checks: [], refs: ['wang2026', 'arakawa2025'] },
    ],
    mistakes: [
      { text: '앞발을 벤치에 너무 가깝게 두지 않으시길 바랍니다. 앞발이 벤치에 가까우면 앞다리 엉덩이 근육 부담이 작아집니다.', checks: ['shortStep'], refs: ['arakawa2025'] },
    ],
  },
  muscles: {
    primary: [{ name: '허벅지 앞', refs: ['aygunpolat2025', 'wang2026'] }],
    synergist: [
      { name: '허리 근육', refs: ['aygunpolat2025'] },
      { name: '허벅지 뒤', refs: ['aygunpolat2025'] },
      { name: '엉덩이', refs: ['aygunpolat2025'] },
    ],
  },
  unilateralGuideSentence: '한쪽씩 하며, 하는 쪽 다리가 카메라를 향하게 서시길 바랍니다.',
  unilateralVoice: { limb: '다리' },
  spec: BULGARIAN_SPLIT_SQUAT_SPEC,
  coach: {
    // 불가리안은 런지와 같은 항목(보폭·뒷무릎·앞무릎)을 보고 런지처럼 "앉듯이" 내려가며, 이름에 '스쿼트'가 들어 있다
    vocab: ['불가리안', '스쿼트', '보폭', '뒷무릎', '앞무릎', '앉'],
    evidence: {
      byCheck: {
        depth: { text: '뒷무릎이 바닥에 닿을 때까지 내려가면 앞무릎이 직각에 가깝게 굽습니다', source: 'Aygun-Polat 2025, Song 2023' },
        shortStep: { text: '앞 정강이가 거의 수직에 가깝도록 앞발을 멀리 두는 것이 기준입니다', source: 'Escamilla 2025, Escamilla 2022(런지 값을 빌림)' },
        backKnee: { text: '연구에서는 뒷무릎이 바닥에 닿을 때까지 내려갔습니다', source: 'Aygun-Polat 2025' },
        torsoLean: { text: '몸통을 앞으로 숙이면 엉덩이와 허벅지 뒤 근육을 더 쓰므로, 숙이는 정도는 목표에 따라 고르면 됩니다', source: 'Aygun-Polat 2025' },
      },
    },
    itemActions: {
      depth: { action: '더 깊이 내려가', terms: ['깊이'] },
      shortStep: { action: '보폭을 더 넓히', terms: ['보폭'] },
      backKnee: { action: '뒷무릎을 바닥 가까이까지 내리', terms: ['뒷무릎'] },
    },
    weightRanges: {
      dumbbell: { min: 8, max: 48, step: 4 },
      barbell: { min: 20, max: 80, step: 5 },
    },
  },
  camera: { extraCheck: '균형을 잃기 쉬우니 가벼운 무게부터 시작하시길 바랍니다.' },
  tracker: {
    id: 'bulgarianSplitSquat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤.
    // 불가리안 스플릿 스쿼트: 앞무릎 ~170° → ~100°(런지와 같은 값)
    adaptive: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
