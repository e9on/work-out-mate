// 운동 카탈로그 항목: negative
import { COMMON, meanVisibleArms } from '../signals';
import { NEGATIVE_SPEC } from '../../form/specs/negative';
import { defineExercise, type ExerciseDef } from './types';

export const NEGATIVE = defineExercise({
  id: 'negative',
  label: '네거티브',
  equipment: ['bodyweight'],
  coachV2: true,
  guide: {
    setup: [
      { text: '의자나 받침을 딛고 올라가 턱이 손 위에 오고 팔꿈치를 끝까지 굽힌 꼭대기 자세에서 시작하시길 바랍니다.', checks: ['startHeight'], refs: ['vigouroux2024'] },
    ],
    movement: [
      { text: '약 5초에 걸쳐 내려오도록 빠르기를 조절하는 것이 기준입니다.', checks: ['descent'], refs: ['vigouroux2024'] },
      { text: '팔 힘으로 끝까지 조절하며 팔이 다 펴진 매달림까지 내려오시길 바랍니다.', checks: ['endExtension', 'endDrop'], refs: ['vigouroux2024'] },
    ],
    mistakes: [
      { text: '마지막에 팔을 덜 편 채 멈추지 않으시길 바랍니다.', checks: ['endExtension'], refs: ['vigouroux2024'] },
    ],
  },
  muscles: {
    primary: [{ name: '등 넓은 근육', refs: ['williamson2021', 'buonsenso2025'] }],
    synergist: [],
  },
  spec: NEGATIVE_SPEC,
  tracker: {
    id: 'negative', kind: 'reps', mode: 'fixed', start: 'visible', idleEndMs: 8000,
    signal: meanVisibleArms,
    rep: { restSide: 'low', enter: 100, turn: 140, exit: 95, countAt: 'turn', ...COMMON, minRepMs: 250 },
  } as const satisfies ExerciseDef,
});
