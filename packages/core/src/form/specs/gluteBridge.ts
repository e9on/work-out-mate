import type { CheckSpec, ExerciseSpec } from '../spec';
import { HIP_THRUST_SPEC } from './hipThrust';

const thrustCheck = (id: string): CheckSpec => {
  const c = HIP_THRUST_SPEC.checks.find((x) => x.id === id);
  if (!c) throw new Error(`힙 쓰러스트 항목 없음: ${id}`);
  return c;
};

/**
 * 글루트 브리지(맨몸, 측면, 바닥에 누움). 힙 쓰러스트의 lockout 정의(엉덩이 각, 맨 위)를 다시 쓰되 이름과 기준만 바꾼다
 * (힙 쓰러스트 165보다 5 넉넉: 바닥 자세 관절 오차). 쉬는 자세는 엉덩이를 내린 자세라 restSide low,
 * bottom = 엉덩이를 다 올린 자세다. shinAngle은 뺀다(바닥 자세 근거 없음). 기준값은 모두 임시(provisional)다.
 */
export const GLUTE_BRIDGE_SPEC: ExerciseSpec = {
  id: 'gluteBridge',
  label: '글루트 브리지',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: ['lockout', 'fatigue'] }],
  defaultView: 'side',
  signal: HIP_THRUST_SPEC.signal,
  checks: [
    { ...thrustCheck('lockout'), label: '엉덩이 덜 올림', tier: 'guide', source: 'provisional', threshold: 160 } as CheckSpec,
    thrustCheck('fatigue'),
  ],
};
