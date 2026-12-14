import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { straightDeviationP90 } from './common';

const BODY: [Joint, Joint, Joint] = ['shoulder', 'hip', 'ankle'];
/** 무릎 짚은 쉬운 단계의 몸 선. 정강이가 뒤로 접혀 발목이 일직선 밖에 있으므로 무릎으로 본다 */
const KNEE_BODY: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];

/** 둘 중 작은 값. 한쪽이 null이면 다른 쪽 */
const minOrNull = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

/**
 * 사이드 플랭크(맨몸, 정면, 버티기, 한쪽씩). 가슴이 카메라 쪽이라 몸 옆선이 화면 안에서 보인다.
 * 세트 전체를 가짜 반복 하나로 본다(플랭크와 같다). 받치는 쪽(왼쪽·오른쪽)은 루틴이 정하고 판정은 쪽을 가리지 않는다.
 * 기준값은 모두 임시(provisional)다.
 */
export const SIDE_PLANK_SPEC: ExerciseSpec = {
  id: 'sidePlank',
  label: '사이드 플랭크',
  equipment: 'bodyweight',
  unilateral: true,
  kind: 'hold',
  views: [{ view: 'front', checks: ['hipLine', 'holdTime'] }],
  defaultView: 'front',
  signal: { joints: BODY, restSide: 'high' },
  checks: [
    { id: 'hipLine', label: '엉덩이 처짐·들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep' },
    { id: 'holdTime', label: '버틴 시간(초)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, BODY);
    return {
      // 어깨–엉덩이–발목이 일직선에서 벗어난 정도의 90번째 백분위(기준 자세 빼기 없음).
      // 발목으로 벗어나도 어깨–엉덩이–무릎이 더 곧으면 그 값(무릎 짚은 단계). 다리를 편 단계는 무릎이 엉덩이–발목 선 위라 두 값이 같다
      hipLine: reps.map((r) =>
        minOrNull(straightDeviationP90(frames, BODY, side, r.startT, r.endT), straightDeviationP90(frames, KNEE_BODY, side, r.startT, r.endT)),
      ),
      holdTime: reps.map((r) => (r.endT - r.startT) / 1000),
    };
  },
};
