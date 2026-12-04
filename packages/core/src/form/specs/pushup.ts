import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { bodyLineDeviation, bothSidesAngleAt } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];
const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];

/**
 * 푸시업 설정(맨몸, 측면 하나). 쉬는 자세는 팔을 편 위쪽이라 top = 위, bottom = 가장 내려간 곳이다.
 * 값은 종합 보고서의 문턱값을 쓰고, 보고서에 수치가 없는 것은 provisional이다.
 */
export const PUSHUP_SPEC: ExerciseSpec = {
  id: 'pushup',
  label: '푸시업',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: ['depth', 'chestFloor', 'lockout', 'bodyLine', 'descent', 'knees', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'depth', label: '덜 내려감', tier: 'judge', source: 'paper', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100 },
    {
      id: 'chestFloor',
      label: '가슴과 바닥 거리',
      tier: 'guide',
      source: 'provisional',
      kind: 'contact',
      point: 'shoulder',
      ref: 'floorProne',
      scale: 'upperArm',
      at: 'bottom',
      op: 'gt',
      threshold: 0.8,
    },
    { id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 160 },
    { id: 'bodyLine', label: '몸 일직선', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.15, aggregate: 'perRep' },
    {
      id: 'descent',
      label: '빠른 내림',
      tier: 'guide',
      source: 'paper',
      kind: 'tempo',
      joints: ELBOW,
      phase: 'descent',
      startDropDeg: 15,
      op: 'lt',
      thresholdMs: 1000,
      aggregate: 'perRep',
    },
    { id: 'knees', label: '무릎 대고 함', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    // 쪽은 엔진이 항목 관절로 정하는 것과 같은 기준으로 맞춘다
    const side = nearSide(frames, ['shoulder', 'elbow', 'wrist', 'hip', 'ankle']);
    const kneeSide = nearSide(frames, KNEE);
    return {
      // 바닥 창에서 엉덩이가 어깨–발목 선을 벗어난 정도(처짐 +, 들림 −)의 절댓값
      bodyLine: reps.map((r) => {
        const d = bodyLineDeviation(frames, side, r.bottomT);
        return d === null ? null : Math.abs(d);
      }),
      // 바닥 창 무릎 각도(가까운 쪽 엉덩이–무릎–발목)
      knees: reps.map((r) => {
        const b = bothSidesAngleAt(frames, KNEE, r.bottomT);
        return kneeSide === 0 ? b.left : b.right;
      }),
    };
  },
};
