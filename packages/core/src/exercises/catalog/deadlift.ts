// 운동 카탈로그 항목: deadlift
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, bentReady, betterSideAngle } from '../signals';
import { DEADLIFT_SPEC } from '../../form/specs/deadlifts';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const DEADLIFT = defineExercise({
  id: 'deadlift',
  label: '바벨 데드리프트',
  equipment: ['barbell'],
  coachV2: true,
  spec: DEADLIFT_SPEC,
  tracker: {
    id: 'deadlift', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    // 준비 자세는 바닥에서 바를 잡고 숙인 자세: 몸통이 수평에서 20° 넘게 일어나 있음(티바로우와 같음)
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: bentReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 데드리프트: 매 반복 바닥에서 시작해 바닥으로 돌아오므로 쉬는 자세는 바닥(엉덩이 각 ~80°) → 선 ~178°.
    // 'low'라 minBaseline은 상한이다(130°보다 편 자세, 즉 선 자세는 준비 자세로 잡지 않음).
    // 선 자세로 기다리는 동안은 보정 시계를 멈춘다(서서 3초 넘게 기다리면 기본값 80으로 잡혀
    // 바닥 엉덩이 각 110~120°인 사람이 0회가 되던 문제). 바닥에 내려온 뒤의 시간만 타임아웃에 센다.
    adaptive: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 80, minBaseline: 130, pauseClockOutsideLimit: true, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
