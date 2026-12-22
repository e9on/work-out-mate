// 운동 카탈로그 항목: negative
import { COMMON, meanVisibleArms } from '../signals';
import { NEGATIVE_SPEC } from '../../form/specs/negative';
import { defineExercise, type ExerciseDef } from './types';

export const NEGATIVE = defineExercise({
  id: 'negative',
  label: '네거티브',
  plainName: '네거티브',
  category: 'back',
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
  advice: {
    byCheck: {
      descent: '내려오는 데 4~5초가 걸리도록 천천히 버티시길 바랍니다.',
      endExtension: '팔이 끝까지 펴질 때까지 내려오시길 바랍니다.',
      startHeight: '턱이 봉 위에 있는 높이에서 시작하시길 바랍니다.',
      endDrop: '마지막 구간에서도 힘을 풀지 말고 끝까지 천천히 내려오시길 바랍니다.',
    },
  },
  spec: NEGATIVE_SPEC,
  coach: {
    vocab: ['네거티브', '턱걸이', '철봉', '매달', '버티'],
    evidence: {
      byCheck: {
        descent: { text: '꼭대기에서 팔이 다 펴질 때까지 천천히 내려오는 훈련으로 턱걸이 근력이 늘었습니다', source: 'Vigouroux 2024' },
        endExtension: { text: '내려오는 끝은 팔이 다 펴져 매달린 자세가 기준입니다', source: 'Vigouroux 2024' },
        startHeight: { text: '시작은 턱이 손보다 위에 있고 팔꿈치를 다 굽힌 자세가 기준입니다', source: 'Vigouroux 2024' },
        endDrop: { text: '느리게 내려오는 것이 근육 성장에 유리하다는 정리가 있습니다', source: 'Wilk 2021' },
      },
    },
    itemActions: {
      descent: { action: '더 천천히 내려오', terms: ['천천히'] },
      endExtension: { action: '팔이 다 펴질 때까지 내려오', terms: ['다 펴', '펴질'] },
      startHeight: { action: '턱이 봉 위에 있는 높이에서 시작하', terms: ['봉 위', '시작'] },
      endDrop: { action: '끝까지 같은 속도로 내려오', terms: ['같은 속도'] },
    },
    reps: [3, 6, 2],
  },
  camera: { bar: true },
  tracker: {
    id: 'negative', kind: 'reps', mode: 'fixed', start: 'visible', idleEndMs: 8000,
    signal: meanVisibleArms,
    rep: { restSide: 'low', enter: 100, turn: 140, exit: 95, countAt: 'turn', ...COMMON, minRepMs: 250 },
  } as const satisfies ExerciseDef,
});
