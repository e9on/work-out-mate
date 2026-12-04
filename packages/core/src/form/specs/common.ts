import type { RepTiming } from '../../session/model';
import type { Kp2, KpFrame } from '../halpe';
import { jointIndex, MIN_SCORE, type Side } from '../geometry';
import type { Joint } from '../spec';

/** 반복 값 창(±ms). 엔진의 WINDOW_MS와 같다. */
const WINDOW_MS = 150;

type Trace = { t: number; deg: number }[];

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** b를 꼭짓점으로 하는 2D 각도(도, 0~180). 길이 0이면 NaN */
function angle2d(a: Kp2, b: Kp2, c: Kp2): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const nu = Math.hypot(ux, uy);
  const nv = Math.hypot(vx, vy);
  if (nu === 0 || nv === 0) return NaN;
  const cos = (ux * vx + uy * vy) / (nu * nv);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

/** 세 점 점수가 모두 MIN_SCORE 이상이면 그 각도, 아니면 null */
function frameAngle(kps: Kp2[], joints: [Joint, Joint, Joint], side: Side): number | null {
  const [a, b, c] = joints.map((j) => kps[jointIndex(j, side)]);
  if (!a || !b || !c || a.score < MIN_SCORE || b.score < MIN_SCORE || c.score < MIN_SCORE) return null;
  const v = angle2d(a, b, c);
  return Number.isFinite(v) ? v : null;
}

/** 시간순 각도 흐름. 점수가 낮거나 사람이 없는 프레임은 빠진다. */
export function angleTrace(frames: KpFrame[], joints: [Joint, Joint, Joint], side: Side): Trace {
  const out: Trace = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const deg = frameAngle(f.kps, joints, side);
    if (deg !== null) out.push({ t: f.t, deg });
  }
  return out;
}

/** 시각 t ±windowMs 창의 왼쪽·오른쪽 각도 중앙값. 쓸 값이 없는 쪽은 null */
export function bothSidesAngleAt(
  frames: KpFrame[],
  joints: [Joint, Joint, Joint],
  t: number,
  windowMs: number = WINDOW_MS,
): { left: number | null; right: number | null } {
  const vals: [number[], number[]] = [[], []];
  for (const f of frames) {
    if (!f.kps || Math.abs(f.t - t) > windowMs) continue;
    for (const s of [0, 1] as Side[]) {
      const v = frameAngle(f.kps, joints, s);
      if (v !== null) vals[s].push(v);
    }
  }
  return { left: median(vals[0]), right: median(vals[1]) };
}

/**
 * 반복 구간(startT~endT)에서 극값(min 또는 max)을 찾고, bottomT에 가장 가까운 표본에서
 * 양쪽으로 극값±marginDeg 안에 연속으로 머문 시간(ms)을 낸다.
 * 시간은 표본이 대표하는 구간 기준이라 연속 구간 양 끝에 바깥 이웃까지 간격의 절반씩 더한다.
 * 구간에 표본이 없거나 bottomT 표본이 극값 근처가 아니면 null.
 */
export function dwellNearExtremeMs(trace: Trace, rep: RepTiming, marginDeg: number, mode: 'min' | 'max'): number | null {
  const seg = trace.filter((p) => p.t >= rep.startT && p.t <= rep.endT);
  if (seg.length === 0) return null;
  const extreme = mode === 'min' ? Math.min(...seg.map((p) => p.deg)) : Math.max(...seg.map((p) => p.deg));
  const near = (p: { deg: number }) => Math.abs(p.deg - extreme) <= marginDeg;
  let c = 0;
  for (let i = 1; i < seg.length; i++) {
    if (Math.abs(seg[i]!.t - rep.bottomT) < Math.abs(seg[c]!.t - rep.bottomT)) c = i;
  }
  if (!near(seg[c]!)) return null;
  let l = c;
  let r = c;
  while (l > 0 && near(seg[l - 1]!)) l--;
  while (r < seg.length - 1 && near(seg[r + 1]!)) r++;
  // 표본은 구간을 대표하므로 양 끝에서 바깥 이웃까지 간격의 절반씩 더한다.
  // 바깥 이웃이 없으면 안쪽 이웃 간격의 절반, 표본이 하나뿐이고 이웃도 없으면 더하지 않는다.
  const half = (a: number, b: number) => (b >= 0 && b < seg.length ? Math.abs(seg[a]!.t - seg[b]!.t) / 2 : null);
  const left = half(l, l - 1) ?? half(l, l + 1) ?? 0;
  const right = half(r, r + 1) ?? half(r, r - 1) ?? 0;
  return seg[r]!.t - seg[l]!.t + left + right;
}

