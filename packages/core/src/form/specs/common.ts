import type { RepTiming } from '../../session/model';
import type { Kp2, KpFrame } from '../halpe';
import { angle2d, estimateReference, FOOT_MIN_SCORE, jointIndex, REP_WINDOW_MS, MIN_SCORE, nearSide, segmentLength, signedDistance, type Side } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { median, nearestRankPercentile } from '../stats';

type Trace = { t: number; deg: number }[];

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

/**
 * 설정 신호의 시간순 값. signal.trace가 있으면 그것을, 없으면 joints 세 점(가까운 쪽) 각도를 쓴다.
 * refine·segment가 함께 쓴다. side를 주면 가까운 쪽 대신 그 쪽을 쓴다(번갈아 방식 팔별 분석용).
 */
export function signalTrace(signal: NonNullable<ExerciseSpec['signal']>, frames: KpFrame[], side?: Side): Trace {
  return signal.trace ? signal.trace(frames) : angleTrace(frames, signal.joints, side ?? nearSide(frames, signal.joints));
}

/**
 * 위팔 높이각(도): 화면 위쪽을 천장으로 보고 어깨→팔꿈치 방향이 수평에서 위로 몇 도인지.
 * 수평 0, 위로 +90, 아래로 −(최대 −90). 좌우(x) 방향은 부호 없이 본다(안쪽·바깥쪽 같음).
 * 어깨·팔꿈치만 쓰므로 엉덩이 위치(카메라 높이)와 상관없다. 점수가 낮거나 길이가 0이면 null.
 */
export function upperArmElevation(kps: Kp2[], side: Side): number | null {
  const sh = kps[jointIndex('shoulder', side)];
  const el = kps[jointIndex('elbow', side)];
  if (!sh || !el || sh.score < MIN_SCORE || el.score < MIN_SCORE) return null;
  const dx = Math.abs(el.x - sh.x);
  const up = sh.y - el.y; // 화면 y는 아래로 커진다
  if (dx === 0 && up === 0) return null;
  const v = (Math.atan2(up, dx) * 180) / Math.PI;
  return Number.isFinite(v) ? v : null;
}

/** 프레임마다 좌우 위팔 높이각의 평균(한쪽만 보이면 그쪽). 둘 다 없으면 그 프레임은 빠진다. */
export function upperArmElevationTrace(frames: KpFrame[]): Trace {
  const out: Trace = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const l = upperArmElevation(f.kps, 0);
    const r = upperArmElevation(f.kps, 1);
    if (l !== null && r !== null) out.push({ t: f.t, deg: (l + r) / 2 });
    else if (l !== null || r !== null) out.push({ t: f.t, deg: (l ?? r)! });
  }
  return out;
}

