import type { RepTiming } from '../session/model';
import type { Kp2, KpFrame } from './halpe';
import {
  estimateReference,
  FOOT_MIN_SCORE,
  jointIndex,
  MIN_SCORE,
  nearSide,
  segmentLength,
  signedDistance,
  type Side,
} from './geometry';
import type { CheckSpec, ExerciseSpec, Joint, Op, Tier, View } from './spec';

export type SkipReason = 'noPerson' | 'lowScore' | 'noReference' | 'noScale' | 'notEnoughReps';

/** fatigue는 세트 항목이라 여기에 없다. */
export type RepItem = {
  index: number;
  bottomT: number;
  values: Record<string, number | null>;
  skipped: Record<string, SkipReason | null>;
};

export type CheckResult = {
  id: string;
  tier: Tier;
  value: number | null;
  hit: boolean;
  hitIndexes: number[];
  judged: number;
  total: number;
  skipped: SkipReason | null;
};

export type SetJudgement = { exercise: string; view: View; checks: CheckResult[] };

/** 바닥·꼭대기 값을 잡는 시간 창(±ms) */
const WINDOW_MS = 150;

type Computed = { value: number | null; skipped: SkipReason | null };

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function mean(xs: number[]): number | null {
  return xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;
}

function compare(value: number, op: Op, threshold: number): boolean {
  switch (op) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
  }
}

/** b를 꼭짓점으로 하는 2D 각도(도, 0~180) */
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

function pointOk(kps: Kp2[], joints: Joint[], side: Side): boolean {
  // 발 관절은 geometry와 같은 낮은 기준을 쓴다
  return joints.every(
    (j) => (kps[jointIndex(j, side)]?.score ?? 0) >= (j === 'bigToe' || j === 'heel' ? FOOT_MIN_SCORE : MIN_SCORE),
  );
}

function checkJoints(c: CheckSpec): Joint[] {
  if (c.kind === 'angle' || c.kind === 'tempo') return [...c.joints];
  if (c.kind === 'contact') return [c.point];
  return [];
}

/** 시각 t ±150ms 창의 프레임 값 중앙값. 창 안에 사람이 없으면 noPerson, 쓸 값이 없으면 lowScore */
function windowValue(
  frames: KpFrame[],
  t: number,
  joints: Joint[],
  side: Side,
  valueOf: (kps: Kp2[]) => number,
): Computed {
  let anyPerson = false;
  const vals: number[] = [];
  for (const f of frames) {
    if (Math.abs(f.t - t) > WINDOW_MS || !f.kps) continue;
    anyPerson = true;
    if (!pointOk(f.kps, joints, side)) continue;
    const v = valueOf(f.kps);
    if (Number.isFinite(v)) vals.push(v);
  }
  if (!anyPerson) return { value: null, skipped: 'noPerson' };
  const m = median(vals);
  return m === null ? { value: null, skipped: 'lowScore' } : { value: m, skipped: null };
}

function angleValueOf(joints: [Joint, Joint, Joint], side: Side) {
  return (k: Kp2[]) =>
    angle2d(k[jointIndex(joints[0], side)]!, k[jointIndex(joints[1], side)]!, k[jointIndex(joints[2], side)]!);
}

export function viewChecks(spec: ExerciseSpec, view: View): CheckSpec[] {
  const ids = spec.views.find((v) => v.view === view)?.checks ?? [];
  return ids.flatMap((id) => {
    const c = spec.checks.find((x) => x.id === id);
    return c ? [c] : [];
  });
}

/** sideOverride를 주면 가까운 쪽 대신 그 쪽으로 계산한다(번갈아 방식 팔별 분석용). */
export function computeRepItems(
  spec: ExerciseSpec,
  view: View,
  frames: KpFrame[],
  reps: RepTiming[],
  sideOverride?: Side,
): RepItem[] {
  const checks = viewChecks(spec, view);
  const side = sideOverride ?? nearSide(frames, checks.flatMap(checkJoints));
  const custom = checks.some((c) => c.kind === 'custom') ? (spec.computeCustom?.(frames, reps) ?? {}) : {};

  const items: RepItem[] = reps.map((r) => ({ index: r.index, bottomT: r.bottomT, values: {}, skipped: {} }));

  for (const c of checks) {
    if (c.kind === 'fatigue') continue;
    // 기준선·길이는 세트 전체로 한 번만 구한다
    const line = c.kind === 'contact' ? estimateReference(frames, c.ref, side) : null;
    const len = c.kind === 'contact' ? segmentLength(frames, c.scale, side) : null;
    reps.forEach((r, i) => {
      const item = items[i]!;
      let res: Computed;
      if (c.kind === 'custom') {
        const v = custom[c.id]?.[i] ?? null;
        res = v === null || !Number.isFinite(v) ? { value: null, skipped: 'lowScore' } : { value: v, skipped: null };
      } else if (c.kind === 'angle') {
        res = windowValue(frames, c.at === 'bottom' ? r.bottomT : r.startT, c.joints, side, angleValueOf(c.joints, side));
      } else if (c.kind === 'contact') {
        if (!line) res = { value: null, skipped: 'noReference' };
        else if (len === null || len <= 0) res = { value: null, skipped: 'noScale' };
        else {
          res = windowValue(frames, c.at === 'bottom' ? r.bottomT : r.startT, [c.point], side, (k) =>
            signedDistance(k[jointIndex(c.point, side)]!, line) / len,
          );
        }
      } else {
        res = tempoValue(c, frames, r, side);
      }
      item.values[c.id] = res.value;
      item.skipped[c.id] = res.skipped;
    });
  }
  return items;
}

