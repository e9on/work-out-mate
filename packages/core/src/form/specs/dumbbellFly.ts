import { nearSide, jointIndex, MIN_SCORE } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace, armSpreadDiffAt, bothSidesValueAt, dwellNearExtremeMs, traceRange } from './common';

/** 팔 벌림: 반대쪽 어깨–어깨–팔꿈치. 위에서 모은 자세가 작은 각도다. */
const SPREAD: [Joint, Joint, Joint] = ['oppShoulder', 'shoulder', 'elbow'];
const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 덤벨 플라이 설정(덤벨, 기본 발 쪽, 보조 머리 쪽). 두 보기의 항목은 같다.
 * 반복 시각의 신호는 팔 벌림(restSide low)이라 top = 위에서 모은 자세, bottom = 가장 벌린 곳이다.
 * 좌우 평균이 필요한 depth·symmetry는 반대 팔이 가려지면 null이다.
 */
export const DUMBBELL_FLY_SPEC: ExerciseSpec = {
  id: 'dumbbellFly',
  label: '덤벨 플라이',
  equipment: 'dumbbell',
  unilateral: false,
  views: [
    { view: 'feet', checks: ['depth', 'elbowKeep', 'bounce', 'symmetry'] },
    { view: 'head', checks: ['depth', 'elbowKeep', 'bounce', 'symmetry'] },
  ],
  defaultView: 'feet',
  signal: { joints: SPREAD, restSide: 'low' },
  checks: [
    { id: 'depth', label: '덜 내림', tier: 'guide', source: 'paper', kind: 'custom', op: 'lt', threshold: 0, aggregate: 'perRep' },
    { id: 'elbowKeep', label: '팔꿈치 각 변화', tier: 'guide', source: 'paper', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'bounce', label: '바닥 튕김', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: 120, aggregate: 'perRep' },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const elbowTrace = angleTrace(frames, ELBOW, side);
    const spreadTrace = angleTrace(frames, SPREAD, side);
    return {
      // 바닥 창에서 (팔꿈치 y − 어깨 y) ÷ 위팔 길이, 좌우 평균(팔꿈치가 어깨 높이까지 오면 0 이상)
      depth: reps.map((r) => {
        const b = bothSidesValueAt(frames, r.bottomT, (k, s) => {
          const sh = k[jointIndex('shoulder', s)];
          const el = k[jointIndex('elbow', s)];
          if (!sh || !el || sh.score < MIN_SCORE || el.score < MIN_SCORE) return null;
          const len = Math.hypot(el.x - sh.x, el.y - sh.y);
          return len < 1e-9 ? null : (el.y - sh.y) / len;
        });
        return b.left === null || b.right === null ? null : (b.left + b.right) / 2;
      }),
      // 반복 구간 팔꿈치 각도의 최대 − 최소(가까운 쪽)
      elbowKeep: reps.map((r) => traceRange(elbowTrace, r.startT, r.endT)),
      // 팔 벌림이 가장 벌어진 값 근처(+5도 안)에 머문 시간(ms)
      bounce: reps.map((r) => dwellNearExtremeMs(spreadTrace, r, 5, 'max')),
      symmetry: reps.map((r) => armSpreadDiffAt(frames, SPREAD, r.bottomT)),
    };
  },
};
