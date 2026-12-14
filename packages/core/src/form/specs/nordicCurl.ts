import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { straightDeviationP90, thighTiltTrace } from './common';

const HIP: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];
/** 내려가는 구간 중 앞 80%만 본다(마지막 20%는 손으로 받으며 굽히는 구간) */
const HIP_BREAK_PART = 0.8;

/**
 * 노르딕 햄스트링 컬(맨몸, 측면). 쉬는 자세는 무릎 꿇고 선 자세(허벅지 거의 수직)라 restSide low,
 * top = 선 자세(r.startT), bottom = 가장 내려간 곳(r.bottomT)이다. 신호는 허벅지 기울기(thighTiltTrace)이고
 * joints는 형식상 값이다. 세트당 반복이 적고 올라오기는 손으로 도우므로 fatigue는 없다. 기준값은 모두 임시(provisional)다.
 */
export const NORDIC_CURL_SPEC: ExerciseSpec = {
  id: 'nordicCurl',
  label: '노르딕 햄스트링 컬',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: ['hipBreak', 'lowerTime'] }],
  defaultView: 'side',
  signal: { joints: HIP, restSide: 'low', trace: thighTiltTrace },
  checks: [
    { id: 'hipBreak', label: '엉덩이 꺾임', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep' },
    { id: 'lowerTime', label: '내려간 시간(초)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, HIP);
    return {
      // 내려가는 앞 80% 구간에서 어깨–엉덩이–무릎이 일직선에서 벗어난 정도의 90번째 백분위
      hipBreak: reps.map((r) => straightDeviationP90(frames, HIP, side, r.startT, r.startT + HIP_BREAK_PART * (r.bottomT - r.startT))),
      lowerTime: reps.map((r) => (r.bottomT - r.startT) / 1000),
    };
  },
};
