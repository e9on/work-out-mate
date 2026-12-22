// 운동 카탈로그 항목: sidePlank
import { HOLD_CFG, IDLE_END_MS, sidePlankHolding } from '../signals';
import { SIDE_PLANK_SPEC } from '../../form/specs/sidePlank';
import { defineExercise, type ExerciseDef } from './types';

// 사이드 플랭크: 버티기(플랭크와 같은 방식, 한쪽씩). 정면 촬영
export const SIDE_PLANK = defineExercise({
  id: 'sidePlank',
  label: '사이드 플랭크',
  plainName: '사이드 플랭크',
  category: 'core',
  equipment: ['bodyweight'],
  unilateralWith: ['bodyweight'],
  guide: {
    setup: [
      { text: '옆으로 누워 아래쪽 팔꿈치를 직각으로 굽혀 어깨 바로 아래에 두시길 바랍니다.', checks: [], refs: ['kawama2022', 'turner2026', 'park2024'] },
      { text: '다리는 곧게 펴서 두 발을 포개는 것이 기준입니다.', checks: [], refs: ['turner2026'] },
    ],
    movement: [
      { text: '어깨·엉덩이·발목이 일직선이 되도록 엉덩이를 들어 버티시길 바랍니다.', checks: ['hipLine'], refs: ['kawama2022', 'park2024', 'turner2026'] },
      { text: '버티는 동안 숨을 끝까지 내쉬면 배 근육이 더 많이 쓰였습니다.', checks: [], refs: ['olivalozano2020'] },
    ],
    mistakes: [
      { text: '엉덩이가 바닥 쪽으로 처지거나 위로 들리면 일직선 기준에서 벗어난 것이므로 그 전에 쉬시길 바랍니다.', checks: ['hipLine'], refs: ['park2024'] },
    ],
  },
  muscles: {
    primary: [{ name: '옆구리', refs: ['olivalozano2020'] }],
    synergist: [
      { name: '배 앞쪽', refs: ['olivalozano2020'] },
      { name: '허리 근육', refs: ['olivalozano2020'] },
    ],
  },
  unilateralGuideSentence: '받치는 팔꿈치 쪽에서 가슴이 카메라를 향하게 하시길 바랍니다.',
  unilateralVoice: {
    limb: '팔',
    sentence: (side) => `${side} 팔꿈치로 받치고 가슴이 카메라를 향하게 하시길 바랍니다`,
  },
  spec: SIDE_PLANK_SPEC,
  coach: {
    // 플랭크 말('플랭크'·'버티')을 같이 쓴다. 플랭크 답에 '사이드 플랭크'가 나오면 걸린다
    vocab: ['사이드 플랭크', '플랭크', '버티'],
    evidence: {
      byCheck: {
        hipLine: { text: '어깨와 엉덩이와 발목을 일직선으로 유지하는 것이 기준이며, 이 자세에서 옆구리 바깥 근육과 엉덩이 옆 근육이 많이 일했습니다', source: 'Youdas 외 2014(근육 전기 신호, 일직선은 눈으로 판정)' },
        holdTime: { text: '허리 압박은 윗몸 일으키기보다 낮았고, 처음에는 무릎을 짚은 쉬운 단계로 시작하는 방법이 권장됩니다', source: 'McGill 1998(허리 압박, 무릎 짚은 사이드 플랭크 권고)' },
      },
    },
    itemActions: {
      hipLine: { action: '엉덩이 높이를 그대로 유지하', terms: ['엉덩이 높이'] },
    },
  },
  camera: { lying: true, extraCheck: '어려우면 무릎을 굽혀 바닥에 대고 하시길 바랍니다.' },
  tracker: {
    id: 'sidePlank', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: sidePlankHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
