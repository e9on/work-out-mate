import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HALPE, type KpFrame } from '../src/form/halpe';
import {
  SQUAT_ENABLED,
  computeSquatRepMetrics,
  judgeSquat,
  type FindingKind,
  type SquatRepMetrics,
} from '../src/form/squatRules';
import type { RepTiming } from '../src/session/model';
import { buildHalpe, squatRep, type BottomSpec } from './helpers/halpeBuilder';

const GOOD: BottomSpec = { kneeDeg: 80, kneeAnkleRatio: 1.5, heelRise: 0.05 };

/**
 * 반복 스펙 목록 → 프레임과 RepTiming (4초 간격, 하강 descentMs·상승 ascentMs).
 * 기본 내림 2400ms+올림 800ms는 빠른 반복 기준(2초)보다 길어 fastRep이 나오지 않는다. 시간을 보는 시험은 값을 직접 준다.
 */
function makeSet(specs: BottomSpec[], descentMs = 2400, ascentMs = 800) {
  const frames: KpFrame[] = [];
  const reps: RepTiming[] = [];
  specs.forEach((bottom, i) => {
    const bottomT = 2000 + i * 4000;
    const startT = bottomT - descentMs;
    const endT = bottomT + ascentMs;
    frames.push(...squatRep({ startT, bottomT, endT, bottom }));
    reps.push({ index: i + 1, startT, bottomT, endT });
  });
  return { frames, reps };
}

function run(specs: BottomSpec[], enabled: Record<FindingKind, boolean> = SQUAT_ENABLED, descentMs?: number) {
  const { frames, reps } = makeSet(specs, descentMs);
  const metrics = computeSquatRepMetrics(frames, reps);
  return { metrics, judge: judgeSquat(metrics, [], enabled) };
}

/** 측면 고정으로 기본값에서 꺼 둔 무릎 모임 판정 로직을 시험할 때 쓴다 */
const KNEE_ON: Record<FindingKind, boolean> = { ...SQUAT_ENABLED, kneeIn: true, kneeInRelative: true, heel: true };
/** 뒤꿈치 판정은 꺼 두었다(2026-12-28). 로직 회귀는 켜서 본다 */
const HEEL_ON: Record<FindingKind, boolean> = { ...SQUAT_ENABLED, heel: true };

function metric(p: Partial<SquatRepMetrics> & { index: number }): SquatRepMetrics {
  return { bottomT: p.index * 1000, kneeDeg: 80, kneeAnkleRatio: 1.5, heelRise: 0.05, descentMs: 2500, ascentMs: 1000, skipped: null, ...p };
}