/** 시각 t ±windowMs 창의 왼쪽·오른쪽 각도 중앙값. 쓸 값이 없는 쪽은 null */
export function bothSidesAngleAt(
  frames: KpFrame[],
  joints: [Joint, Joint, Joint],
  t: number,
  windowMs: number = REP_WINDOW_MS,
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
    if (!f.kps || Math.abs(f.t - t) > REP_WINDOW_MS) continue;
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

/** 시각 t ±windowMs 창에서 프레임마다 valueOf가 낸 값의 중앙값. 쓸 값이 없으면 null */
export function windowMedianAt(
  frames: KpFrame[],
  t: number,
  valueOf: (kps: Kp2[]) => number | null,
  windowMs: number = REP_WINDOW_MS,
): number | null {
  const vals: number[] = [];
  for (const f of frames) {
    if (!f.kps || Math.abs(f.t - t) > windowMs) continue;
    const v = valueOf(f.kps);
    if (v !== null && Number.isFinite(v)) vals.push(v);
  }
  return median(vals);
}

/** 창 중앙값을 왼쪽·오른쪽 따로 낸다. 값이 없는 쪽은 null */
export function bothSidesValueAt(
  frames: KpFrame[],
  t: number,
  valueOf: (kps: Kp2[], side: Side) => number | null,
  windowMs: number = REP_WINDOW_MS,
): { left: number | null; right: number | null } {
  return {
    left: windowMedianAt(frames, t, (k) => valueOf(k, 0), windowMs),
    right: windowMedianAt(frames, t, (k) => valueOf(k, 1), windowMs),
  };
}

/**
 * 팔 벌림 각도의 좌우 차이(도, 절댓값). 팔 벌림은 joints 세 점의 2D 각도다
 * (레터럴: 엉덩이–어깨–팔꿈치, 플라이: 반대쪽 어깨–어깨–팔꿈치). 한쪽이라도 안 보이면 null.
 */
export function armSpreadDiffAt(frames: KpFrame[], joints: [Joint, Joint, Joint], t: number): number | null {
  const b = bothSidesAngleAt(frames, joints, t);
  return b.left === null || b.right === null ? null : Math.abs(b.left - b.right);
}

/** 어깨·엉덩이 점수가 충분한 쪽들의 중점(한쪽만 보이면 그쪽). 둘 중 하나라도 없으면 null */
function torsoEnds(kps: Kp2[]): { hip: { x: number; y: number }; shoulder: { x: number; y: number } } | null {
  const mid = (j: Joint) => {
    const pts = ([0, 1] as Side[]).flatMap((s) => {
      const k = kps[jointIndex(j, s)];
      return k && k.score >= MIN_SCORE ? [k] : [];
    });
    return pts.length === 0
      ? null
      : { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
  };
  const hip = mid('hip');
  const shoulder = mid('shoulder');
  return hip && shoulder ? { hip, shoulder } : null;
}

/**
 * 몸통(엉덩이 중점→어깨 중점)이 화면 수직과 이루는 부호 있는 각도(도, 오른쪽으로 기울면 +).
 * 어깨와 엉덩이가 같은 높이거나 길이가 0이어도 값은 나오며, 길이 0이면 null.
 */
export function torsoAngle(kps: Kp2[]): number | null {
  const e = torsoEnds(kps);
  if (!e) return null;
  const dx = e.shoulder.x - e.hip.x;
  const dy = e.hip.y - e.shoulder.y;
  if (Math.hypot(dx, dy) < 1e-9) return null;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/** 시간순 몸통 각도 흐름 */
export function torsoAngleTrace(frames: KpFrame[]): Trace {
  const out: Trace = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const deg = torsoAngle(f.kps);
    if (deg !== null) out.push({ t: f.t, deg });
  }
  return out;
}

/** 위팔(어깨→팔꿈치)과 몸통선(어깨→엉덩이)이 이루는 각도 흐름. 가까운 쪽 */
export function upperArmTorsoTrace(frames: KpFrame[], side: Side): Trace {
  return angleTrace(frames, ['elbow', 'shoulder', 'hip'], side);
}

/** startT~endT 구간 흐름의 최대 − 최소. 표본이 2개 미만이면 null */
export function traceRange(trace: Trace, startT: number, endT: number): number | null {
  const seg = trace.filter((p) => p.t >= startT && p.t <= endT);
  if (seg.length < 2) return null;
  const vals = seg.map((p) => p.deg);
  return Math.max(...vals) - Math.min(...vals);
}

/** 귀–어깨 거리(화면 픽셀). 둘 중 하나라도 점수가 낮으면 null */
export function earShoulderDistance(kps: Kp2[], side: Side): number | null {
  const e = kps[jointIndex('ear', side)];
  const s = kps[jointIndex('shoulder', side)];
  if (!e || !s || e.score < MIN_SCORE || s.score < MIN_SCORE) return null;
  return Math.hypot(e.x - s.x, e.y - s.y);
}

/** 두 어깨 사이 거리. 한쪽이라도 안 보이면 null */
function shoulderWidth(kps: Kp2[]): number | null {
  const l = kps[jointIndex('shoulder', 0)];
  const r = kps[jointIndex('shoulder', 1)];
  if (!l || !r || l.score < MIN_SCORE || r.score < MIN_SCORE) return null;
  return Math.hypot(l.x - r.x, l.y - r.y);
}

/**
 * 어깨 으쓱 정도: (topT 창 귀–어깨 거리 − bottomT 창 귀–어깨 거리) ÷ 어깨 너비, 좌우 평균.
 * 한쪽이라도 안 보이거나 어깨 너비를 못 구하면 null.
 */
export function shrugRatio(frames: KpFrame[], topT: number, bottomT: number): number | null {
  const width = windowMedianAt(frames, topT, shoulderWidth) ?? windowMedianAt(frames, bottomT, shoulderWidth);
  if (width === null || width < 1e-9) return null;
  const drops = ([0, 1] as Side[]).map((s) => {
    const top = windowMedianAt(frames, topT, (k) => earShoulderDistance(k, s));
    const bottom = windowMedianAt(frames, bottomT, (k) => earShoulderDistance(k, s));
    return top === null || bottom === null ? null : (top - bottom) / width;
  });
  const [l, r] = drops;
  return l === null || l === undefined || r === null || r === undefined ? null : (l + r) / 2;
}

/** startT~endT 구간 흐름의 최댓값. 표본이 없으면 null */
export function traceMax(trace: Trace, startT: number, endT: number): number | null {
  const seg = trace.filter((p) => p.t >= startT && p.t <= endT);
  return seg.length === 0 ? null : Math.max(...seg.map((p) => p.deg));
}

/** 시각 t ±windowMs 창에서 세 점 각도(가까운 쪽)의 중앙값. 쓸 값이 없으면 null */
export function angleAt(
  frames: KpFrame[],
  joints: [Joint, Joint, Joint],
  side: Side,
  t: number,
  windowMs: number = REP_WINDOW_MS,
): number | null {
  return windowMedianAt(frames, t, (k) => frameAngle(k, joints, side), windowMs);
}

/** 코가 귀보다 오른쪽이면 1, 왼쪽이면 −1. 코나 귀가 안 보이거나 x가 같으면 null */
export function faceDirection(kps: Kp2[], side: Side): 1 | -1 | null {
  const n = kps[jointIndex('nose', side)];
  const e = kps[jointIndex('ear', side)];
  if (!n || !e || n.score < MIN_SCORE || e.score < MIN_SCORE || n.x === e.x) return null;
  return n.x > e.x ? 1 : -1;
}

/** 발 중앙(엄지발가락·뒤꿈치 중점). 둘 중 하나라도 점수가 FOOT_MIN_SCORE 미만이면 null */
export function footCenter(kps: Kp2[], side: Side): { x: number; y: number } | null {
  const t = kps[jointIndex('bigToe', side)];
  const h = kps[jointIndex('heel', side)];
  if (!t || !h || t.score < FOOT_MIN_SCORE || h.score < FOOT_MIN_SCORE) return null;
  return { x: (t.x + h.x) / 2, y: (t.y + h.y) / 2 };
}

/** 그 쪽 관절 점의 점수가 MIN_SCORE 이상이면 점, 아니면 null */
function ptOf(kps: Kp2[], j: Joint, side: Side): Kp2 | null {
  const k = kps[jointIndex(j, side)];
  return k && k.score >= MIN_SCORE ? k : null;
}

/**
 * 손목 x가 귀 x보다 얼굴 방향으로 얼마나 앞인지 ÷ scale. 얼굴 방향(코가 귀보다 앞인 쪽)이 +,
 * 손목이 귀보다 뒤면 음수. 코·귀·손목이 안 보이면 null.
 */
export function wristAheadOfEar(kps: Kp2[], side: Side, scale: number): number | null {
  const face = faceDirection(kps, side);
  const w = ptOf(kps, 'wrist', side);
  const e = ptOf(kps, 'ear', side);
  if (face === null || !w || !e || scale <= 0) return null;
  return (face * (w.x - e.x)) / scale;
}

/**
 * 팔꿈치가 어깨–엉덩이 선 뒤로 넘어간 부호 있는 거리 ÷ scale(뒤가 +).
 * 앞쪽은 얼굴 방향(코–귀), 없으면 같은 쪽 발끝–뒤꿈치 방향으로 정한다. 방향을 모르거나 선이 거의 가로면 null.
 */
export function elbowBehindTorsoLine(kps: Kp2[], side: Side, scale: number): number | null {
  const s = ptOf(kps, 'shoulder', side);
  const h = ptOf(kps, 'hip', side);
  const el = ptOf(kps, 'elbow', side);
  if (!s || !h || !el || scale <= 0) return null;
  let face = faceDirection(kps, side);
  if (face === null) {
    const toe = kps[jointIndex('bigToe', side)];
    const heel = kps[jointIndex('heel', side)];
    if (toe && heel && toe.score >= FOOT_MIN_SCORE && heel.score >= FOOT_MIN_SCORE && toe.x !== heel.x) face = toe.x > heel.x ? 1 : -1;
  }
  if (face === null) return null;
  const dx = h.x - s.x;
  const dy = h.y - s.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return null;
  // 선의 법선(−dy, dx)/len 중 얼굴 방향 쪽을 앞으로 잡는다
  let nx = -dy / len;
  if (Math.abs(nx) < 0.2) return null;
  let ny = dx / len;
  if (nx * face < 0) {
    nx = -nx;
    ny = -ny;
  }
  const front = nx * (el.x - s.x) + ny * (el.y - s.y);
  return -front / scale;
}

/** (손목 y − 무릎 y) ÷ scale. 손목이 무릎보다 아래(화면 y가 큼)면 +. 점수가 낮으면 null */
export function wristBelowKnee(kps: Kp2[], side: Side, scale: number): number | null {
  const w = ptOf(kps, 'wrist', side);
  const k = ptOf(kps, 'knee', side);
  if (!w || !k || scale <= 0) return null;
  return (w.y - k.y) / scale;
}

/** 손목과 발 중앙의 수평 거리 ÷ scale. 손목이나 발 점이 안 보이면 null */
export function wristFootDistance(kps: Kp2[], side: Side, scale: number): number | null {
  const w = ptOf(kps, 'wrist', side);
  const c = footCenter(kps, side);
  if (!w || !c || scale <= 0) return null;
  return Math.abs(w.x - c.x) / scale;
}

/**
 * 앞 정강이(발목→무릎)가 화면 수직에서 앞으로 기운 각도(도, 0~90). 앞쪽은 같은 쪽 발끝–뒤꿈치(bigToe.x − heel.x) 부호로 정하고,
 * 뒤로 기운 경우는 0이다. 발 점이 안 보이면 방향을 알 수 없어 기운 크기(절댓값)를 쓴다. 점수가 낮으면 null.
 * 런지·불가리안 스플릿 스쿼트가 같이 쓴다.
 */
function shinTilt(kps: Kp2[], side: Side): number | null {
  const k = kps[jointIndex('knee', side)];
  const a = kps[jointIndex('ankle', side)];
  if (!k || !a || k.score < MIN_SCORE || a.score < MIN_SCORE) return null;
  const dy = a.y - k.y;
  if (k.x === a.x && dy === 0) return null;
  const toe = kps[jointIndex('bigToe', side)];
  const heel = kps[jointIndex('heel', side)];
  const facing = toe && heel && toe.score >= FOOT_MIN_SCORE && heel.score >= FOOT_MIN_SCORE ? Math.sign(toe.x - heel.x) : 0;
  const dx = facing === 0 ? Math.abs(k.x - a.x) : Math.max(0, facing * (k.x - a.x));
  return (Math.atan2(dx, Math.max(dy, 0)) * 180) / Math.PI;
}

/**
 * 앞뒤로 다리를 벌린 자세(런지·불가리안 스플릿 스쿼트)의 사용자 항목 값. 가까운 쪽 다리(무릎 점수 기준)가 앞다리다.
 * - shortStep: 반대 끝 창의 앞 정강이 기울기(shinTilt)
 * - backKnee: 먼 쪽 무릎과 바닥선의 거리 ÷ 정강이 길이(먼 쪽 무릎이 안 보이면 null)
 * - torsoLean: 반대 끝 창의 몸통 각도 절댓값
 */
export function splitStanceCustom(
  frames: KpFrame[],
  reps: RepTiming[],
): { shortStep: (number | null)[]; backKnee: (number | null)[]; torsoLean: (number | null)[] } {
  const near = nearSide(frames, ['hip', 'knee', 'ankle']);
  const far: Side = near === 0 ? 1 : 0;
  // 기준선·정강이 길이는 세트 전체로 한 번만 구한다
  const floor = estimateReference(frames, 'floorStanding', near);
  const shin = segmentLength(frames, 'shin', near);
  return {
    shortStep: reps.map((r) => windowMedianAt(frames, r.bottomT, (k) => shinTilt(k, near))),
    backKnee: reps.map((r) => {
      if (!floor || shin === null || shin <= 0) return null;
      return windowMedianAt(frames, r.bottomT, (k) => {
        const p = k[jointIndex('knee', far)];
        return p && p.score >= MIN_SCORE ? signedDistance(p, floor) / shin : null;
      });
    }),
    torsoLean: reps.map((r) => {
      const v = windowMedianAt(frames, r.bottomT, torsoAngle);
      return v === null ? null : Math.abs(v);
    }),
  };
}

/**
 * 허벅지 기울기 흐름(노르딕 컬 뒤 분석 신호): 가까운 쪽(nearSide(shoulder·hip·knee)) 무릎→엉덩이 선이
 * 화면 수직과 이루는 각도(도, 0~90, atan2(|dx|, |dy|)). 무릎 꿇고 선 자세 약 0~10°, 바닥 근처 약 70~80°.
 * 발목은 쓰지 않는다(발을 걸면 가려짐). 점수가 낮거나 두 점이 겹치는 프레임은 빠진다.
 * 실시간 세기는 MediaPipe world 좌표의 3D 각이라 측면 촬영이면 비슷하지만 같은 값은 아니다.
 */
export function thighTiltTrace(frames: KpFrame[]): Trace {
  const side = nearSide(frames, ['shoulder', 'hip', 'knee']);
  const out: Trace = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const h = f.kps[jointIndex('hip', side)];
    const k = f.kps[jointIndex('knee', side)];
    if (!h || !k || h.score < MIN_SCORE || k.score < MIN_SCORE) continue;
    const dx = Math.abs(h.x - k.x);
    const dy = Math.abs(h.y - k.y);
    if (dx === 0 && dy === 0) continue;
    out.push({ t: f.t, deg: (Math.atan2(dx, dy) * 180) / Math.PI });
  }
  return out;
}

/**
 * startT~endT 구간에서 세 점 각도(가까운 쪽 side)가 일직선(180°)에서 벗어난 정도 abs(180 − deg)의
 * nearest-rank 90번째 백분위(도). 기준 자세를 빼지 않는다(플랭크 hipShift와 다른 점). 표본이 없으면 null.
 */
export function straightDeviationP90(
  frames: KpFrame[],
  joints: [Joint, Joint, Joint],
  side: Side,
  startT: number,
  endT: number,
): number | null {
  const dev = angleTrace(frames, joints, side)
    .filter((p) => p.t >= startT && p.t <= endT)
    .map((p) => Math.abs(180 - p.deg));
  return nearestRankPercentile(dev, 0.9);
}

/** 손목 높이 내림: 바닥 찾기 여유, 꼭대기 찾기 최대 거리, 시작으로 보는 폭 비율, 반복으로 보는 최소 폭(팔 길이 비율) */
const WRIST_PAD_MS = 300;
const WRIST_TOP_LOOKBACK_MS = 3000;
const WRIST_START_FRAC = 0.15;
const WRIST_MIN_ROM = 0.2;

/**
 * 손목 높이(화면 y)로 잰 반복별 내림 시간(ms). 바·덤벨은 손에 쥐어 손목 높이가 곧 무게 높이다.
 * 팔꿈치 각도는 카메라 위치에 따라 크게 흔들려(바 끝 낮은 곳에서 찍으면 바닥 각도가 16~30°로 나옴) 헛경보가 났다(2026-12-28).
 * 바닥 = 반복 구간 ±0.3초 안 손목이 가장 낮은 곳. 꼭대기 = 바닥 전 3초 안(앞 반복 바닥 뒤) 가장 높은 곳이라
 * 반복 시작 시각이 틀어져도 바르게 잡는다. 꼭대기에서 폭의 15%만큼 내려간 뒤부터 바닥까지 잰다(팔꿈치 15°와 같은 뜻).
 * 폭이 팔 길이(위팔+아래팔)의 20% 미만이거나 손목이 안 보이면 null.
 */
export function wristDescentMs(frames: KpFrame[], reps: RepTiming[], side: Side): (number | null)[] {
  const wi = jointIndex('wrist', side);
  const pts: { t: number; y: number }[] = [];
  for (const f of frames) {
    const w = f.kps?.[wi];
    if (w && w.score >= MIN_SCORE) pts.push({ t: f.t, y: w.y });
  }
  const upper = segmentLength(frames, 'upperArm', side);
  const fore = segmentLength(frames, 'forearm', side);
  const arm = upper !== null && fore !== null ? upper + fore : null;
  let prevBottom = -Infinity;
  return reps.map((r) => {
    if (arm === null || arm <= 0) return null;
    const seg = pts.filter((p) => p.t >= r.startT - WRIST_PAD_MS && p.t <= r.endT + WRIST_PAD_MS);
    if (seg.length === 0) return null;
    let bottom = seg[0]!;
    for (const p of seg) if (p.y > bottom.y) bottom = p;
    const lo = Math.max(prevBottom, bottom.t - WRIST_TOP_LOOKBACK_MS);
    prevBottom = bottom.t;
    const before = pts.filter((p) => p.t > lo && p.t <= bottom.t);
    let top = before[0] ?? bottom;
    for (const p of before) if (p.y < top.y) top = p;
    const rom = bottom.y - top.y;
    if (rom < WRIST_MIN_ROM * arm) return null;
    const start = before.find((p) => p.t >= top.t && p.y >= top.y + WRIST_START_FRAC * rom) ?? top;
    return bottom.t - start.t;
  });
}
