// 운동 카탈로그 항목: romanianDeadlift
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, uprightReady } from '../signals';
import { ROMANIAN_DEADLIFT_SPEC } from '../../form/specs/deadlifts';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const ROMANIAN_DEADLIFT = defineExercise({
  id: 'romanianDeadlift',
  label: '바벨 루마니안 데드리프트',
  plainName: '루마니안 데드리프트',
  category: 'legs',
  labelByEquipment: { dumbbell: '덤벨 루마니안 데드리프트' },
  equipment: ['barbell', 'dumbbell'],
  coachV2: true,
  guide: {
    setup: [
      { text: '발은 엉덩이 너비로 벌리고 무릎을 살짝 굽힌 채 서시길 바랍니다.', checks: [], refs: ['coratella2022', 'lee2018'] },
      { text: '바는 어깨너비로 잡는 것이 기준입니다.', checks: [], refs: ['coratella2022'], only: { equipment: ['barbell'] } },
      { text: '어깨를 뒤로, 아래로 당긴 채 시작하시길 바랍니다.', checks: [], refs: ['coratella2022'] },
    ],
    movement: [
      { text: '허리를 곧게 편 채 엉덩이를 뒤로 접으며 상체를 숙이시길 바랍니다.', checks: [], refs: ['coratella2022'] },
      { text: '바가 무릎 아래로 내려갈 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['crawford2023', 'coratella2022'] },
      { text: '바(덤벨)를 다리에 붙여 오르내리시길 바랍니다.', checks: ['barDistance'], refs: ['shoji2025'] },
      { text: '내리는 데 약 4~6초를 들이는 것이 연구의 기준입니다.', checks: ['descent'], refs: ['crawford2025', 'crawford2023'] },
    ],
    mistakes: [
      { text: '무릎을 많이 굽혀 내려가면 일반 데드리프트에 가까워져 허벅지 앞 근육이 더 쓰입니다.', checks: ['kneeBend'], refs: ['lee2018'] },
      { text: '맨 위에서 엉덩이와 무릎을 다 펴지 않은 채 다음 반복을 시작하지 않으시길 바랍니다.', checks: ['lockout'], refs: ['coratella2022', 'crawford2023'] },
    ],
  },
  muscles: {
    primary: [
      { name: '허벅지 뒤', refs: ['crawford2025', 'martinfuentes2020', 'coratella2022'] },
      { name: '엉덩이', refs: ['coratella2022'] },
    ],
    synergist: [{ name: '허리 근육', refs: ['coratella2022'] }],
  },
  spec: ROMANIAN_DEADLIFT_SPEC,
  coach: {
    vocab: ['루마니안', '데드리프트', '엉덩이로 접', '앉'],
    evidence: {
      byCheck: {
        kneeBend: { text: '이 운동은 무릎을 살짝 굽힌 채 고정하고 엉덩이로 접는 운동입니다', source: 'Lee 2018' },
        depth: { text: '최소 무릎 아래까지 내리는 방식으로 허벅지 뒤 근육이 커졌습니다', source: 'Crawford 2025' },
        barDistance: { text: '바를 다리에 붙여 내리는 것이 기준입니다', source: 'Crawford 2025' },
        descent: { text: '연구에서는 바를 천천히 통제하며 내리는 방식으로 훈련했습니다', source: 'Crawford 2025' },
      },
      byEquipment: {
        dumbbell: {
          barDistance: '무게를 다리에 붙여 내리는 것이 기준입니다',
          descent: '연구에서는 무게를 천천히 통제하며 내리는 방식으로 훈련했습니다',
        },
      },
    },
    itemActions: {
      kneeBend: { action: '무릎을 살짝만 굽힌 채 고정하', terms: ['무릎'] },
      depth: { action: '무릎 아래까지 내리', terms: ['무릎 아래'] },
      lockout: { action: '맨 위에서 엉덩이를 끝까지 펴', terms: ['끝까지 펴'] },
    },
    itemNames: {
      lockout: '위에서 엉덩이 덜 폄',
    },
    weightRanges: {
      barbell: { min: 30, max: 140, step: 5 },
      dumbbell: { min: 12, max: 60, step: 4 },
    },
  },
  tracker: {
    id: 'romanianDeadlift', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // RDL: 어깨-엉덩이-무릎(엉덩이 각) 선 ~175° → 숙인 ~90~110°
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 172, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
