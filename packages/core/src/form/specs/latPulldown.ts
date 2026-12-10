import { nearSide, segmentLength } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { torsoAngleTrace, traceRange, windowMedianAt, wristAheadOfEar } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 랫풀다운(케이블, 측면). 쉬는 자세는 위에서 편 자세(restSide high)다.
 * behindNeck은 얼굴 방향(코가 귀보다 앞인 쪽)을 +로 한 손목–귀 수평 거리를 위팔 길이로 나눈 값이고,
 * 코나 귀가 안 보이면 null이라 걸리지 않는다.
 */
export const LAT_PULLDOWN_SPEC: ExerciseSpec = {
  id: 'latPulldown',
  label: '랫풀다운',
  equipment: 'cable',
  unilateral: false,
  views: [{ view: 'side', checks: ['topExtension', 'behindNeck', 'torsoSwing', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'topExtension', label: '위에서 덜 폄', tier: 'guide', source: 'paper', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 150 },
    { id: 'behindNeck', label: '목 뒤로 당김', tier: 'guide', source: 'paper', kind: 'custom', op: 'lt', threshold: 0, aggregate: 'perRep' },
    { id: 'torsoSwing', label: '몸통 반동', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const arm = segmentLength(frames, 'upperArm', side);
    const torso = torsoAngleTrace(frames);
    return {
      behindNeck: reps.map((r) =>
        arm === null ? null : windowMedianAt(frames, r.bottomT, (k) => wristAheadOfEar(k, side, arm)),
      ),
      torsoSwing: reps.map((r) => traceRange(torso, r.startT, r.endT)),
    };
  },
};