function tempoValue(
  c: Extract<CheckSpec, { kind: 'tempo' }>,
  frames: KpFrame[],
  r: RepTiming,
  side: Side,
): Computed {
  const inRep = frames.filter((f) => f.t >= r.startT && f.t <= r.endT);
  if (!inRep.some((f) => f.kps)) return { value: null, skipped: 'noPerson' };
  const valueOf = angleValueOf(c.joints, side);
  const usable = (f: KpFrame) => !!f.kps && pointOk(f.kps, c.joints, side);
  if (c.phase === 'ascent') {
    // 시작 기준(바닥) 근처에서 관절이 보였을 때만 인정한다
    const seen = inRep.some((f) => Math.abs(f.t - r.bottomT) <= WINDOW_MS && usable(f));
    return seen ? { value: r.endT - r.bottomT, skipped: null } : { value: null, skipped: 'lowScore' };
  }
  // 내림: 시작 값은 startT + 창 안의 첫 유효 프레임, 변화 탐색은 bottomT 직전(f.t < bottomT)까지만
  let start: number | null = null;
  for (const f of inRep) {
    if (f.t >= r.bottomT) break;
    if (!usable(f)) continue;
    const a = valueOf(f.kps!);
    if (!Number.isFinite(a)) continue;
    if (start === null) {
      if (f.t > r.startT + WINDOW_MS) break;
      start = a;
    } else if (Math.abs(a - start) >= c.startDropDeg) return { value: r.bottomT - f.t, skipped: null };
  }
  return { value: null, skipped: 'lowScore' };
}

/** 값이 없는 이유 중 가장 먼저 나온 것. 반복이 없으면 notEnoughReps */
function firstSkip(items: RepItem[], id: string): SkipReason | null {
  if (items.length === 0) return 'notEnoughReps';
  for (const it of items) {
    const s = it.skipped[id];
    if (s) return s;
  }
  return 'lowScore';
}

export function judgeSet(
  spec: ExerciseSpec,
  view: View,
  items: RepItem[],
  frames: KpFrame[],
  reps: RepTiming[],
): SetJudgement {
  void frames;
  const checks: CheckResult[] = [];
  for (const c of viewChecks(spec, view)) {
    const base = { id: c.id, tier: c.tier, hitIndexes: [] as number[], total: items.length };

    if (c.kind === 'fatigue') {
      if (reps.length < c.minReps) {
        checks.push({ ...base, total: reps.length, value: null, hit: false, judged: 0, skipped: 'notEnoughReps' });
        continue;
      }
      const asc = reps.map((r) => r.endT - r.bottomT);
      const first = mean(asc.slice(0, 2));
      const last = mean(asc.slice(-3));
      const value = first !== null && last !== null && first > 0 ? last / first : null;
      checks.push({
        ...base,
        total: reps.length,
        value,
        hit: value !== null && c.tier !== 'info' && compare(value, c.op, c.threshold),
        judged: value === null ? 0 : reps.length,
        skipped: value === null ? 'lowScore' : null,
      });
      continue;
    }

    const op = c.op;
    const threshold = c.kind === 'tempo' ? c.thresholdMs : c.threshold;
    const aggregate = c.kind === 'tempo' || c.kind === 'custom' ? c.aggregate : 'perRep';
    const vals = items.flatMap((it) => {
      const v = it.values[c.id];
      return v === null || v === undefined ? [] : [{ index: it.index, v }];
    });
    const judged = vals.length;
    const skipped = judged === 0 ? firstSkip(items, c.id) : null;

    if (aggregate === 'perRep') {
      const hitIndexes =
        op === null || threshold === null ? [] : vals.filter((x) => compare(x.v, op, threshold)).map((x) => x.index);
      checks.push({ ...base, value: null, hit: c.tier !== 'info' && hitIndexes.length > 0, hitIndexes, judged, skipped });
    } else if (aggregate === 'setMean') {
      const value = mean(vals.map((x) => x.v));
      const hit = value !== null && c.tier !== 'info' && op !== null && threshold !== null && compare(value, op, threshold);
      checks.push({ ...base, value, hit, judged, skipped });
    } else {
      checks.push({ ...base, value: median(vals.map((x) => x.v)), hit: false, judged, skipped });
    }
  }
  return { exercise: spec.id, view, checks };
}
