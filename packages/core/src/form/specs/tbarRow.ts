import { nearSide, segmentLength } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { elbowBehindTorsoLine, torsoAngleTrace, traceRange, windowMedianAt } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/** 티바로우(바벨, 측면). 쉬는 자세는 아래에서 편 자세(restSide high)다. */
export const TBAR_ROW_SPEC: ExerciseSpec = {
  id: 'tbarRow',
  label: '티바로우',
  equipment: 'barbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['bottomExtension', 'pullHeight', 'torsoChange', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'bottomExtension', label: '아래에서 덜 폄', tier: 'guide', source: 'paper', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 150 },
    { id: 'pullHeight', label: '덜 당김', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: 0, aggregate: 'perRep' },
    // 데이터셋 검토(Ruling 5): 15°는 좋은 자세 오경보가 61%라 30°로 완화(좋음/나쁨 35/43%, 구분력 약함)(임시)
    { id: 'torsoChange', label: '몸통 각 변화', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 30, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const arm = segmentLength(frames, 'upperArm', side);
    const torso = torsoAngleTrace(frames);
    return {
      // 팔꿈치가 어깨–엉덩이 선 뒤로 넘어간 거리 ÷ 위팔 길이(뒤가 +)
      pullHeight: reps.map((r) =>
        arm === null ? null : windowMedianAt(frames, r.bottomT, (k) => elbowBehindTorsoLine(k, side, arm)),
      ),
      torsoChange: reps.map((r) => traceRange(torso, r.startT, r.endT)),
    };
  },
};
