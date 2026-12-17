// 운동 카탈로그 항목: squat
import { CALIBRATE, COMMON, IDLE_END_MS, L_LEG, R_LEG, betterSideAngle, uprightReady } from '../signals';
import { SQUAT_SPEC } from '../../form/specs/squat';
import { defineExercise, type ExerciseDef } from './types';

export const SQUAT = defineExercise({
  id: 'squat',
  label: '바벨 스쿼트',
  labelByEquipment: { dumbbell: '고블릿 스쿼트', bodyweight: '맨몸 스쿼트' },
  equipment: ['barbell', 'dumbbell', 'bodyweight'],
  legacyEquipment: { withWeight: 'barbell', withoutWeight: 'bodyweight' },
  singleDumbbell: true,
  coachV2: true,
  guide: {
    setup: [
      { text: '발뒤꿈치를 어깨너비 정도로 벌리고 발끝은 정면이나 조금 바깥으로 두시길 바랍니다.', checks: [], refs: ['myer2014', 'lorenzetti2018'] },
      { text: '시작 전에 허리의 자연스러운 곡선을 유지하고 배에 단단히 힘을 주시길 바랍니다.', checks: [], refs: ['myer2014'] },
      { text: '머리는 몸통과 일직선으로 두고 시선은 정면이나 약간 위를 보시길 바랍니다.', checks: [], refs: ['myer2014'] },
      { text: '바벨은 목 바로 아래 어깨 뒤쪽 근육 위에 얹고 손목은 곧게 두시길 바랍니다.', checks: [], refs: ['myer2014'], only: { equipment: ['barbell'] } },
    ],
    movement: [
      { text: '엉덩이를 뒤로 빼며 내려가기 시작하고, 옆에서 볼 때 상체 선이 정강이 선과 나란하도록 하는 것이 기준입니다.', checks: ['trunkTibia'], refs: ['myer2014'] },
      { text: '덤벨을 가슴 앞에 들면 상체가 더 곧게 서는 편이라 허벅지 앞쪽 부담이 커집니다.', checks: ['trunkTibia'], refs: ['straub2024'], only: { equipment: ['dumbbell'] } },
      { text: '허벅지 윗면이 적어도 바닥과 평행해질 때까지 앉고, 몸이 허락하는 범위에서 더 깊이 앉으시길 바랍니다.', checks: ['depth'], refs: ['myer2014', 'krauseneto2025', 'plotkin2023'] },
      { text: '내려갈 때는 올라올 때보다 두 배 이상 천천히, 일정한 속도로 내려가시길 바랍니다.', checks: ['descent'], refs: ['myer2014', 'plotkin2023'] },
    ],
    mistakes: [
      { text: '상체를 숙일 때 허리를 굽혀 숙이지 않으시길 바랍니다. 허리를 굽혀 숙이면 허리가 누르는 힘과 밀리는 힘을 덜 견딥니다.', checks: [], refs: ['straub2024'] },
      { text: '무릎이 발끝을 넘지 않게 억지로 막지 않으시길 바랍니다. 막으면 상체가 더 숙여져 엉덩이와 허리 부담이 커집니다.', checks: [], refs: ['myer2014'] },
      { text: '뒤꿈치가 바닥에서 뜨지 않게 하시길 바랍니다. 발 전체로 바닥을 누르고 체중은 뒤꿈치와 발 바깥쪽에 두는 것이 기준입니다.', checks: ['heel'], refs: ['myer2014'] },
      { text: '바닥으로 툭 떨어지듯 빠르게 내려가지 않으시길 바랍니다.', checks: ['descent'], refs: ['myer2014'] },
    ],
  },
  muscles: {
    primary: [
      { name: '허벅지 앞', refs: ['plotkin2023'] },
      { name: '엉덩이', refs: ['plotkin2023', 'krauseneto2025'] },
    ],
    synergist: [{ name: '허벅지 안쪽', refs: ['plotkin2023'] }],
  },
  spec: SQUAT_SPEC,
  tracker: {
    id: 'squat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady,
    adaptive: { restSide: 'high', depth: 60, rebound: 35, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
