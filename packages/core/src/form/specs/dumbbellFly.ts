import { nearSide, jointIndex, MIN_SCORE } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace, armSpreadDiffAt, bothSidesValueAt, dwellNearExtremeMs, traceRange } from './common';

/** 팔 벌림: 반대쪽 어깨–어깨–팔꿈치(좌우 차이에만 쓴다). 부호 없는 2D 각이라 수평에서 최대가 되고 더 내리면 다시 작아진다. */
const SPREAD: [Joint, Joint, Joint] = ['oppShoulder', 'shoulder', 'elbow'];
/**
 * 팔 내림: 엉덩이–어깨–팔꿈치. 위로 모음 ~180° → 수평 ~90° → 수평 아래 90° 미만으로, 수평을 지나도 한 방향으로 변한다.
 * 반복 시각(signal)과 바닥 머묾(bounce)은 이 값으로 본다. 엉덩이가 안 보이면 값이 없다.
 */
const LOWER: [Joint, Joint, Joint] = ['hip', 'shoulder', 'elbow'];
const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 덤벨 플라이 설정(덤벨, 기본 발 쪽, 보조 머리 쪽). 두 보기의 항목은 같다.
 * 반복 시각의 신호는 팔 내림(엉덩이–어깨–팔꿈치, restSide high)이라 top = 위에서 모은 자세, bottom = 가장 내린 곳이다.
 * 머리 쪽 보기에서도 엉덩이가 보이면 같은 신호를 쓰고, 안 보이면 bounce는 null이다.
 * 좌우 평균이 필요한 depth·symmetry는 반대 팔이 가려지면 null이다.
 * 실시간 세기 정의(definitions.ts)는 팔 벌림 그대로다(세는 데는 문제없음).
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
  signal: { joints: LOWER, restSide: 'high' },
  checks: [
    // 수평보다 약 6°(sin ≈ 0.1) 위까지는 봐 준다(키포인트 흔들림·원근 오차 여유, 임시)
    { id: 'depth', label: '덜 내림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: -0.1, aggregate: 'perRep' },
    { id: 'elbowKeep', label: '팔꿈치 각 변화', tier: 'guide', source: 'paper', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'bounce', label: '바닥 튕김', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: 120, aggregate: 'perRep' },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const elbowTrace = angleTrace(frames, ELBOW, side);
    const lowerTrace = angleTrace(frames, LOWER, side);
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
      // 팔 내림이 가장 내린 값 근처(5도 안)에 머문 시간(ms)
      bounce: reps.map((r) => dwellNearExtremeMs(lowerTrace, r, 5, 'min')),
      symmetry: reps.map((r) => armSpreadDiffAt(frames, SPREAD, r.bottomT)),
    };
  },
};
