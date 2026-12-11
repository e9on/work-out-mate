import { nearSide, segmentLength, type Side } from '../geometry';
import type { KpFrame } from '../halpe';
import type { ExerciseSpec, Joint } from '../spec';
import type { RepTiming } from '../../session/model';
import { angleAt, windowMedianAt, wristBelowKnee, wristFootDistance } from './common';

const HIP: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];
const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];

/** 들어 올리기 첫 구간으로 보는 비율(쉬는 자세 startT~선 자세 bottomT 시간의 앞쪽) */
const FIRST_PART = 0.3;
/** 엉덩이 각도 증가량이 이 값(도) 미만이면 비율을 믿을 수 없어 null */
const MIN_HIP_RISE_DEG = 5;

/** 데드리프트는 바닥이 쉬는 자세라 들어 올리기는 startT(바닥) → bottomT(선 자세) 구간이다 */
function hipsFirst(frames: KpFrame[], side: Side, r: RepTiming): number | null {
  const t1 = r.startT + (r.bottomT - r.startT) * FIRST_PART;
  const hip0 = angleAt(frames, HIP, side, r.startT);
  const hip1 = angleAt(frames, HIP, side, t1);
  const knee0 = angleAt(frames, KNEE, side, r.startT);
  const knee1 = angleAt(frames, KNEE, side, t1);
  if (hip0 === null || hip1 === null || knee0 === null || knee1 === null) return null;
  const hipRise = hip1 - hip0;
  if (hipRise < MIN_HIP_RISE_DEG) return null;
  return (knee1 - knee0) / hipRise;
}

/**
 * 두 설정이 같은 항목(바 거리)을 쓰므로 계산을 함께 쓴다. 숙인 자세에서 잰다:
 * RDL은 선 자세가 쉬는 자세라 bottomT, 데드리프트는 바닥이 쉬는 자세라 startT다.
 */
function barDistances(frames: KpFrame[], side: Side, reps: RepTiming[], at: 'startT' | 'bottomT'): (number | null)[] {
  const shin = segmentLength(frames, 'shin', side);
  return reps.map((r) =>
    shin === null ? null : windowMedianAt(frames, r[at], (k) => wristFootDistance(k, side, shin)),
  );
}

export const ROMANIAN_DEADLIFT_SPEC: ExerciseSpec = {
  id: 'romanianDeadlift',
  label: '바벨 루마니안 데드리프트',
  equipment: 'barbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['kneeBend', 'depth', 'barDistance', 'descent', 'lockout'] }],
  defaultView: 'side',
  signal: { joints: HIP, restSide: 'high' },
  byEquipment: { dumbbell: { labels: { barDistance: '덤벨이 몸에서 멂' } } },
  checks: [
    { id: 'kneeBend', label: '무릎 많이 굽힘', tier: 'guide', source: 'paper', kind: 'angle', joints: KNEE, at: 'bottom', op: 'lt', threshold: 145 },
    { id: 'depth', label: '덜 내림', tier: 'guide', source: 'paper', kind: 'custom', op: 'lt', threshold: 0, aggregate: 'perRep' },
    { id: 'barDistance', label: '바가 몸에서 멂', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.4, aggregate: 'perRep' },
    // 데이터셋 검토(Ruling 5): 권장 4초 내림도 15° 보정 때문에 절반쯤 3000ms 아래로 재여 2500ms로 낮춤(임시)
    { id: 'descent', label: '빠른 내림', tier: 'guide', source: 'provisional', kind: 'tempo', joints: HIP, phase: 'descent', startDropDeg: 15, op: 'lt', thresholdMs: 2500, aggregate: 'perRep' },
    { id: 'lockout', label: '위에서 덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: HIP, at: 'top', op: 'lt', threshold: 165 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, HIP);
    const shin = segmentLength(frames, 'shin', side);
    return {
      // 손목이 무릎 아래면 +
      depth: reps.map((r) =>
        shin === null ? null : windowMedianAt(frames, r.bottomT, (k) => wristBelowKnee(k, side, shin)),
      ),
      barDistance: barDistances(frames, side, reps, 'bottomT'),
    };
  },
};

/** 바닥이 쉬는 자세(restSide low): top = 바닥, bottom = 반대쪽 끝인 선 자세 */
export const DEADLIFT_SPEC: ExerciseSpec = {
  id: 'deadlift',
  label: '바벨 데드리프트',
  equipment: 'barbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['hipsFirst', 'barDistance', 'lockout', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: HIP, restSide: 'low' },
  checks: [
    { id: 'hipsFirst', label: '엉덩이 먼저 솟음', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 2, aggregate: 'perRep' },
    { id: 'barDistance', label: '바가 몸에서 멂', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.4, aggregate: 'perRep' },
    { id: 'lockout', label: '위에서 덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: HIP, at: 'bottom', op: 'lt', threshold: 165 },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, HIP);
    return {
      hipsFirst: reps.map((r) => hipsFirst(frames, side, r)),
      barDistance: barDistances(frames, side, reps, 'startT'),
    };
  },
};
