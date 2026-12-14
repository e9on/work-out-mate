import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleAt } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];
/** 엉덩이 각. 무릎을 굽힌 쉬운 단계에서는 발목이 일직선 위에 있지 않아 발목 대신 무릎을 쓴다 */
const HIP: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];

/**
 * 인버티드 로우(맨몸, 측면). 쉬는 자세는 팔을 편 자세라 restSide high,
 * top = 편 자세(r.startT), bottom = 당긴 끝(r.bottomT)이다. 기준값은 모두 임시(provisional)다.
 */
export const INVERTED_ROW_SPEC: ExerciseSpec = {
  id: 'invertedRow',
  label: '인버티드 로우',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: ['pullHeight', 'bodyLine', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    // 원암 로우 pullHeight와 같은 값: 가슴이 손 높이(팔꿈치 약 90°) + 10
    { id: 'pullHeight', label: '덜 당김', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100 },
    { id: 'bodyLine', label: '엉덩이 처짐·들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ['shoulder', 'elbow', 'wrist', 'hip', 'knee']);
    const dev = (t: number) => {
      const a = angleAt(frames, HIP, side, t);
      return a === null ? null : Math.abs(180 - a);
    };
    return {
      // 편 자세 창과 당긴 끝 창 각각 엉덩이 각이 일직선(180°)에서 벗어난 정도의 큰 값. 둘 다 없으면 null
      bodyLine: reps.map((r) => {
        const vals = [dev(r.startT), dev(r.bottomT)].filter((v): v is number => v !== null);
        return vals.length === 0 ? null : Math.max(...vals);
      }),
    };
  },
};