/**
 * 어깨–발목 선에서 엉덩이까지의 부호 있는 거리 ÷ 어깨–엉덩이 길이. 화면 아래쪽(처짐)이 +.
 * 시각 t ±150ms 창 중앙값. 점수가 낮거나 길이가 0이면 null.
 */
export function bodyLineDeviation(frames: KpFrame[], side: Side, t: number): number | null {
  const vals: number[] = [];
  for (const f of frames) {
    if (!f.kps || Math.abs(f.t - t) > WINDOW_MS) continue;
    const s = f.kps[jointIndex('shoulder', side)];
    const h = f.kps[jointIndex('hip', side)];
    const a = f.kps[jointIndex('ankle', side)];
    if (!s || !h || !a || s.score < MIN_SCORE || h.score < MIN_SCORE || a.score < MIN_SCORE) continue;
    const dx = a.x - s.x;
    const dy = a.y - s.y;
    const len = Math.hypot(dx, dy);
    const torso = Math.hypot(h.x - s.x, h.y - s.y);
    if (len < 1e-9 || torso < 1e-9) continue;
    // 선의 법선 중 화면 아래쪽(+y)을 향하는 쪽 기준 거리
    let nx = -dy / len;
    let ny = dx / len;
    if (ny < 0 || (ny === 0 && nx < 0)) {
      nx = -nx;
      ny = -ny;
    }
    vals.push((nx * (h.x - s.x) + ny * (h.y - s.y)) / torso);
  }
  return median(vals);
}

/** 시각 t에서 trace를 선형 보간한 각도가 level을 처음 지나는 시각. 지나지 않으면 null */
function crossingTime(seg: Trace, level: number): number | null {
  const sign = Math.sign(seg[seg.length - 1]!.deg - seg[0]!.deg);
  for (let i = 0; i < seg.length; i++) {
    const p = seg[i]!;
    if ((p.deg - level) * sign >= 0) {
      if (i === 0) return p.t;
      const q = seg[i - 1]!;
      const f = (level - q.deg) / (p.deg - q.deg);
      return q.t + f * (p.t - q.t);
    }
  }
  return null;
}

/**
 * startT~endT 구간에서 시작 각도부터 끝 각도까지의 범위를 셋으로 나눠
 * (마지막 1/3 통과 시간) ÷ (첫 1/3 통과 시간)을 낸다. 구간에 표본이 2개 미만이거나
 * 시작·끝 각도가 같으면 null.
 */
export function thirdsTimeRatio(trace: Trace, startT: number, endT: number): number | null {
  const seg = trace.filter((p) => p.t >= startT && p.t <= endT);
  if (seg.length < 2) return null;
  const a0 = seg[0]!.deg;
  const a1 = seg[seg.length - 1]!.deg;
  if (Math.abs(a1 - a0) < 1e-9) return null;
  const t1 = crossingTime(seg, a0 + (a1 - a0) / 3);
  const t2 = crossingTime(seg, a0 + ((a1 - a0) * 2) / 3);
  if (t1 === null || t2 === null) return null;
  const first = t1 - seg[0]!.t;
  const last = seg[seg.length - 1]!.t - t2;
  return first <= 0 ? null : last / first;
}

/** 버티기 세트를 반복 1개로 취급하는 가짜 반복 */
export function holdPseudoRep(startT: number, endT: number): RepTiming {
  return { index: 0, startT, bottomT: (startT + endT) / 2, endT };
}
