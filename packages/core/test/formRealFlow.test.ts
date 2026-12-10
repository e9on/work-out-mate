import { describe, expect, it } from 'vitest';
import { replay } from '../src/exercises/runner';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { refineRepTimings } from '../src/form/refine';
import { segmentReps } from '../src/form/segment';
import type { ExerciseSpec, View } from '../src/form/spec';
import { DEADLIFT_SPEC } from '../src/form/specs/deadlifts';
import type { RepTiming } from '../src/session/model';
import type { PoseFrame } from '../src/types';
import { bothFrames, sideBody, type Body } from './helpers/sideBody';

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));

type Prof = { lead: number; rest: number; out: number; hold: number; back: number; reps: number };
/** 0 = 쉬는 자세, 1 = 반대쪽 끝. lead 동안 쉬고, 쉼 → out → 끝 유지 → back을 reps번 */
function profile(t: number, o: Prof): number {
  if (t < o.lead) return 0;
  let u = t - o.lead;
  const per = o.rest + o.out + o.hold + o.back;
  const i = Math.floor(u / per);
  if (i >= o.reps) return 0;
  u -= i * per;
  if (u < o.rest) return 0;
  u -= o.rest;
  if (u < o.out) return ease(u / o.out);
  u -= o.out;
  if (u < o.hold) return 1;
  return 1 - ease((u - o.hold) / o.back);
}

/** 실시간 프레임(33ms)과 분석 프레임(약 15fps)을 같은 몸으로 만든다 */
function framesOf(prof: Prof, body: (p: number) => Body, opts: Parameters<typeof bothFrames>[2] = {}) {
  const total = prof.lead + prof.reps * (prof.rest + prof.out + prof.hold + prof.back) + 2000;
  const pfs: PoseFrame[] = [];
  const kfs: KpFrame[] = [];
  for (let t = 0; t <= total; t += 33) {
    const { pf, kf } = bothFrames(t, body(profile(t, prof)), opts);
    pfs.push(pf);
    if (t % 66 === 0) kfs.push(kf);
  }
  return { pfs, kfs };
}

/** 실제 카운터(replay) → RepTiming(setRunner와 같은 변환) */
function countedReps(id: Parameters<typeof replay>[0], pfs: PoseFrame[]): RepTiming[] {
  const r = replay(id, pfs);
  if (r.kind !== 'reps') throw new Error('반복 운동이 아님');
  return r.reps.map((e) => ({ index: e.index, startT: e.startT, bottomT: e.valleyT, endT: e.endT }));
}

function judgeRefined(spec: ExerciseSpec, view: View, kfs: KpFrame[], reps: RepTiming[]) {
  const refined = refineRepTimings(spec, kfs, reps);
  const items = computeRepItems(spec, view, kfs, refined);
  const j = judgeSet(spec, view, items, kfs, refined);
  return { refined, items, hits: Object.fromEntries(j.checks.map((c) => [c.id, c.hitIndexes])) as Record<string, number[]> };
}

describe('데드리프트: 바닥이 쉬는 자세', () => {
  /** p 0 = 바닥(엉덩이 각 약 80°, 몸통 수직에서 50° 숙임), p 1 = 선 자세(약 178°). 팔은 수직으로 늘어뜨림 */
  const body = (p: number) => {
    const torso = lerp(50, 0, p);
    return sideBody({ shin: lerp(20, 0, p), knee: lerp(110, 178, p), torso, flex: torso, elbow: 172 });
  };
  const prof: Prof = { lead: 1500, rest: 800, out: 1500, hold: 400, back: 1500, reps: 5 };

  it('합성 몸의 엉덩이 각은 바닥 약 80°, 선 자세 약 178°다', () => {
    const hipAngle = (b: Body) => {
      const [s, h, k] = [b.shoulder!, b.hip!, b.knee!];
      const a1 = Math.atan2(s[1] - h[1], s[0] - h[0]);
      const a2 = Math.atan2(k[1] - h[1], k[0] - h[0]);
      const d = Math.abs(((a1 - a2) * 180) / Math.PI);
      return d > 180 ? 360 - d : d;
    };
    expect(hipAngle(body(0))).toBeCloseTo(80, 0);
    expect(hipAngle(body(1))).toBeCloseTo(178, 0);
  });

  it('실제 카운터가 바닥→선 자세→바닥 5번을 5회로 센다', () => {
    const { pfs } = framesOf(prof, body);
    expect(replay('deadlift', pfs).count).toBe(5);
  });

  it('다듬은 시각으로 판정하면 정상 자세에서 lockout·hipsFirst가 걸리지 않는다', () => {
    const { pfs, kfs } = framesOf(prof, body);
    const reps = countedReps('deadlift', pfs);
    expect(reps).toHaveLength(5);
    const { hits, items, refined } = judgeRefined(DEADLIFT_SPEC, 'side', kfs, reps);
    // bottom은 선 자세(반대쪽 끝)
    for (const it of items) expect(it.values.lockout).toBeGreaterThan(170);
    for (const r of refined) expect(r.startT).toBeLessThan(r.bottomT);
    expect(items.every((it) => it.values.hipsFirst !== null)).toBe(true);
    expect(hits.lockout).toEqual([]);
    expect(hits.hipsFirst).toEqual([]);
  });

  it('선 자세에서 엉덩이를 덜 펴면(150°) lockout이 걸린다', () => {
    const half = (p: number) => {
      const torso = lerp(50, 22, p);
      return sideBody({ shin: lerp(20, 0, p), knee: lerp(110, 178, p), torso, flex: torso, elbow: 172 });
    };
    const { pfs, kfs } = framesOf(prof, half);
    const reps = countedReps('deadlift', pfs);
    expect(reps.length).toBeGreaterThan(0);
    expect(judgeRefined(DEADLIFT_SPEC, 'side', kfs, reps).hits.lockout).toHaveLength(reps.length);
  });

  it('오프라인 segmentReps도 5회다', () => {
    const { kfs } = framesOf(prof, body);
    expect(segmentReps(kfs, DEADLIFT_SPEC, 'side')).toHaveLength(5);
  });
});
