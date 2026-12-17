// 운동 카탈로그 항목: bulgarianSplitSquat
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { BULGARIAN_SPLIT_SQUAT_SPEC } from '../../form/specs/bulgarianSplitSquat';
import { defineExercise, type ExerciseDef } from './types';

export const BULGARIAN_SPLIT_SQUAT = defineExercise({
  id: 'bulgarianSplitSquat',
  label: '불가리안 스플릿 스쿼트',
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
  spec: BULGARIAN_SPLIT_SQUAT_SPEC,
  tracker: {
    id: 'bulgarianSplitSquat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤.
    // 불가리안 스플릿 스쿼트: 앞무릎 ~170° → ~100°(런지와 같은 값)
    adaptive: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
