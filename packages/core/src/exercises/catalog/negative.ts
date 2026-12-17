// 운동 카탈로그 항목: negative
import { COMMON, meanVisibleArms } from '../signals';
import { NEGATIVE_SPEC } from '../../form/specs/negative';
import { defineExercise, type ExerciseDef } from './types';

export const NEGATIVE = defineExercise({
  id: 'negative',
  label: '네거티브',
  equipment: ['bodyweight'],
  coachV2: true,
  spec: NEGATIVE_SPEC,
  tracker: {
    id: 'negative', kind: 'reps', mode: 'fixed', start: 'visible', idleEndMs: 8000,
    signal: meanVisibleArms,
    rep: { restSide: 'low', enter: 100, turn: 140, exit: 95, countAt: 'turn', ...COMMON, minRepMs: 250 },
  } as const satisfies ExerciseDef,
});
