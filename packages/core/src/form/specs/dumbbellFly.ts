import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace, bothSidesValueAt, dwellNearExtremeMs, traceRange, upperArmElevation, upperArmElevationTrace } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 덤벨 플라이 설정(덤벨, 기본 발 쪽, 보조 머리 쪽). 두 보기의 항목은 같다.
 * 판정 신호는 위팔 높이각이다: 화면 위쪽을 천장으로 보고 어깨→팔꿈치 방향이 수평에서 위로 몇 도인지
 * (수평 0, 위로 +90, 아래로 −), 좌우 팔 각자의 값을 평균한다. 어깨·팔꿈치만 쓰므로 카메라 높이에 따라
 * 엉덩이가 어깨 위·아래로 보여도 방향이 뒤집히지 않는다(엉덩이–어깨–팔꿈치 각은 머리 쪽 보기·벤치 높이
 * 카메라에서 뒤집혀 정상 반복도 depth가 걸렸다). 세 점 각도로는 나타낼 수 없어 signal.trace로 준다
 * (joints는 trace가 있으면 쓰지 않는다). restSide high라 top = 위에서 모은 자세, bottom = 가장 내린 곳이다.
 * depth·bounce·symmetry를 모두 이 높이각으로 낸다. 좌우 값이 필요한 depth·symmetry는 반대 팔이 가려지면 null이다.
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
  signal: { joints: ['oppShoulder', 'shoulder', 'elbow'], restSide: 'high', trace: upperArmElevationTrace },
  checks: [
    // 바닥 높이각이 수평 위 6°보다 높으면 덜 내림(키포인트 흔들림·원근 오차 여유, 임시)
    { id: 'depth', label: '덜 내림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 6, aggregate: 'perRep' },
    { id: 'elbowKeep', label: '팔꿈치 각 변화', tier: 'guide', source: 'paper', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'bounce', label: '바닥 튕김', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: 120, aggregate: 'perRep' },
    { id: 'symmetry', label: '좌우 차이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const elbowTrace = angleTrace(frames, ELBOW, side);
    const elevTrace = upperArmElevationTrace(frames);
    const bottomBoth = (t: number) => bothSidesValueAt(frames, t, upperArmElevation);
    return {
      // 바닥 창에서 위팔 높이각(도), 좌우 평균. 한쪽이라도 없으면 null
      depth: reps.map((r) => {
        const b = bottomBoth(r.bottomT);
        return b.left === null || b.right === null ? null : (b.left + b.right) / 2;
      }),
      // 반복 구간 팔꿈치 각도의 최대 − 최소(가까운 쪽)
      elbowKeep: reps.map((r) => traceRange(elbowTrace, r.startT, r.endT)),
      // 높이각이 가장 내린 값 근처(5도 안)에 머문 시간(ms)
      bounce: reps.map((r) => dwellNearExtremeMs(elevTrace, r, 5, 'min')),
      // 바닥 창에서 좌우 높이각 차이(도, 절댓값). 부호가 있어 수평을 사이에 둔 차이도 잡는다
      symmetry: reps.map((r) => {
        const b = bottomBoth(r.bottomT);
        return b.left === null || b.right === null ? null : Math.abs(b.left - b.right);
      }),
    };
  },
};