describe('computeSquatRepMetrics', () => {
  it('합성 반복의 지표를 되돌려준다', () => {
    const { metrics } = run([{ kneeDeg: 80, kneeAnkleRatio: 1.5, heelRise: 0.3 }], SQUAT_ENABLED, 1600);
    expect(metrics).toHaveLength(1);
    const m = metrics[0]!;
    expect(m.index).toBe(1);
    expect(m.bottomT).toBe(2000);
    expect(m.skipped).toBeNull();
    expect(m.kneeDeg).toBeCloseTo(80, 0);
    expect(m.kneeAnkleRatio).toBeCloseTo(1.5, 1);
    expect(m.heelRise).toBeCloseTo(0.3, 1);
    expect(m.descentMs).toBeGreaterThan(1000);
    expect(m.descentMs).toBeLessThanOrEqual(1600);
    // 올림도 같은 선(서 있음-15°)까지 잰다: 합성 올림 800ms 안
    expect(m.ascentMs).toBeGreaterThan(300);
    expect(m.ascentMs).toBeLessThanOrEqual(800);
  });

  it('올림 시간이 내림처럼 늘고 준다(올림 1600ms는 800ms보다 길게 잰다)', () => {
    const asc = (a: number) => computeSquatRepMetrics(...Object.values(makeSet([GOOD, GOOD], 2400, a)) as [KpFrame[], RepTiming[]]).map((m) => m.ascentMs!);
    const short = asc(800);
    const long = asc(1600);
    for (let i = 0; i < 2; i++) expect(long[i]! - short[i]!).toBeGreaterThan(400);
  });

  it('엉덩이 x가 NaN인 프레임은 그 프레임을 뺀 것과 같은 각도 값을 낸다', () => {
    const { frames, reps } = makeSet([GOOD, GOOD]);
    const angleOf = (ms: SquatRepMetrics[]) => ms.map((m) => ({ skipped: m.skipped, kneeDeg: m.kneeDeg, kneeAnkleRatio: m.kneeAnkleRatio, heelRise: m.heelRise, trunkTibiaDeg: m.trunkTibiaDeg }));
    const bottomT = reps[0]!.bottomT;
    // 바닥 구간(±150ms) 안의 프레임 하나를 고른다
    const idx = frames.findIndex((f) => f.t >= bottomT - 50 && f.kps);
    expect(idx).toBeGreaterThan(0);
    for (const hip of [HALPE.L_HIP, HALPE.R_HIP]) {
      const withNaN = frames.map((f, i) => (i === idx ? { t: f.t, kps: f.kps!.map((p, k) => (k === hip ? { ...p, x: Number.NaN } : p)) } : f));
      const without = frames.filter((_, i) => i !== idx);
      expect(angleOf(computeSquatRepMetrics(withNaN, reps))).toEqual(angleOf(computeSquatRepMetrics(without, reps)));
    }
  });

  it('바닥 ±150ms 구간 kps가 모두 null이면 noPerson, 다른 반복은 그대로', () => {
    const { frames, reps } = makeSet([GOOD, GOOD, GOOD]);
    const f2 = frames.map((f) => (Math.abs(f.t - reps[1]!.bottomT) <= 150 ? { t: f.t, kps: null } : f));
    const m = computeSquatRepMetrics(f2, reps);
    expect(m[1]!.skipped).toBe('noPerson');
    expect(m[1]!.kneeDeg).toBeNull();
    expect(m[0]!.skipped).toBeNull();
    expect(m[2]!.skipped).toBeNull();
    expect(judgeSquat(m, []).findings).toEqual([]);
  });

  it('왼 170도/오른 80도(한쪽만 굽음)는 oneLeg, 왼 120도/오른 40도는 oneLeg 아님', () => {
    const { metrics } = run([GOOD, { ...GOOD, kneeDeg: 170, kneeDegR: 80 }, { ...GOOD, kneeDeg: 120, kneeDegR: 40 }]);
    expect(metrics[0]!.skipped).toBeNull();
    expect(metrics[1]!.skipped).toBe('oneLeg');
    expect(metrics[2]!.skipped).toBeNull();
    // 무릎 각도는 가까운 다리 하나(점수가 같으면 왼쪽) 값이다. 예전 두 다리 평균은 80
    expect(metrics[2]!.kneeDeg).toBeCloseTo(120, 0);
    expect(judgeSquat([metrics[1]!], []).findings).toEqual([]);
  });

  it('reps가 0개·1개여도 예외 없이 동작한다', () => {
    expect(computeSquatRepMetrics([], [])).toEqual([]);
    expect(judgeSquat([], [])).toEqual({ findings: [], notes: [], uncertain: [] });
    const { metrics, judge } = run([GOOD]);
    expect(metrics).toHaveLength(1);
    expect(judge.findings).toEqual([]);
    const m = computeSquatRepMetrics([], [{ index: 1, startT: 0, bottomT: 1000, endT: 2000 }]);
    expect(m[0]!.skipped).toBe('noPerson');
  });

  it('점수 0.1인 프레임과 한 프레임만 정강이가 2배로 튄 프레임은 버린다', () => {
    const { frames, reps } = makeSet([GOOD]);
    const bt = reps[0]!.bottomT;
    const win = frames.filter((f) => Math.abs(f.t - bt) <= 150);
    expect(win.length).toBeGreaterThanOrEqual(5);
    const lowT = win[0]!.t;
    const longT = win[1]!.t;
    const base = { kneeDeg: 160, kneeAnkleRatio: 0.3, heelRise: 0.9 };
    const mixed = frames.map((f) => {
      if (f.t === lowT) return buildHalpe({ ...base, t: f.t, score: 0.1 });
      if (f.t === longT) return buildHalpe({ ...base, t: f.t, shankScale: 2 });
      return f;
    });
    const m = computeSquatRepMetrics(mixed, reps)[0]!;
    expect(m.skipped).toBeNull();
    // 오염 프레임이 중앙값에 들어가도 값이 크게 변하지 않지만, 한 프레임 튐은 반드시 버려져야 하므로 길이만 튄 프레임 단독으로도 확인한다
    const onlyLong = frames.map((f) => (f.t === longT ? buildHalpe({ ...base, t: f.t, shankScale: 2 }) : f));
    const winF = onlyLong.filter((f) => Math.abs(f.t - bt) <= 150);
    expect(winF.length).toBe(win.length);
    // 바닥 구간을 전부 한 프레임 튐으로 채우면 살아남는 프레임이 없어야 한다(튄 프레임 사이가 이웃 중앙값과 다르므로)
    const spikes = frames.map((f) => (Math.abs(f.t - bt) <= 150 && ((f.t - win[0]!.t) / 50) % 2 === 0 ? buildHalpe({ ...base, t: f.t, shankScale: 2 }) : f));
    const m2 = computeSquatRepMetrics(spikes, reps)[0]!;
    expect(m2.kneeDeg).toBeCloseTo(80, 0);
    expect(m.kneeDeg).toBeCloseTo(80, 0);
    expect(m.kneeAnkleRatio).toBeCloseTo(1.5, 1);
    expect(m.heelRise).toBeCloseTo(0.05, 1);
  });

  it('천천히 짧아지는 허벅지(45도 단축)는 버리지 않는다', () => {
    // 허벅지가 1.0 -> 0.4로 서서히 줄어드는 세트. 세트 전체 중앙값 기준이면 바닥 프레임이 버려진다.
    const frames: KpFrame[] = [];
    for (let t = 0; t <= 2000; t += 50) {
      const u = Math.min(1, t / 1500);
      frames.push(buildHalpe({ t, kneeDeg: 175 - 95 * u, kneeAnkleRatio: 1 + 0.5 * u, heelRise: 0, thighScale: 1 - 0.6 * u }));
    }
    for (let t = 2050; t <= 3000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 80, kneeAnkleRatio: 1.5, heelRise: 0, thighScale: 0.4 }));
    for (let t = 3050; t <= 6000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 175, kneeAnkleRatio: 1, heelRise: 0 }));
    for (let t = -300; t < 0; t += 50) frames.unshift(buildHalpe({ t, kneeDeg: 175, kneeAnkleRatio: 1, heelRise: 0 }));
    frames.sort((a, b) => a.t - b.t);
    const m = computeSquatRepMetrics(frames, [{ index: 1, startT: 500, bottomT: 2500, endT: 3000 }])[0]!;
    expect(m.skipped).toBeNull();
    expect(m.kneeDeg).toBeCloseTo(80, 0);
  });

  it('가까운 다리(엉덩이·무릎·발목 점수가 높은 쪽)의 무릎 각도와 발만 쓴다', () => {
    const frames: KpFrame[] = [];
    const o = { kneeAnkleRatio: 1, score: 0.5, legScoreR: 0.9 };
    for (let t = 0; t <= 1000; t += 50) frames.push(buildHalpe({ ...o, t, kneeDeg: 175, heelRise: 0.0, heelRiseR: 0.1 }));
    for (let t = 1050; t <= 2000; t += 50) frames.push(buildHalpe({ ...o, t, kneeDeg: 100, kneeDegR: 80, heelRise: 0.4, heelRiseR: 0.6 }));
    const m = computeSquatRepMetrics(frames, [{ index: 1, startT: 800, bottomT: 1500, endT: 2000 }])[0]!;
    expect(m.kneeDeg).toBeCloseTo(80, 0);
    // 오른발 0.6-0.1 (두 발 평균이면 0.45)
    expect(m.heelRise).toBeCloseTo(0.5, 2);
  });

  it('먼 다리 점수가 minScore 아래여도 가까운 다리만으로 판정한다(oneLeg 판정은 건너뜀)', () => {
    const frames: KpFrame[] = [];
    const o = { kneeAnkleRatio: 1, heelRise: 0, score: 0.2, legScoreR: 0.9, footScoreR: 0.9 };
    for (let t = 0; t <= 1000; t += 50) frames.push(buildHalpe({ ...o, t, kneeDeg: 175 }));
    for (let t = 1050; t <= 2000; t += 50) frames.push(buildHalpe({ ...o, t, kneeDeg: 175, kneeDegR: 80 }));
    const m = computeSquatRepMetrics(frames, [{ index: 1, startT: 800, bottomT: 1500, endT: 2000 }])[0]!;
    expect(m.skipped).toBeNull();
    expect(m.kneeDeg).toBeCloseTo(80, 0);
    expect(m.kneeAnkleRatio).toBeNull();
  });

  describe('상체-정강이 각도(trunkTibiaDeg)', () => {
    // 바닥에서 정강이 앞 기울기: 정면 투영 builder라 x로 기운다. 무릎 간격비 1.5면 무릎이 발목보다 바깥(+x 쪽이 오른 다리)
    const rep = [{ index: 1, startT: 800, bottomT: 1500, endT: 2000 }];
    const build = (trunkDeg: number, ratio: number) => {
      const frames: KpFrame[] = [];
      for (let t = 0; t <= 1000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 175, kneeAnkleRatio: 1, heelRise: 0, legScoreR: 0.95, trunkDeg: 0 }));
      for (let t = 1050; t <= 2000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 80, kneeAnkleRatio: ratio, heelRise: 0, legScoreR: 0.95, trunkDeg }));
      return computeSquatRepMetrics(frames, rep)[0]!;
    };
    const tibiaDeg = (ratio: number) => (Math.atan2(((ratio - 1) * 200) / 2, 100) * 180) / Math.PI;

    it('상체 앞 기울기 - 정강이 앞 기울기(도)', () => {
      const m = build(40, 1.5);
      expect(m.trunkTibiaDeg).toBeCloseTo(40 - tibiaDeg(1.5), 1);
    });

    it('앞쪽은 정강이가 기운 쪽: 상체가 반대로 기울면 음수', () => {
      expect(build(-10, 1.5).trunkTibiaDeg).toBeCloseTo(-10 - tibiaDeg(1.5), 1);
    });

    it('어깨가 안 보이거나 정강이가 수직이면 null', () => {
      const frames: KpFrame[] = [];
      for (let t = 0; t <= 2000; t += 50) frames.push(buildHalpe({ t, kneeDeg: t > 1000 ? 80 : 175, kneeAnkleRatio: 1.5, heelRise: 0, legScoreR: 0.95 }));
      expect(computeSquatRepMetrics(frames, rep)[0]!.trunkTibiaDeg).toBeNull();
      expect(build(30, 1).trunkTibiaDeg).toBeNull();
    });
  });

  it('한쪽 발 점수가 0.1이면 그 발은 빼고 나머지 발로 계산한다', () => {
    const frames: KpFrame[] = [];
    for (let t = 0; t <= 1000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 175, kneeAnkleRatio: 1, heelRise: 0.0, heelRiseR: 0.0, footScoreR: 0.1 }));
    for (let t = 1050; t <= 2000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 80, kneeAnkleRatio: 1.5, heelRise: 0.3, heelRiseR: 0.9, footScoreR: 0.1 }));
    const m = computeSquatRepMetrics(frames, [{ index: 1, startT: 800, bottomT: 1500, endT: 2000 }])[0]!;
    expect(m.heelRise).toBeCloseTo(0.3, 2);
    const none = computeSquatRepMetrics(
      frames.map((f) => ({ t: f.t, kps: f.kps!.map((p, i) => (i === 20 || i === 21 || i === 24 || i === 25 ? { ...p, score: 0.1 } : p)) })),
      [{ index: 1, startT: 800, bottomT: 1500, endT: 2000 }],
    )[0]!;
    expect(none.heelRise).toBeNull();
  });

  it('computeSquatRepMetrics는 rep.bottomSignal을 depth3d로 옮긴다', () => {
    const { frames, reps } = makeSet([GOOD, GOOD]);
    const m = computeSquatRepMetrics(frames, [{ ...reps[0]!, bottomSignal: 77 }, reps[1]!]);
    expect(m[0]!.depth3d).toBe(77);
    expect(m[1]!.depth3d).toBeNull();
  });

  it('서 있는 프레임이 없으면 비율·뒤꿈치·하강시간은 null', () => {
    const frames: KpFrame[] = [];
    for (let t = 0; t <= 2000; t += 50) frames.push(buildHalpe({ t, kneeDeg: 80, kneeAnkleRatio: 1.5, heelRise: 0.05 }));
    const m = computeSquatRepMetrics(frames, [{ index: 1, startT: 200, bottomT: 1000, endT: 1800 }])[0]!;
    expect(m.kneeDeg).toBeCloseTo(80, 0);
    expect(m.kneeAnkleRatio).toBeNull();
    expect(m.heelRise).toBeNull();
    expect(m.descentMs).toBeNull();
  });
});

