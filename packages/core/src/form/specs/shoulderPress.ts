import type { ExerciseSpec, Joint } from '../spec';
import { bothSidesAngleAt } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 덤벨 숄더 프레스(등받이 있는 벤치에 앉아서, 정면). 쉬는 자세는 덤벨을 어깨 높이로 내린 자세라 restSide low,
 * top = 내린 자세(r.startT), bottom = 맨 위(r.bottomT)다. 기준값은 모두 임시(덤벨 벤치프레스와 같은 값).
 */
export const SHOULDER_PRESS_SPEC: ExerciseSpec = {
  id: 'shoulderPress',
  label: '덤벨 숄더 프레스',
  equipment: 'dumbbell',
  unilateral: false,
  views: [{ view: 'front', checks: ['depth', 'lockout', 'symmetry', 'fatigue'] }],
  defaultView: 'front',
  signal: { joints: ELBOW, restSide: 'low' },
  checks: [
    { id: 'depth', label: '덜 내림', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'gt', threshold: 100 },
    { id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'lt', threshold: 160 },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    return {
      // 내린 자세(startT) 창에서 왼팔·오른팔 팔꿈치 각도 차이의 절댓값. 한쪽이 가려지면 null
      symmetry: reps.map((r) => {
        const b = bothSidesAngleAt(frames, ELBOW, r.startT);
        return b.left === null || b.right === null ? null : Math.abs(b.left - b.right);
      }),
    };
  },
};
