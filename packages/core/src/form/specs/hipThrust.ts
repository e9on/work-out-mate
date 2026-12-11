import type { Kp2 } from '../halpe';
import { jointIndex, MIN_SCORE, nearSide, type Side } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { windowMedianAt } from './common';

const HIP: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];

/** 정강이(무릎→발목)가 화면 수직과 이루는 각도의 절댓값(도, 0~90, 앞뒤 구분 없음). 점수가 낮으면 null */
function shinFromVertical(kps: Kp2[], side: Side): number | null {
  const k = kps[jointIndex('knee', side)];
  const a = kps[jointIndex('ankle', side)];
  if (!k || !a || k.score < MIN_SCORE || a.score < MIN_SCORE) return null;
  const dx = Math.abs(a.x - k.x);
  const dy = Math.abs(a.y - k.y);
  if (dx === 0 && dy === 0) return null;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/**
 * 힙 쓰러스트(바벨·덤벨, 측면). 등 윗부분을 벤치에 기댄다. 쉬는 자세는 엉덩이를 내린 자세라 restSide low,
 * top = 내린 자세(r.startT), bottom = 엉덩이를 다 올린 자세(r.bottomT)다. 기준값은 모두 임시.
 */
export const HIP_THRUST_SPEC: ExerciseSpec = {
  id: 'hipThrust',
  label: '힙 쓰러스트',
  equipment: 'barbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['lockout', 'shinAngle', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: HIP, restSide: 'low' },
  checks: [
    // 데드리프트 lockout과 같은 값
    { id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: HIP, at: 'bottom', op: 'lt', threshold: 165 },
    { id: 'shinAngle', label: '정강이 기울기', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, HIP);
    return {
      // 맨 위(bottomT) 창에서 가까운 쪽 정강이가 수직과 이루는 각도(발이 너무 앞이나 뒤에 있음)
      shinAngle: reps.map((r) => windowMedianAt(frames, r.bottomT, (k) => shinFromVertical(k, side))),
    };
  },
};
