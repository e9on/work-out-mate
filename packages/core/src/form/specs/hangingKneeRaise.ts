import { jointIndex, MIN_SCORE, nearSide, type Side } from '../geometry';
import type { KpFrame } from '../halpe';
import type { ExerciseSpec, Joint } from '../spec';
import { traceRange } from './common';

const HIP: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];

/** 어깨→손목 선이 화면 수직과 이루는 부호 있는 각도(도) 흐름: atan2(wrist.x − shoulder.x, shoulder.y − wrist.y) */
function hangLineTrace(frames: KpFrame[], side: Side): { t: number; deg: number }[] {
  const out: { t: number; deg: number }[] = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const s = f.kps[jointIndex('shoulder', side)];
    const w = f.kps[jointIndex('wrist', side)];
    if (!s || !w || s.score < MIN_SCORE || w.score < MIN_SCORE) continue;
    if (s.x === w.x && s.y === w.y) continue;
    out.push({ t: f.t, deg: (Math.atan2(w.x - s.x, s.y - w.y) * 180) / Math.PI });
  }
  return out;
}

/**
 * 행잉 니 레이즈(맨몸, 측면). 쉬는 자세는 몸을 편 매달림(엉덩이 각 약 175°)이라 restSide high,
 * top = 편 매달림(r.startT), bottom = 무릎을 든 끝(r.bottomT)이다. 기준값은 모두 임시(provisional)다.
 */
export const HANGING_KNEE_RAISE_SPEC: ExerciseSpec = {
  id: 'hangingKneeRaise',
  label: '행잉 니 레이즈',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: ['raiseHeight', 'swing', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: HIP, restSide: 'high' },
  checks: [
    // 무릎이 엉덩이 높이(엉덩이 각 약 90°) + 10
    { id: 'raiseHeight', label: '덜 올림', tier: 'guide', source: 'provisional', kind: 'angle', joints: HIP, at: 'bottom', op: 'gt', threshold: 100 },
    { id: 'swing', label: '몸 흔들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep' },
    { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ['shoulder', 'elbow', 'wrist', 'hip', 'knee']);
    const trace = hangLineTrace(frames, side);
    return {
      // 한 반복 동안 어깨→손목 선(매달린 팔)이 흔들린 범위(최대 − 최소)
      swing: reps.map((r) => traceRange(trace, r.startT, r.endT)),
    };
  },
};
