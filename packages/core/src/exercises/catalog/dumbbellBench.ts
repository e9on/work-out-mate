// 운동 카탈로그 항목: dumbbellBench
import { CALIBRATE, COMMON, IDLE_END_MS, lyingReady, meanVisibleArms } from '../signals';
import { DUMBBELL_BENCH_SPEC } from '../../form/specs/dumbbellBench';
import { defineExercise, type ExerciseDef } from './types';

export const DUMBBELL_BENCH = defineExercise({
  id: 'dumbbellBench',
  label: '덤벨 벤치프레스',
  labelByEquipment: { barbell: '바벨 벤치프레스' },
  equipment: ['dumbbell', 'barbell'],
  safety: { note: '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.', onlyEquipment: 'barbell' },
  coachV2: true,
  spec: DUMBBELL_BENCH_SPEC,
  tracker: {
    id: 'dumbbellBench', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, ready: lyingReady,
    adaptive: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
