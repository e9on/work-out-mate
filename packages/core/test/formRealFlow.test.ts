import { describe, expect, it } from 'vitest';
import { replay } from '../src/exercises/runner';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { refineRepTimings } from '../src/form/refine';
import { segmentReps } from '../src/form/segment';
import type { ExerciseSpec, View } from '../src/form/spec';
import { DEADLIFT_SPEC } from '../src/form/specs/deadlifts';
import { DUMBBELL_FLY_SPEC } from '../src/form/specs/dumbbellFly';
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

  /**
   * 서서 standMs 기다림 → 1초 숙여 바닥 → 바닥 1초 → 5회(올림 1.5초, 위 0.4초, 내림 1.5초, 바닥 0.6초).
   * 바닥 자세는 몸통 숙임·무릎 각으로 정하고, 선 자세는 같다(약 178°).
   */
  function standThenLift(standMs: number, floorTorso: number, floorKnee: number): PoseFrame[] {
    const b = (p: number) => {
      const torso = lerp(floorTorso, 0, p);
      return sideBody({ shin: lerp(20, 0, p), knee: lerp(floorKnee, 178, p), torso, flex: torso, elbow: 172 });
    };
    const per = 600 + 1500 + 400 + 1500;
    const at = (t: number): number => {
      if (t < standMs) return 1;
      if (t < standMs + 1000) return 1 - ease((t - standMs) / 1000);
      let u = t - standMs - 2000;
      if (u < 0) return 0;
      const i = Math.floor(u / per);
      if (i >= 5) return 0;
      u -= i * per;
      if (u < 1500) return ease(u / 1500);
      u -= 1500;
      if (u < 400) return 1;
      u -= 400;
      if (u < 1500) return 1 - ease(u / 1500);
      return 0;
    };
    const pfs: PoseFrame[] = [];
    for (let t = 0; t <= standMs + 2000 + 5 * per + 2000; t += 33) pfs.push(bothFrames(t, b(at(t))).pf);
    return pfs;
  }
  // [바닥 엉덩이 각, 몸통 숙임, 무릎 각]
  const FLOORS = [[80, 50, 110], [90, 40, 110], [100, 35, 115], [110, 30, 120], [120, 25, 125]] as const;

  it.each(FLOORS)('4초 서 있다가 바닥 엉덩이 각 %i°에서 시작해도 5회를 센다', (_hip, torso, knee) => {
    expect(replay('deadlift', standThenLift(4000, torso, knee)).count).toBe(5);
  });

  it.each(FLOORS)('1초만 서 있다가 바닥 엉덩이 각 %i°에서 시작해도 5회를 센다', (_hip, torso, knee) => {
    expect(replay('deadlift', standThenLift(1000, torso, knee)).count).toBe(5);
  });
});

