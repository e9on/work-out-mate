// 운동 카탈로그 항목: hangingKneeRaise
import { COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, sideHangHolding } from '../signals';
import { HANGING_KNEE_RAISE_SPEC } from '../../form/specs/hangingKneeRaise';
import { defineExercise, type ExerciseDef } from './types';

// 행잉 니 레이즈: 턱걸이처럼 시작 자세(매달림)를 잡으면 시작하는 고정 임계값 방식. 측면이라 한쪽 팔만 보고 매달림을 판단한다
export const HANGING_KNEE_RAISE = defineExercise({
  id: 'hangingKneeRaise',
  label: '행잉 니 레이즈',
  equipment: ['bodyweight'],
  safety: { note: '허리가 아프면 멈춰야 합니다. 무릎을 굽혀도 허리 부담은 줄지 않습니다.' },
  spec: HANGING_KNEE_RAISE_SPEC,
  tracker: {
    id: 'hangingKneeRaise', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), startPose: sideHangHolding,
    // 임시, 촬영으로 맞춤: 행잉 니 레이즈(엉덩이 각, 편 매달림 ~175° → 무릎 든 ~80~100°)
    rep: { restSide: 'high', enter: 150, turn: 120, exit: 160, ...COMMON },
  } as const satisfies ExerciseDef,
});
