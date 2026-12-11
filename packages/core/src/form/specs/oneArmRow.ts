import type { ExerciseSpec, Joint } from '../spec';
import { torsoAngleTrace, traceRange } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 원암 덤벨 로우(덤벨 하나, 측면, 한쪽). 쉬는 자세는 팔을 아래로 편 자세라 restSide high,
 * top = 편 자세(r.startT), bottom = 당긴 끝(r.bottomT)이다. 가까운 쪽 팔이 일하는 팔이다.
 * 티바로우의 elbowBehindTorsoLine은 몸통이 거의 가로면 null이라 쓰지 않고, 덜 당김은 팔꿈치 각도로 본다.
 */
export const ONE_ARM_ROW_SPEC: ExerciseSpec = {
  id: 'oneArmRow',
  label: '원암 덤벨 로우',
  equipment: 'dumbbell',
  unilateral: true,
  views: [{ view: 'side', checks: ['pullHeight', 'torsoChange', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'pullHeight', label: '덜 당김', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100 },
    { id: 'torsoChange', label: '몸통 들림·돌아감', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const torso = torsoAngleTrace(frames);
    return {
      // 반복 구간 몸통 각도의 최대 − 최소(당기며 몸통을 들거나 돌림)
      torsoChange: reps.map((r) => traceRange(torso, r.startT, r.endT)),
    };
  },
};