describe('덤벨 플라이: 카메라 높이와 상관없는 부호 있는 높이각 신호', () => {
  const rad = (d: number) => (d * Math.PI) / 180;
  /**
   * 발 쪽(또는 머리 쪽)에서 본 누운 몸. bL·bR은 좌우 위팔이 천장(화면 위) 방향에서 바깥으로 벌어진 각:
   * 0 = 위로 모음, 90 = 수평, 100 = 수평 아래 10°(높이각 −10°), 75 = 수평 위 15°(높이각 +15°).
   * world는 누운 몸(몸통이 z 방향 수평)이라 lyingReady가 참이다.
   * hipDy는 깊이 1m당 화면에서 아래(+)로 밀리는 정도다. 카메라가 발 쪽 위에 있으면 엉덩이가 어깨 아래(+),
   * 머리 쪽 위에서 보면 어깨 위(−), 벤치 높이면 0이다. 어깨·팔꿈치는 같은 깊이라 높이각은 그대로다.
   */
  function flyFrames(t: number, bL: number, bR: number, hipDy: number, hipScore = 0.9): { pf: PoseFrame; kf: KpFrame } {
    const blank = () => ({ x: 0, y: 0, z: 0, visibility: 0 });
    const image = Array.from({ length: 33 }, blank);
    const world = Array.from({ length: 33 }, blank);
    const kps = Array.from({ length: 26 }, () => ({ x: 0, y: 0, score: 0 }));
    const MPI: Record<string, [number, number]> = { shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28] };
    const HPI: Record<string, [number, number]> = { shoulder: [5, 6], elbow: [7, 8], wrist: [9, 10], hip: [11, 12], knee: [13, 14], ankle: [15, 16] };
    for (const s of [0, 1] as const) {
      const sg = s === 0 ? 1 : -1;
      const b = s === 0 ? bL : bR;
      const sh: [number, number] = [0.2 * sg, 0];
      const el: [number, number] = [sh[0] + 0.3 * Math.sin(rad(b)) * sg, -0.3 * Math.cos(rad(b))];
      const wr: [number, number] = [el[0] + 0.27 * Math.sin(rad(b - 15)) * sg, el[1] - 0.27 * Math.cos(rad(b - 15))];
      // [화면 평면 좌표, 발 쪽으로의 깊이(m)]
      const pts: Record<string, [[number, number], number]> = {
        shoulder: [sh, 0], elbow: [el, 0], wrist: [wr, 0], hip: [[0.12 * sg, 0], 0.5], knee: [[0.12 * sg, 0], 0.95], ankle: [[0.12 * sg, 0], 1.4],
      };
      for (const [k, [p, depth]] of Object.entries(pts)) {
        const iy = 0.4 + p[1] * 0.6 + depth * hipDy;
        const sc = k === 'hip' ? hipScore : 0.9;
        image[MPI[k]![s]] = { x: 0.5 + p[0] * 0.6, y: iy, z: 0, visibility: 0.9 };
        world[MPI[k]![s]] = { x: p[0], y: p[1], z: depth, visibility: 0.9 };
        kps[HPI[k]![s]] = { x: 500 + p[0] * 600, y: iy * 1000, score: sc };
      }
    }
    return { pf: { t, image, world }, kf: { t, kps } };
  }

  /** 위 b = −5에서 바닥(좌 botL, 우 botR)까지 1.5초 내림, 0.3초 머묾, 1.2초 올림 × 5 */
  function run(botL: number, botR: number, hipDy: number, view: View = 'feet', hipScore = 0.9) {
    const prof: Prof = { lead: 2500, rest: 800, out: 1500, hold: 300, back: 1200, reps: 5 };
    const total = prof.lead + prof.reps * (prof.rest + prof.out + prof.hold + prof.back) + 2000;
    const pfs: PoseFrame[] = [];
    const kfs: KpFrame[] = [];
    for (let t = 0; t <= total; t += 33) {
      const p = profile(t, prof);
      const { pf, kf } = flyFrames(t, lerp(-5, botL, p), lerp(-5, botR, p), hipDy, hipScore);
      pfs.push(pf);
      if (t % 66 === 0) kfs.push(kf);
    }
    const reps = countedReps('dumbbellFly', pfs);
    return { reps, kfs, ...judgeRefined(DUMBBELL_FLY_SPEC, view, kfs, reps) };
  }

  // [이름, 엉덩이 화면 밀림, 보기]
  const CAMS = [
    ['발 쪽 높은 카메라', 0.25, 'feet'],
    ['머리 쪽 높은 카메라(엉덩이가 어깨 위로 보임)', -0.25, 'head'],
    ['벤치 높이 카메라', 0, 'feet'],
    ['엉덩이–어깨 차이가 작음', 0.05, 'feet'],
  ] as const;

  it.each(CAMS)('%s: 수평 아래 10° 정상 반복 5회는 depth·bounce·symmetry가 걸리지 않는다', (_n, hipDy, view) => {
    const r = run(100, 100, hipDy, view);
    expect(r.reps).toHaveLength(5);
    for (const it of r.items) {
      // 높이각(도): 수평 아래 10°
      expect(it.values.depth).toBeCloseTo(-10, 0);
      expect(it.values.bounce).not.toBeNull();
      expect(it.values.symmetry).toBeCloseTo(0, 0);
    }
    expect(r.hits.depth).toEqual([]);
    expect(r.hits.bounce).toEqual([]);
    expect(r.hits.symmetry).toEqual([]);
  });

  it.each(CAMS)('%s: 수평 위 15°에서 멈춘 반복은 depth가 걸린다', (_n, hipDy, view) => {
    const r = run(75, 75, hipDy, view);
    expect(r.reps).toHaveLength(5);
    expect(r.hits.depth).toHaveLength(5);
  });

  it.each(CAMS)('%s: 오프라인 segmentReps도 5회다', (_n, hipDy, view) => {
    const r = run(100, 100, hipDy, view);
    expect(segmentReps(r.kfs, DUMBBELL_FLY_SPEC, view)).toHaveLength(5);
  });

  it('좌 수평 아래 10°·우 수평 위 10°면 symmetry ≈ 20이고 걸린다', () => {
    const r = run(100, 80, 0.25);
    for (const it of r.items) expect(it.values.symmetry).toBeCloseTo(20, 0);
    expect(r.hits.symmetry).toHaveLength(5);
  });

  it('엉덩이가 안 보여도 높이각은 어깨·팔꿈치만 쓰므로 bounce를 낸다', () => {
    const r = run(100, 100, -0.25, 'head', 0);
    for (const it of r.items) expect(it.values.bounce).not.toBeNull();
    expect(r.hits.bounce).toEqual([]);
  });
});
