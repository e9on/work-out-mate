import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace, torsoAngle, traceRange, windowMedianAt } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];
const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];

/**
 * 바벨 오버헤드 프레스(서서, 측면, 랙 안에서 안전 바 높이를 맞추고). 쉬는 자세는 바를 쇄골 앞에 둔 자세라 restSide low,
 * top = 쇄골 앞(r.startT), bottom = 맨 위(r.bottomT)다. 바를 내리는 구간은 쉬는 자세로 돌아오는 구간이라 tempo phase는 ascent.
 */
export const OVERHEAD_PRESS_SPEC: ExerciseSpec = {
  id: 'overheadPress',
  label: '바벨 오버헤드 프레스',
  equipment: 'barbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['lockout', 'kneeDip', 'descent', 'torsoLean', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'low' },
  checks: [
    { id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'lt', threshold: 160 },
    { id: 'kneeDip', label: '무릎 반동', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep' },
    {
      id: 'descent',
      label: '빠른 내림',
      tier: 'guide',
      source: 'provisional',
      kind: 'tempo',
      joints: ELBOW,
      phase: 'ascent',
      startDropDeg: 15,
      op: 'lt',
      thresholdMs: 500,
      aggregate: 'perRep',
    },
    { id: 'torsoLean', label: '몸통 기울기(도)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const knee = angleTrace(frames, KNEE, side);
    return {
      // 반복 구간 무릎 각도의 최대 − 최소(다리로 튕겨 미는 반동)
      kneeDip: reps.map((r) => traceRange(knee, r.startT, r.endT)),
      // 맨 위(bottomT) 창에서 몸통(엉덩이 중점→어깨 중점)이 수직과 이루는 각도의 절댓값. 기록만 한다
      torsoLean: reps.map((r) => {
        const v = windowMedianAt(frames, r.bottomT, torsoAngle);
        return v === null ? null : Math.abs(v);
      }),
    };
  },
};
