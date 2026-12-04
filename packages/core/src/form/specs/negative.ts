import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace, thirdsTimeRatio } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];

/**
 * 네거티브 턱걸이 설정(맨몸, 정면). 쉬는 자세가 위(팔 굽힘)라 엔진 기준으로
 * top = 위, bottom = 다 내려온 매달림, 'descent' 구간 = 내려오기다.
 */
export const NEGATIVE_SPEC: ExerciseSpec = {
  id: 'negative',
  label: '네거티브',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'front', checks: ['descent', 'endExtension', 'startHeight', 'endDrop'] }],
  defaultView: 'front',
  signal: { joints: ELBOW, restSide: 'low' },
  checks: [
    {
      id: 'descent',
      label: '빠른 내림',
      tier: 'judge',
      source: 'provisional',
      kind: 'tempo',
      joints: ELBOW,
      phase: 'descent',
      startDropDeg: 15,
      op: 'lt',
      // 데이터셋 검토(2026-12-04): tempo가 15° 벗어난 뒤부터 재서 짧게 나와 5000×(1−15/115)≈4300으로 보정
      thresholdMs: 4300,
      aggregate: 'perRep',
    },
    { id: 'endExtension', label: '끝까지 안 내려옴', tier: 'judge', source: 'paper', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'lt', threshold: 158 },
    {
      id: 'startHeight',
      label: '시작 높이 부족',
      tier: 'guide',
      source: 'paper',
      kind: 'contact',
      point: 'nose',
      ref: 'bar',
      scale: 'forearm',
      at: 'top',
      op: 'lt',
      threshold: 0,
    },
    { id: 'endDrop', label: '마지막에 툭', tier: 'guide', source: 'provisional', kind: 'custom', op: 'lt', threshold: 0.5, aggregate: 'perRep' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ELBOW);
    const trace = angleTrace(frames, ELBOW, side);
    return {
      // 내림 구간(startT~bottomT)만 각도 범위로 셋으로 나눠 마지막 1/3 ÷ 첫 1/3 시간
      endDrop: reps.map((r) => thirdsTimeRatio(trace, r.startT, r.bottomT)),
    };
  },
};
