import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { torsoAngleTrace, traceRange, upperArmTorsoTrace } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/** 덤벨 컬과 해머 컬은 항목이 같아서 한 함수로 만든다. 쉬는 자세는 팔을 편 아래쪽(restSide high)이다. */
function makeCurlSpec(id: string, label: string): ExerciseSpec {
  return {
    id,
    label,
    equipment: 'dumbbell',
    unilateral: true,
    views: [{ view: 'side', checks: ['bottomExtension', 'topFlexion', 'upperArmDrift', 'torsoSwing', 'descent', 'fatigue'] }],
    defaultView: 'side',
    signal: { joints: ELBOW, restSide: 'high' },
    checks: [
      // 데이터셋 검토(Ruling 5): 덜 폄 160 → 155(좋은 자세 오경보 40→32%, 아직 큼), 덜 굽힘 60 → 70(좋음/나쁨 36/68→8/48%)(임시)
      { id: 'bottomExtension', label: '아래에서 덜 폄', tier: 'judge', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 155 },
      { id: 'topFlexion', label: '위에서 덜 굽힘', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 70 },
      { id: 'upperArmDrift', label: '위팔 움직임', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
      { id: 'torsoSwing', label: '몸통 반동', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
      // 엔진 의미상 ascent는 bottom → top(쉬는 자세 복귀)이므로 컬에서는 내리는 구간이다
      // 데이터셋 검토(Ruling 5): 500ms는 나쁜 자세를 하나도 못 잡아(좋음/나쁨 0/20%) 700ms로 올림(4/44%)(임시)
      { id: 'descent', label: '빠른 내림', tier: 'guide', source: 'provisional', kind: 'tempo', joints: ELBOW, phase: 'ascent', startDropDeg: 15, op: 'lt', thresholdMs: 700, aggregate: 'perRep' },
      { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
    ],
    // 번갈아: 정면에서는 위팔 움직임을 믿을 수 없어 빼고, 덜 폄은 안내로 낮춘다(기준값은 확인된 적 없음)
    byVariant: {
      alternating: {
        views: [{ view: 'front', checks: ['bottomExtension', 'topFlexion', 'torsoSwing', 'descent', 'fatigue'] }],
        defaultView: 'front',
        checks: ['bottomExtension', 'topFlexion', 'torsoSwing', 'descent', 'fatigue'],
        tiers: { bottomExtension: 'guide' },
      },
    },
    computeCustom(frames, reps) {
      const side = nearSide(frames, ELBOW);
      const arm = upperArmTorsoTrace(frames, side);
      const torso = torsoAngleTrace(frames);
      return {
        // 반복 구간 위팔이 몸통선과 이루는 각도의 최대 − 최소
        upperArmDrift: reps.map((r) => traceRange(arm, r.startT, r.endT)),
        // 반복 구간 몸통이 수직과 이루는 각도의 최대 − 최소
        torsoSwing: reps.map((r) => traceRange(torso, r.startT, r.endT)),
      };
    },
  };
}

export const DUMBBELL_CURL_SPEC = makeCurlSpec('dumbbellCurl', '덤벨 컬');
export const HAMMER_CURL_SPEC = makeCurlSpec('hammerCurl', '해머 컬');