describe('judgeSquat', () => {
  // 빠른 내림 기준이 2초라(2026-12-16) 바른 반복은 기본값 2.4초에 걸쳐 내려간다
  it('바른 반복은 지적이 없다', () => {
    expect(run([GOOD]).judge).toEqual({ findings: [], notes: [], uncertain: [] });
  });

  // 깊이는 반복별 지적(depth finding)에서 세트 조언(shallow note)으로 옮겼다. 옛 '110도면 depth finding' 시험을 새 동작으로 바꿈.
  it('바닥 무릎 각도 110도(depth3d 없음)여도 depth finding은 없고 kneeIn 판정은 건너뛴다', () => {
    const { judge } = run([{ kneeDeg: 110, kneeAnkleRatio: 0.7, heelRise: 0.05 }]);
    expect(judge.findings).toEqual([]);
    expect(judge.uncertain).toEqual([]);
  });

  it('depth3d 83 초과 반복 수로 shallow note를 만든다', () => {
    const m = [60, 83, 84, 95].map((d, i) => metric({ index: i + 1, depth3d: d }));
    expect(judgeSquat(m, []).notes).toEqual([{ kind: 'shallow', count: 2, total: 4 }]);
  });

  it('덜 앉은 반복이 없으면 shallow note가 없다', () => {
    const m = [60, 70].map((d, i) => metric({ index: i + 1, depth3d: d }));
    expect(judgeSquat(m, []).notes).toEqual([]);
  });

  it('depth3d가 없는 반복은 total에서 빠진다', () => {
    const m = [metric({ index: 1, depth3d: 90 }), metric({ index: 2, depth3d: null }), metric({ index: 3 })];
    expect(judgeSquat(m, []).notes).toEqual([{ kind: 'shallow', count: 1, total: 1 }]);
  });

  it('2D로 skipped인 반복도 depth3d가 있으면 집계한다', () => {
    const m = [metric({ index: 1, skipped: 'noPerson', depth3d: 90, kneeDeg: null, kneeAnkleRatio: null, heelRise: null, descentMs: null })];
    expect(judgeSquat(m, []).notes).toEqual([{ kind: 'shallow', count: 1, total: 1 }]);
  });

  it('depth finding은 만들지 않는다(2D 무릎 120도여도)', () => {
    const m = [metric({ index: 1, kneeDeg: 120, kneeAnkleRatio: 1.5 })];
    expect(judgeSquat(m, []).findings.map((f) => f.kind)).not.toContain('depth');
  });

  it('무릎 모임 판정 건너뛰기는 depth3d가 있으면 3D 기준', () => {
    const skip = judgeSquat([metric({ index: 1, depth3d: 90, kneeDeg: 70, kneeAnkleRatio: 0.5 })], [], KNEE_ON);
    expect(skip.findings.map((f) => f.kind)).not.toContain('kneeIn');
    const judged = judgeSquat([metric({ index: 1, depth3d: 60, kneeDeg: 120, kneeAnkleRatio: 0.5 })], [], KNEE_ON);
    expect(judged.findings.map((f) => f.kind)).toContain('kneeIn');
  });

  it('depth3d가 없으면 지금처럼 2D 100° 기준으로 건너뛴다', () => {
    const j = judgeSquat([metric({ index: 1, kneeDeg: 120, kneeAnkleRatio: 0.5 })], []);
    expect(j.findings.map((f) => f.kind)).not.toContain('kneeIn');
  });

  it('fastRep과 shallow가 같이 나오면 순서는 [fastRep, shallow]', () => {
    const m = [1, 2].map((i) => metric({ index: i, descentMs: 600, ascentMs: 400, depth3d: 90 }));
    expect(judgeSquat(m, []).notes.map((n) => n.kind)).toEqual(['fastRep', 'shallow']);
  });

  it('비율 0.7이면 kneeIn, 1.0이면 uncertain, 1.2면 지적 없음', () => {
    const a = run([{ ...GOOD, kneeAnkleRatio: 0.7 }], KNEE_ON).judge;
    expect(a.findings.map((f) => f.kind)).toEqual(['kneeIn']);
    expect(a.uncertain).toEqual([]);
    const b = run([{ ...GOOD, kneeAnkleRatio: 1.0 }], KNEE_ON).judge;
    expect(b.findings).toEqual([]);
    expect(b.uncertain).toEqual([1]);
    const c = run([{ ...GOOD, kneeAnkleRatio: 1.2 }], KNEE_ON).judge;
    expect(c.findings).toEqual([]);
    expect(c.uncertain).toEqual([]);
  });

  it('상대 기준: 비교 5개 중앙값 1.6, 이번 1.3이면 kneeInRelative', () => {
    const history = [1, 2, 3, 4, 5].map((i) => metric({ index: i, kneeAnkleRatio: 1.6 }));
    const cur = [metric({ index: 6, kneeAnkleRatio: 1.3 })];
    expect(judgeSquat(cur, history, KNEE_ON).findings).toEqual([{ index: 6, kind: 'kneeInRelative', value: 1.3 }]);
    expect(judgeSquat(cur, history.slice(0, 4), KNEE_ON).findings).toEqual([]);
    const far = history.map((h, i) => (i < 2 ? { ...h, kneeDeg: 60 } : h));
    expect(judgeSquat(cur, far, KNEE_ON).findings).toEqual([]);
    const near = history.map((h) => ({ ...h, kneeDeg: 90 }));
    expect(judgeSquat(cur, near, KNEE_ON).findings.map((f) => f.kind)).toEqual(['kneeInRelative']);
  });

  it('상대 기준에는 이번 세트의 다른 반복도 비교로 들어간다', () => {
    const set = [1, 2, 3, 4, 5].map((i) => metric({ index: i, kneeAnkleRatio: 1.6 }));
    set.push(metric({ index: 6, kneeAnkleRatio: 1.3 }));
    expect(judgeSquat(set, [], KNEE_ON).findings).toEqual([{ index: 6, kind: 'kneeInRelative', value: 1.3 }]);
  });

  it('기본값(측면 고정)은 무릎 모임을 지적하지도 uncertain에 넣지도 않는다', () => {
    expect(SQUAT_ENABLED.kneeIn).toBe(false);
    expect(SQUAT_ENABLED.kneeInRelative).toBe(false);
    for (const ratio of [0.5, 1.0]) {
      const j = run([{ ...GOOD, kneeAnkleRatio: ratio }]).judge;
      expect(j.findings).toEqual([]);
      expect(j.uncertain).toEqual([]);
    }
    const set = [1, 2, 3, 4, 5].map((i) => metric({ index: i, kneeAnkleRatio: 1.6 }));
    set.push(metric({ index: 6, kneeAnkleRatio: 1.0 }));
    expect(judgeSquat(set, []).findings).toEqual([]);
  });

  it('스쿼트 유형: 상체-정강이 각도 중앙값이 +10° 초과면 hip, -10° 미만이면 knee, 그 사이 neutral(경계 10은 neutral)', () => {
    const set = (vals: (number | null)[]) => vals.map((v, i) => metric({ index: i + 1, trunkTibiaDeg: v }));
    const bias = (vals: (number | null)[]) => judgeSquat(set(vals), []).notes.find((n) => n.kind === 'squatBias');
    expect(bias([12, 15, 30])).toEqual({ kind: 'squatBias', bias: 'hip', medianDeg: 15, n: 3 });
    expect(bias([-20, -12, 0])).toEqual({ kind: 'squatBias', bias: 'knee', medianDeg: -12, n: 3 });
    expect(bias([10, 10, -10])).toMatchObject({ bias: 'neutral', medianDeg: 10 });
    expect(bias([null, 20])).toMatchObject({ bias: 'hip', n: 1 });
    expect(bias([null, null])).toBeUndefined();
    expect(judgeSquat([metric({ index: 1, trunkTibiaDeg: 50, skipped: 'oneLeg' })], []).notes).toEqual([]);
  });

  it('뒤꿈치 판정은 기본으로 꺼져 있다', () => {
    expect(SQUAT_ENABLED.heel).toBe(false);
    expect(run([{ ...GOOD, heelRise: 0.3 }]).judge.findings).toEqual([]);
  });

  it('뒤꿈치 판정을 켜면 0.3이면 heel, 0.2면 없음', () => {
    expect(run([{ ...GOOD, heelRise: 0.3 }], HEEL_ON).judge.findings.map((f) => f.kind)).toEqual(['heel']);
    expect(run([{ ...GOOD, heelRise: 0.2 }], HEEL_ON).judge.findings).toEqual([]);
  });

  // 실제 세트(2026-12-16): 카운터 startT는 움직임 시작보다 늦게 찍힌다. 늦게 찍혀도 내림 시간은 무릎 각도로 잰다
  it('카운터 startT가 0.8초 늦게 찍혀도 descentMs는 실제 내림(선을 넘은 때부터)과 같다', () => {
    const { frames, reps } = makeSet([GOOD, GOOD, GOOD], 2400);
    const exact = computeSquatRepMetrics(frames, reps).map((m) => m.descentMs!);
    const late = computeSquatRepMetrics(frames, reps.map((r) => ({ ...r, startT: r.startT + 800 }))).map((m) => m.descentMs!);
    expect(late).toEqual(exact);
    for (const d of exact) expect(d).toBeGreaterThan(1900);
  });
  it('세트 평균 반복 시간(내림+올림) 1000·1500이면 fastRep note(기준 2초 미만), 2000이면 없음', () => {
    const fast = [1, 2, 3].map((i) => metric({ index: i, descentMs: 600, ascentMs: 400 }));
    expect(judgeSquat(fast, []).notes).toEqual([{ kind: 'fastRep', avgRepMs: 1000 }]);
    const mid = [1, 2, 3].map((i) => metric({ index: i, descentMs: 1000, ascentMs: 500 }));
    expect(judgeSquat(mid, []).notes).toEqual([{ kind: 'fastRep', avgRepMs: 1500 }]);
    const slow = [1, 2, 3].map((i) => metric({ index: i, descentMs: 1200, ascentMs: 800 }));
    expect(judgeSquat(slow, []).notes).toEqual([]);
  });

  // 실제 세트(2026-12-16 측면): 내림 약 1.1초, 올림 약 1.0초. 예전 "내림 2초" 기준은 이런 보통 속도도 걸었다
  it('내림 1.1초+올림 1.0초(보통 속도)는 빠른 반복이 아니다', () => {
    const m = [1, 2, 3, 4, 5].map((i) => metric({ index: i, descentMs: 1100, ascentMs: 1000 }));
    expect(judgeSquat(m, []).notes).toEqual([]);
  });

  it('툭 떨어지듯 0.3초 만에 내려가면 올림이 1.2초여도 빠른 반복이다', () => {
    const m = [1, 2, 3].map((i) => metric({ index: i, descentMs: 300, ascentMs: 1200 }));
    expect(judgeSquat(m, []).notes).toEqual([{ kind: 'fastRep', avgRepMs: 1500 }]);
  });

  it('올림 시간이 없는 반복(옛 기록·못 잰 반복)은 반복 시간 평균에서 뺀다', () => {
    const old = [1, 2, 3].map((i) => metric({ index: i, descentMs: 600, ascentMs: undefined }));
    expect(judgeSquat(old, []).notes).toEqual([]);
    const mixed = [metric({ index: 1, descentMs: 600, ascentMs: null }), metric({ index: 2, descentMs: 600, ascentMs: 600 })];
    expect(judgeSquat(mixed, []).notes).toEqual([{ kind: 'fastRep', avgRepMs: 1200 }]);
  });

  it('M6: 평균 1970ms는 2.0초로 찍히므로 fastRep이 없고, 1940ms는 있다', () => {
    const near = [1, 2, 3].map((i) => metric({ index: i, descentMs: 1000, ascentMs: 970 }));
    expect(judgeSquat(near, []).notes).toEqual([]);
    const under = [1, 2, 3].map((i) => metric({ index: i, descentMs: 1000, ascentMs: 940 }));
    expect(judgeSquat(under, []).notes).toEqual([{ kind: 'fastRep', avgRepMs: 1940 }]);
  });

  it('heel을 false로 주입하면 heel 지적이 없다', () => {
    const m = [metric({ index: 1, heelRise: 0.3 })];
    expect(judgeSquat(m, [], HEEL_ON).findings.map((f) => f.kind)).toEqual(['heel']);
    const off: Record<FindingKind, boolean> = { ...SQUAT_ENABLED, heel: false };
    expect(judgeSquat(m, [], off).findings).toEqual([]);
  });
});

