import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace, bothSidesAngleAt, dwellNearExtremeMs } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 덤벨 벤치프레스 설정(덤벨, 기본 측면, 보조 발 쪽). 쉬는 자세는 팔을 편 위쪽이라 top = 위, bottom = 가장 내려간 곳이다.
 * symmetry는 양팔이 다 보이는 발 쪽 보기에서만 쓴다.
 */
export const DUMBBELL_BENCH_SPEC: ExerciseSpec = {
  id: 'dumbbellBench',
  label: '덤벨 벤치프레스',
  equipment: 'dumbbell',
  unilateral: false,
  views: [
    { view: 'side', checks: ['depth', 'bounce', 'descent', 'lockout', 'fatigue'] },
    { view: 'feet', checks: ['symmetry', 'fatigue'] },
  ],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  // 바벨은 측면에서 세 항목만 본다(발 쪽 촬영 전용 symmetry, bounce, fatigue는 뺀다). 기준값은 덤벨과 같다
  byEquipment: { barbell: { checks: ['depth', 'descent', 'lockout'] } },
  checks: [
    { id: 'depth', label: '덜 내림', tier: 'judge', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100 },
    { id: 'bounce', label: '바닥 튕김', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: 120, aggregate: 'perRep' },
    {
      id: 'descent',
      label: '빠른 내림',
      tier: 'guide',
      source: 'provisional',
      kind: 'tempo',
      joints: ELBOW,
      phase: 'descent',
      startDropDeg: 15,
      op: 'lt',
      // 데이터셋 검토(2026-12-04): tempo가 시작에서 15° 벗어난 뒤부터 재서 짧게 나오므로 500으로 완화
      thresholdMs: 500,
      aggregate: 'perRep',
    },
    { id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 160 },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const trace = angleTrace(frames, ELBOW, side);
    return {
      // 바닥 근처(최저값 +5° 안)에 머문 시간(ms)
      bounce: reps.map((r) => dwellNearExtremeMs(trace, r, 5, 'min')),
      // 바닥 창에서 왼팔·오른팔 팔꿈치 각도 차이의 절댓값. 한쪽이 가려지면 null
      symmetry: reps.map((r) => {
        const b = bothSidesAngleAt(frames, ELBOW, r.bottomT);
        return b.left === null || b.right === null ? null : Math.abs(b.left - b.right);
      }),
    };
  },
};
