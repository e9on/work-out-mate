// 운동 카탈로그 항목: hammerCurl
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { HAMMER_CURL_SPEC } from '../../form/specs/curl';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const HAMMER_CURL = defineExercise({
  id: 'hammerCurl',
  label: '해머 컬',
  plainName: '해머 컬',
  category: 'arms',
  equipment: ['dumbbell'],
  unilateralWith: ['dumbbell'],
  coachV2: true,
  variants: [{ id: 'standard' }, { id: 'alternating', label: '얼터네이트 해머 컬' }],
  guide: {
    setup: [
      { text: '발을 어깨너비나 엉덩이 너비로 벌리고 무릎을 살짝 굽혀 서는 것이 기준입니다.', checks: [], refs: ['augustin2025'] },
      { text: '엄지가 위를 향하도록 손바닥을 몸 쪽으로 마주 보게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['coratella2023', 'chen2026'] },
      { text: '엄지가 위를 향하게 쥐면 손바닥이나 손등이 위를 향할 때보다 팔꿈치를 굽히는 힘이 크게 나왔습니다.', checks: [], refs: ['chen2026'] },
    ],
    movement: [
      { text: '팔꿈치가 펴진 쪽 구간까지 내려야 팔꿈치 쪽 위팔 근육이 더 컸으므로 아래에서 팔꿈치를 거의 끝까지 펴시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023', 'augustin2025'] },
      { text: '위에서는 팔꿈치를 끝까지 굽히는 것이 기준입니다.', checks: ['topFlexion'], refs: ['augustin2025'] },
      { text: '위팔은 몸통 옆에 둔 채 팔꿈치만 움직이는 것이 기준입니다.', checks: ['upperArmDrift'], refs: ['coratella2023', 'augustin2025'], only: { variant: ['standard'] } },
      { text: '내릴 때는 약 2초에 걸쳐 천천히 내리는 것이 기준입니다.', checks: ['descent'], refs: ['augustin2025', 'coratella2023', 'wolf2025'] },
    ],
    mistakes: [
      { text: '반동을 쓰면 힘이 팔 대신 다른 부위로 나뉘어 실릴 수 있으므로 몸통을 뒤로 젖히거나 무릎을 펴며 들어 올리지 않으시길 바랍니다.', checks: ['torsoSwing'], refs: ['augustin2025', 'coratella2023', 'marcolin2018'] },
      { text: '어깨를 으쓱하거나 목을 젖히는 것은 바른 자세 기준에서 벗어나므로 하지 않으시길 바랍니다.', checks: [], refs: ['augustin2025', 'coratella2023'] },
      { text: '팔꿈치를 굽힌 쪽 절반만 반복하면 펴진 쪽 구간을 반복할 때보다 근육이 덜 컸으므로 위쪽에서만 짧게 반복하지 않으시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023'] },
    ],
  },
  muscles: {
    primary: [
      { name: '팔 앞쪽', refs: ['uysal2026', 'coratella2023'] },
      { name: '아래팔', refs: ['uysal2026', 'coratella2023'] },
    ],
    synergist: [],
  },
  unilateralVoice: { limb: '팔' },
  spec: HAMMER_CURL_SPEC,
  coach: {
    vocab: ['해머 컬', '앉'],
    evidence: {
      byCheck: {
        bottomExtension: { text: '이 운동만 따로 잰 연구는 없어, 아래에서 팔꿈치를 끝까지 펴는 구간이 이두 성장에 유리했던 근거를 옮겨 씁니다', source: 'Sato 2021, Pedrosa 2023(덤벨 컬 근거를 옮겨 씀)' },
      },
    },
    weightRanges: { dumbbell: { min: 8, max: 36, step: 4 } }, // T4 수정 1회차: 한 손 4~18kg
  },
  tracker: {
    id: 'hammerCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    adaptive: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
