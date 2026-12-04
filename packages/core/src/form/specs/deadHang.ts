import { jointIndex, MIN_SCORE, type Side } from '../geometry';
import type { KpFrame } from '../halpe';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace } from './common';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];
const BENT_BELOW_DEG = 158;

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** 점수가 충분한 양쪽 관절점의 중점(한쪽만 보이면 그쪽). 없으면 null */
function midpoint(f: KpFrame, joint: Joint): { x: number; y: number } | null {
  if (!f.kps) return null;
  const pts = ([0, 1] as Side[]).flatMap((s) => {
    const k = f.kps![jointIndex(joint, s)];
    return k && k.score >= MIN_SCORE ? [k] : [];
  });
  if (pts.length === 0) return null;
  return { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
}

/** 구간 프레임 중 팔꿈치 각도(좌우 평균, 한쪽만 보이면 그쪽)가 158 미만인 비율. 쓸 프레임이 없으면 null */
function bentElbowRatio(frames: KpFrame[], startT: number, endT: number): number | null {
  const byT = new Map<number, number[]>();
  for (const s of [0, 1] as Side[]) {
    for (const p of angleTrace(frames, ELBOW, s)) {
      if (p.t < startT || p.t > endT) continue;
      byT.set(p.t, [...(byT.get(p.t) ?? []), p.deg]);
    }
  }
  if (byT.size === 0) return null;
  let bent = 0;
  for (const degs of byT.values()) {
    if (degs.reduce((a, b) => a + b, 0) / degs.length < BENT_BELOW_DEG) bent++;
  }
  return bent / byT.size;
}

/** 구간 엉덩이 중점 x의 표준편차 ÷ 몸통 길이 중앙값. 쓸 프레임이 2개 미만이거나 몸통 길이를 못 구하면 null */
function swayRatio(frames: KpFrame[], startT: number, endT: number): number | null {
  const xs: number[] = [];
  const torsos: number[] = [];
  for (const f of frames) {
    if (f.t < startT || f.t > endT) continue;
    const hip = midpoint(f, 'hip');
    if (!hip) continue;
    xs.push(hip.x);
    const sh = midpoint(f, 'shoulder');
    if (sh) torsos.push(Math.hypot(sh.x - hip.x, sh.y - hip.y));
  }
  if (xs.length < 2) return null;
  const torso = median(torsos);
  if (torso === null || torso < 1e-9) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length);
  return sd / torso;
}

/**
 * 매달리기 설정(맨몸, 정면, 버티기). 세트 전체를 가짜 반복 하나로 본다.
 * 쉬는 자세는 팔을 편 매달림이라 신호 restSide는 high다.
 */
export const DEAD_HANG_SPEC: ExerciseSpec = {
  id: 'deadHang',
  label: '매달리기',
  equipment: 'bodyweight',
  unilateral: false,
  kind: 'hold',
  views: [{ view: 'front', checks: ['bentElbow', 'sway', 'holdTime'] }],
  defaultView: 'front',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'bentElbow', label: '팔 굽힘', tier: 'guide', source: 'paper', kind: 'custom', op: 'gt', threshold: 0.2, aggregate: 'perRep' },
    { id: 'sway', label: '몸 흔들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.15, aggregate: 'perRep' },
    { id: 'holdTime', label: '매달린 시간(초)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
  ],
  computeCustom(frames, reps) {
    return {
      bentElbow: reps.map((r) => bentElbowRatio(frames, r.startT, r.endT)),
      sway: reps.map((r) => swayRatio(frames, r.startT, r.endT)),
      holdTime: reps.map((r) => (r.endT - r.startT) / 1000),
    };
  },
};
