// 운동 카탈로그 항목: romanianDeadlift
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, uprightReady } from '../signals';
import { ROMANIAN_DEADLIFT_SPEC } from '../../form/specs/deadlifts';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const ROMANIAN_DEADLIFT = defineExercise({
  id: 'romanianDeadlift',
  label: '바벨 루마니안 데드리프트',
  labelByEquipment: { dumbbell: '덤벨 루마니안 데드리프트' },
  equipment: ['barbell', 'dumbbell'],
  coachV2: true,
  spec: ROMANIAN_DEADLIFT_SPEC,
  tracker: {
    id: 'romanianDeadlift', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // RDL: 어깨-엉덩이-무릎(엉덩이 각) 선 ~175° → 숙인 ~90~110°
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 172, minBaseline: 150, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
