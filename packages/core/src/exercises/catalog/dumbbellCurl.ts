// 운동 카탈로그 항목: dumbbellCurl
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { DUMBBELL_CURL_SPEC } from '../../form/specs/curl';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const DUMBBELL_CURL = defineExercise({
  id: 'dumbbellCurl',
  label: '덤벨 컬',
  labelByEquipment: { barbell: '바벨 컬' },
  equipment: ['dumbbell', 'barbell'],
  unilateralWith: ['dumbbell'],
  coachV2: true,
  variants: [{ id: 'standard' }, { id: 'alternating', label: '얼터네이트 덤벨 컬' }],
  spec: DUMBBELL_CURL_SPEC,
  tracker: {
    id: 'dumbbellCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 컬: 팔꿈치 ~170° → ~50°
    adaptive: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
