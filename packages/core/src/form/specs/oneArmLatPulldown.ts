import type { ExerciseSpec, Joint } from '../spec';
import { torsoAngleTrace, traceRange } from './common';
import { FATIGUE_CHECK } from './checks';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 원암 랫풀다운(케이블 손잡이 하나, 측면, 한쪽). 쉬는 자세는 위에서 편 자세(restSide high)다.
 * 랫풀다운의 판정에서 손잡이 하나에 맞지 않는 목 뒤로 당김(behindNeck)만 뺐다. 가까운 쪽 팔이 일하는 팔이다.
 */
export const ONE_ARM_LAT_PULLDOWN_SPEC: ExerciseSpec = {
  id: 'oneArmLatPulldown',
  label: '원암 랫풀다운',
  equipment: 'cable',
  unilateral: true,
  views: [{ view: 'side', checks: ['topExtension', 'torsoSwing', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'topExtension', label: '위에서 덜 폄', tier: 'guide', source: 'paper', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 150 },
    { id: 'torsoSwing', label: '몸통 반동', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    FATIGUE_CHECK,
  ],
  computeCustom(frames, reps) {
    const torso = torsoAngleTrace(frames);
    return { torsoSwing: reps.map((r) => traceRange(torso, r.startT, r.endT)) };
  },
};
