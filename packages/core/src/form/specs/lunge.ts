import type { ExerciseSpec, Joint } from '../spec';
import { splitStanceCustom } from './common';

const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];

/**
 * 런지 설정(맨몸, 측면, 한쪽). 가까운 쪽 다리가 앞다리(일하는 쪽)다. 쉬는 자세는 선 자세라 신호 restSide는 high다.
 * backKnee는 먼 쪽 무릎이 보여야 하고, 가려지면 null이라 걸리지 않는다.
 */
export const LUNGE_SPEC: ExerciseSpec = {
  id: 'lunge',
  label: '런지',
  equipment: 'bodyweight',
  unilateral: true,
  views: [{ view: 'side', checks: ['depth', 'shortStep', 'backKnee', 'torsoLean', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: KNEE, restSide: 'high' },
  checks: [
    { id: 'depth', label: '덜 내려감', tier: 'guide', source: 'paper', kind: 'angle', joints: KNEE, at: 'bottom', op: 'gt', threshold: 110 },
    { id: 'shortStep', label: '보폭 짧음', tier: 'guide', source: 'paper', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'backKnee', label: '뒷무릎 높이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.6, aggregate: 'perRep' },
    { id: 'torsoLean', label: '몸통 기울기(도)', tier: 'info', source: 'paper', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    // 앞 정강이 기울기·뒷무릎 높이·몸통 기울기(불가리안 스플릿 스쿼트와 같은 계산)
    return splitStanceCustom(frames, reps);
  },
};
