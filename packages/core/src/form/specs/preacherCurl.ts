import type { CheckSpec, ExerciseSpec } from '../spec';
import { DUMBBELL_CURL_SPEC } from './curl';

const curlCheck = (id: string): CheckSpec => DUMBBELL_CURL_SPEC.checks.find((c) => c.id === id)!;

/**
 * 프리처 컬(덤벨 하나, 측면, 한쪽: 카메라 쪽 팔). 쉬는 자세는 팔을 편 아래쪽이라 restSide high, top = 편 자세다.
 * 덤벨 컬의 bottomExtension 계산을 다시 쓰되 기준을 150(덤벨 컬 155보다 5 넉넉, 받침대 가림)·안내로 바꾼다.
 * 위팔·몸통은 받침대에 고정되므로 topFlexion·upperArmDrift·torsoSwing·descent는 뺀다. 기준값은 모두 임시(provisional)다.
 */
export const PREACHER_CURL_SPEC: ExerciseSpec = {
  id: 'preacherCurl',
  label: '프리처 컬',
  equipment: 'dumbbell',
  unilateral: true,
  views: [{ view: 'side', checks: ['bottomExtension', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' },
  checks: [
    { ...curlCheck('bottomExtension'), tier: 'guide', source: 'provisional', threshold: 150 } as CheckSpec,
    curlCheck('fatigue'),
  ],
};
