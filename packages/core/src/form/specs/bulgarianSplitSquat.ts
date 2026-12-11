import type { ExerciseSpec, Joint } from '../spec';
import { splitStanceCustom } from './common';

const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];

/**
 * 불가리안 스플릿 스쿼트(맨몸·덤벨·바벨, 측면, 한쪽). 뒷발을 벤치에 올린다. 가까운 쪽 다리가 앞다리(일하는 쪽)다.
 * 쉬는 자세는 선 자세라 restSide high. 보폭·뒷무릎·몸통 계산은 런지와 같다(splitStanceCustom).
 * 덜 내려감 기준은 불가리안 앞무릎 약 100~110°에 여유 10을 더한 120(런지는 110).
 */
export const BULGARIAN_SPLIT_SQUAT_SPEC: ExerciseSpec = {
  id: 'bulgarianSplitSquat',
  label: '불가리안 스플릿 스쿼트',
  equipment: 'bodyweight',
  unilateral: true,
  views: [{ view: 'side', checks: ['depth', 'shortStep', 'backKnee', 'torsoLean', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: KNEE, restSide: 'high' },
  checks: [
    { id: 'depth', label: '덜 내려감', tier: 'guide', source: 'paper', kind: 'angle', joints: KNEE, at: 'bottom', op: 'gt', threshold: 120 },
    // 런지 논문 값을 빌려 쓰므로 임시
    { id: 'shortStep', label: '보폭 짧음', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'backKnee', label: '뒷무릎 높이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.6, aggregate: 'perRep' },
    { id: 'torsoLean', label: '몸통 기울기(도)', tier: 'info', source: 'paper', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    return splitStanceCustom(frames, reps);
  },
};
