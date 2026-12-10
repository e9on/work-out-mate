import { jointIndex, MIN_SCORE, nearSide, type Side } from '../geometry';
import type { KpFrame } from '../halpe';
import type { ExerciseSpec, Joint } from '../spec';
import { angleTrace } from './common';

const BODY: [Joint, Joint, Joint] = ['shoulder', 'hip', 'ankle'];
/** 처음 이 시간 동안의 중앙값을 기준 자세로 삼는다(ms) */
const BASELINE_MS = 1000;

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** 엉덩이 각도가 처음 1초 중앙값에서 벗어난 정도의 90번째 백분위(도). 기준을 못 잡으면 null */
function hipShift(frames: KpFrame[], side: Side, startT: number, endT: number): number | null {
  const seg = angleTrace(frames, BODY, side).filter((p) => p.t >= startT && p.t <= endT);
  const base = median(seg.filter((p) => p.t <= startT + BASELINE_MS).map((p) => p.deg));
  if (base === null) return null;
  const dev = seg.map((p) => Math.abs(p.deg - base)).sort((a, b) => a - b);
  // 가장 가까운 순위(nearest-rank) 방식 90번째 백분위
  return dev[Math.ceil(dev.length * 0.9) - 1]!;
}

/** 위팔(어깨→팔꿈치)이 화면 수직과 이루는 각도(도, 0~90)의 구간 중앙값. 쓸 프레임이 없으면 null */
function elbowUnder(frames: KpFrame[], side: Side, startT: number, endT: number): number | null {
  const vals: number[] = [];
  for (const f of frames) {
    if (!f.kps || f.t < startT || f.t > endT) continue;
    const s = f.kps[jointIndex('shoulder', side)];
    const e = f.kps[jointIndex('elbow', side)];
    if (!s || !e || s.score < MIN_SCORE || e.score < MIN_SCORE) continue;
    const dx = Math.abs(e.x - s.x);
    const dy = Math.abs(e.y - s.y);
    if (dx === 0 && dy === 0) continue;
    vals.push((Math.atan2(dx, dy) * 180) / Math.PI);
  }
  return median(vals);
}

/**
 * 플랭크 설정(맨몸, 측면, 버티기). 세트 전체를 가짜 반복 하나로 본다(매달리기와 같다).
 * 쉬는 자세는 몸이 펴진 자세(어깨–엉덩이–발목 각도 큼)라 신호 restSide는 high다.
 */
export const PLANK_SPEC: ExerciseSpec = {
  id: 'plank',
  label: '플랭크',
  equipment: 'bodyweight',
  unilateral: false,
  kind: 'hold',
  views: [{ view: 'side', checks: ['hipShift', 'elbowUnder', 'holdTime'] }],
  defaultView: 'side',
  signal: { joints: BODY, restSide: 'high' },
  checks: [
    { id: 'hipShift', label: '엉덩이 처짐·들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 10, aggregate: 'perRep' },
    { id: 'elbowUnder', label: '팔꿈치 위치', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep' },
    { id: 'holdTime', label: '버틴 시간(초)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
  ],
  computeCustom(frames, reps) {
    const side = nearSide(frames, ['shoulder', 'elbow', 'hip', 'ankle']);
    return {
      hipShift: reps.map((r) => hipShift(frames, side, r.startT, r.endT)),
      elbowUnder: reps.map((r) => elbowUnder(frames, side, r.startT, r.endT)),
      holdTime: reps.map((r) => (r.endT - r.startT) / 1000),
    };
  },
};
