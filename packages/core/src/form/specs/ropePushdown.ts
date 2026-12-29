import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { torsoAngleTrace, traceMax, traceRange, upperArmTorsoTrace } from './common';
import { FATIGUE_CHECK } from './checks';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/** 로프 트라이셉스 푸시다운(케이블, 측면). 위에서 굽힌 자세가 쉬는 자세라 신호 restSide는 low다. */
export const ROPE_PUSHDOWN_SPEC: ExerciseSpec = {
  id: 'ropePushdown',
  label: '로프 트라이셉스 푸시다운',
  equipment: 'cable',
  unilateral: false,
  views: [{ view: 'side', checks: ['stretch', 'upperArmForward', 'torsoSwing', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'low' },
  checks: [
    // 덜 굽힘: 12/17 실제 세트에서 눈으로 충분히 굽힌 반복이 107~112°로 나와(100°면 4회 중 2회 헛경보) 115°로 올렸다(임시)
    { id: 'stretch', label: '덜 굽힘', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'gt', threshold: 115 },
    { id: 'upperArmForward', label: '위팔 앞으로 나옴', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 30, aggregate: 'perRep' },
    { id: 'torsoSwing', label: '몸통 반동', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    FATIGUE_CHECK,
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const arm = upperArmTorsoTrace(frames, side);
    const torso = torsoAngleTrace(frames);
    return {
      // 반복 구간 위팔이 몸통선과 이루는 각도의 최댓값. 부호 없는 각이라 뒤로 젖힘도 걸린다(푸시다운은 위팔 고정이 원칙)
      upperArmForward: reps.map((r) => traceMax(arm, r.startT, r.endT)),
      torsoSwing: reps.map((r) => traceRange(torso, r.startT, r.endT)),
    };
  },
};
