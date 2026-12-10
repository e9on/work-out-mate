import type { ExerciseSpec, Joint } from '../spec';
import { armSpreadDiffAt, shrugRatio } from './common';

/** 팔 벌림(엉덩이–어깨–팔꿈치) */
const SPREAD: [Joint, Joint, Joint] = ['hip', 'shoulder', 'elbow'];
const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 사이드 레터럴 레이즈 설정(덤벨, 정면). 쉬는 자세는 팔을 내린 자세라 팔 벌림이 작고(restSide low),
 * top = 내린 자세, bottom = 가장 높이 든 곳이다.
 */
export const LATERAL_RAISE_SPEC: ExerciseSpec = {
  id: 'lateralRaise',
  label: '사이드 레터럴 레이즈',
  equipment: 'dumbbell',
  unilateral: false,
  views: [{ view: 'front', checks: ['height', 'elbowBent', 'shrug', 'symmetry', 'fatigue'] }],
  defaultView: 'front',
  signal: { joints: SPREAD, restSide: 'low' },
  checks: [
    { id: 'height', label: '덜 올림', tier: 'judge', source: 'paper', kind: 'angle', joints: SPREAD, at: 'bottom', op: 'lt', threshold: 80 },
    { id: 'elbowBent', label: '팔꿈치 굽힘', tier: 'guide', source: 'paper', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'lt', threshold: 150 },
    { id: 'shrug', label: '어깨 으쓱', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.15, aggregate: 'perRep' },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    return {
      shrug: reps.map((r) => shrugRatio(frames, r.startT, r.bottomT)),
      symmetry: reps.map((r) => armSpreadDiffAt(frames, SPREAD, r.bottomT)),
    };
  },
};
