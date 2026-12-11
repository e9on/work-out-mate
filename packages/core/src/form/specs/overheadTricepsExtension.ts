import type { KpFrame } from '../halpe';
import { nearSide, type Side } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { traceRange, upperArmElevation } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/** 가까운 쪽 위팔 높이각(어깨→팔꿈치 선의 기울기) 흐름. 어깨 관절 각(위팔–몸통)은 쓰지 않는다 */
function upperArmElevationSideTrace(frames: KpFrame[], side: Side): { t: number; deg: number }[] {
  const out: { t: number; deg: number }[] = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const v = upperArmElevation(f.kps, side);
    if (v !== null) out.push({ t: f.t, deg: v });
  }
  return out;
}

/**
 * 오버헤드 트라이셉스 익스텐션(두 손으로 덤벨 하나, 측면). 쉬는 자세는 팔을 머리 위로 편 자세라 restSide high,
 * top = 편 자세(r.startT), bottom = 머리 뒤로 내린 자세(r.bottomT)다.
 */
export const OVERHEAD_TRICEPS_EXTENSION_SPEC: ExerciseSpec = {
  id: 'overheadTricepsExtension',
  label: '오버헤드 트라이셉스 익스텐션',
  equipment: 'dumbbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['stretch', 'upperArmDrift', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    // 연구는 팔꿈치 90°까지 굽힘 + 폰 흔들림 여유 10
    { id: 'stretch', label: '덜 굽힘', tier: 'guide', source: 'paper', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100 },
    { id: 'upperArmDrift', label: '위팔 움직임', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const arm = upperArmElevationSideTrace(frames, nearSide(frames, ELBOW));
    return {
      // 반복 구간 위팔 높이각의 최대 − 최소
      upperArmDrift: reps.map((r) => traceRange(arm, r.startT, r.endT)),
    };
  },
};
