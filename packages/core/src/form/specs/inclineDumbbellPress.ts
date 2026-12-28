import type { CheckSpec, ExerciseSpec } from '../spec';
import { nearSide } from '../geometry';
import { DUMBBELL_BENCH_SPEC } from './dumbbellBench';
import { wristDescentMs } from './common';

const KEEP = ['depth', 'descent', 'lockout', 'fatigue'];

/**
 * 덤벨 벤치프레스의 항목 정의를 다시 쓴다(기준값 같음). depth만 tier를 guide로 낮춘다
 * (기댄 자세에서 관절을 놓칠 수 있어 안내로 시작). symmetry(발 쪽 촬영 전용)·bounce는 뺀다.
 */
const checks: CheckSpec[] = KEEP.map((id) => {
  const c = DUMBBELL_BENCH_SPEC.checks.find((x) => x.id === id)!;
  return id === 'depth' ? ({ ...c, tier: 'guide', source: 'provisional' } as CheckSpec) : c;
});

/**
 * 인클라인 덤벨 프레스(덤벨 두 개, 측면). 쉬는 자세는 팔을 편 위쪽이라 restSide high,
 * top = 위, bottom = 가장 내려간 곳이다. 발 쪽 촬영은 없다. 기준값은 모두 임시(provisional)다.
 */
export const INCLINE_DUMBBELL_PRESS_SPEC: ExerciseSpec = {
  id: 'inclineDumbbellPress',
  label: '인클라인 덤벨 프레스',
  equipment: 'dumbbell',
  unilateral: false,
  views: [{ view: 'side', checks: [...KEEP] }],
  defaultView: 'side',
  signal: { joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' },
  checks,
  // descent는 덤벨 벤치와 같이 손목 높이로 잰다
  computeCustom: (frames, reps) => ({ descent: wristDescentMs(frames, reps, nearSide(frames, ['wrist'])) }),
};
