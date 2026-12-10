import { estimateReference, FOOT_MIN_SCORE, jointIndex, MIN_SCORE, nearSide, segmentLength, signedDistance, type Side } from '../geometry';
import type { Kp2, KpFrame } from '../halpe';
import type { ExerciseSpec, Joint } from '../spec';
import { torsoAngle, windowMedianAt } from './common';

const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];

/**
 * 앞 정강이(발목→무릎)가 화면 수직에서 앞으로 기운 각도(도, 0~90). 앞쪽은 같은 쪽 발끝–뒤꿈치(bigToe.x − heel.x) 부호로 정하고,
 * 뒤로 기운 경우는 0이다. 발 점이 안 보이면 방향을 알 수 없어 기운 크기(절댓값)를 쓴다. 점수가 낮으면 null.
 */
function shinTilt(kps: Kp2[], side: Side): number | null {
  const k = kps[jointIndex('knee', side)];
  const a = kps[jointIndex('ankle', side)];
  if (!k || !a || k.score < MIN_SCORE || a.score < MIN_SCORE) return null;
  const dy = a.y - k.y;
  if (k.x === a.x && dy === 0) return null;
  const toe = kps[jointIndex('bigToe', side)];
  const heel = kps[jointIndex('heel', side)];
  const facing = toe && heel && toe.score >= FOOT_MIN_SCORE && heel.score >= FOOT_MIN_SCORE ? Math.sign(toe.x - heel.x) : 0;
  const dx = facing === 0 ? Math.abs(k.x - a.x) : Math.max(0, facing * (k.x - a.x));
  return (Math.atan2(dx, Math.max(dy, 0)) * 180) / Math.PI;
}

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
  computeCustom(frames: KpFrame[], reps) {
    const near = nearSide(frames, KNEE);
    const far: Side = near === 0 ? 1 : 0;
    // 기준선·정강이 길이는 세트 전체로 한 번만 구한다
    const floor = estimateReference(frames, 'floorStanding', near);
    const shin = segmentLength(frames, 'shin', near);
    return {
      shortStep: reps.map((r) => windowMedianAt(frames, r.bottomT, (k) => shinTilt(k, near))),
      // 먼 쪽 무릎과 바닥선의 거리 ÷ 정강이 길이(먼 쪽 무릎이 안 보이면 null)
      backKnee: reps.map((r) => {
        if (!floor || shin === null || shin <= 0) return null;
        return windowMedianAt(frames, r.bottomT, (k) => {
          const p = k[jointIndex('knee', far)];
          return p && p.score >= MIN_SCORE ? signedDistance(p, floor) / shin : null;
        });
      }),
      torsoLean: reps.map((r) => {
        const v = windowMedianAt(frames, r.bottomT, torsoAngle);
        return v === null ? null : Math.abs(v);
      }),
    };
  },
};
