import type { ExerciseSpec, Joint } from '../spec';
import { bothSidesAngleAt } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 턱걸이 설정(맨몸, 정면). 쉬는 자세가 매달림(팔 폄)이라 엔진 기준으로
 * top = 매달림, bottom = 당긴 꼭대기, 'ascent' 구간(bottomT→endT) = 내려오기다.
 */
export const PULLUP_SPEC: ExerciseSpec = {
  id: 'pullup',
  label: '턱걸이',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'front', checks: ['hangExtension', 'topReach', 'topElbow', 'lowering', 'symmetry', 'fatigue'] }],
  defaultView: 'front',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'hangExtension', label: '바닥에서 덜 폄', tier: 'judge', source: 'paper', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 158 },
    {
      id: 'topReach',
      label: '꼭대기 덜 당김',
      tier: 'guide',
      source: 'paper',
      kind: 'contact',
      point: 'nose',
      ref: 'bar',
      scale: 'forearm',
      at: 'bottom',
      op: 'lt',
      threshold: 0,
    },
    { id: 'topElbow', label: '꼭대기 팔꿈치', tier: 'guide', source: 'paper', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 45 },
    {
      id: 'lowering',
      label: '툭 떨어짐',
      tier: 'guide',
      source: 'provisional',
      kind: 'tempo',
      joints: ELBOW,
      phase: 'ascent',
      startDropDeg: 15,
      op: 'lt',
      // 데이터셋 검토(2026-12-04): tempo가 시작에서 15° 벗어난 뒤부터 재서 짧게 나오므로 500으로 완화
      thresholdMs: 500,
      aggregate: 'perRep',
    },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    return {
      // 당긴 꼭대기 창에서 왼팔·오른팔 팔꿈치 각도 차이의 절댓값. 한쪽이 가려지면 null
      symmetry: reps.map((r) => {
        const b = bothSidesAngleAt(frames, ELBOW, r.bottomT);
        return b.left === null || b.right === null ? null : Math.abs(b.left - b.right);
      }),
    };
  },
};