// 개인 녹화 회귀(git에 없음). 파일이 없으면 건너뛴다.
const privateFile = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'private', 'angle-test', 'rtm-litebox-1.0.json');
const BOTTOMS_S = [6.9, 9.5, 12, 14.4, 21.8, 24.3, 26.7, 29.2, 36.9, 40, 43.1, 46.1, 49.4, 51.6, 53.7, 55.6, 58.6, 60.8, 63, 65.2];

describe.skipIf(!existsSync(privateFile))('스쿼트 판정: 개인 녹화 회귀', () => {
  it('kneeIn은 5~8번, heel은 9~12번만 지적한다(깊이는 세트 조언으로 옮겨 depth finding 없음)', () => {
    const rec = JSON.parse(readFileSync(privateFile, 'utf8')) as {
      frames: { t: number; k: number[][] | null; s: number[] | null }[];
    };
    const frames: KpFrame[] = rec.frames.map((f) => ({
      t: f.t,
      kps: f.k ? f.k.map((p, i) => ({ x: p[0]!, y: p[1]!, score: f.s![i]! })) : null,
    }));
    const reps: RepTiming[] = BOTTOMS_S.map((s, i) => {
      const bottomT = Math.round(s * 1000);
      return { index: i + 1, startT: bottomT - 800, bottomT, endT: bottomT + 800 };
    });
    const metrics = computeSquatRepMetrics(frames, reps);
    // 이 녹화는 대각선(45도) 촬영이라 꺼 둔 무릎 모임 판정까지 켜서 로직 회귀를 본다
    const j = judgeSquat(metrics, [], KNEE_ON);
    const by = (k: FindingKind) => j.findings.filter((f) => f.kind === k).map((f) => f.index);
    const summary = metrics
      .map((m) => `${m.index}:${m.skipped ?? `${m.kneeDeg?.toFixed(0)}/${m.kneeAnkleRatio?.toFixed(2)}/${m.heelRise?.toFixed(2)}`}`)
      .join(' ');
    expect(by('depth'), summary).toEqual([]);
    expect(by('kneeIn'), summary).toEqual([5, 6, 7, 8]);
    expect(by('heel'), summary).toEqual([9, 10, 11, 12]);
    expect(by('kneeInRelative'), summary).toEqual([]);
  });
});
