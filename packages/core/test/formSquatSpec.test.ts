import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { __resetSpecsForTest, specFor, validateSpec } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { SQUAT_SPEC } from '../src/form/specs/squat';
import { SQUAT_ENABLED, computeSquatRepMetrics, judgeSquat } from '../src/form/squatRules';
import type { RepTiming } from '../src/session/model';
import { buildHalpe } from './helpers/halpeBuilder';

beforeEach(() => __resetSpecsForTest());

/** 기존 판정과 엔진 결과가 같은지 비교한다(기본 SQUAT_ENABLED: 무릎 모임 꺼짐). */
function expectSameAsLegacy(frames: KpFrame[], reps: RepTiming[]) {
  const metrics = computeSquatRepMetrics(frames, reps);
  const legacy = judgeSquat(metrics, []);
  const items = computeRepItems(SQUAT_SPEC, 'side', frames, reps);
  const j = judgeSet(SQUAT_SPEC, 'side', items, reps);
  const by = (id: string) => j.checks.find((c) => c.id === id)!;
  const shallow = legacy.notes.find((n) => n.kind === 'shallow');
  const bias = legacy.notes.find((n) => n.kind === 'squatBias');

  expect(by('depth').hitIndexes.length).toBe(shallow?.count ?? 0);
  // 기존은 얕은 반복이 0개면 shallow 메모를 만들지 않으므로 judged는 3D 최저점이 있는 반복 수로 직접 센다
  const withDepth = metrics.filter((m) => m.depth3d != null).length;
  expect(by('depth').judged).toBe(withDepth);
  if (shallow) expect(shallow.total).toBe(withDepth);
  // 뒤꿈치 판정은 꺼 두었다(2026-12-28, Heavy 측면 영상 헛경보). 엔진 항목에도 기존 지적에도 없어야 한다
  expect(j.checks.find((c) => c.id === 'heel')).toBeUndefined();
  expect(legacy.findings.filter((f) => f.kind === 'heel')).toEqual([]);
  expect(by('descent').hit).toBe(legacy.notes.some((n) => n.kind === 'fastRep'));
  if (bias) expect(by('trunkTibia').value).toBeCloseTo(bias.medianDeg, 9);
  else expect(by('trunkTibia').value).toBeNull();
  return { j, legacy };
}

type RepSpec = { kneeDeg: number; heelRise: number; bottomSignal: number; noPerson?: boolean };

/** 서 있음 → 내려가기 → 바닥 유지 → 올라오기 합성 세트. descentMs는 내려가기 시작~바닥 시간. */
function makeSet(specs: RepSpec[], descentMs: number, withTrunk = true) {
  const frames: KpFrame[] = [];
  const reps: RepTiming[] = [];
  const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
  specs.forEach((s, i) => {
    const bottomT = 2000 + i * 4000;
    const startT = bottomT - descentMs;
    const endT = bottomT + 800;
    for (let t = startT - 300; t <= endT + 300; t += 50) {
      let u: number;
      if (t <= startT) u = 0;
      else if (t < bottomT - 200) u = (t - startT) / (bottomT - 200 - startT);
      else if (t <= bottomT + 200) u = 1;
      else if (t < endT) u = 1 - (t - (bottomT + 200)) / (endT - (bottomT + 200));
      else u = 0;
      if (s.noPerson && Math.abs(t - bottomT) <= 150) {
        frames.push({ t, kps: null });
        continue;
      }
      frames.push(
        buildHalpe({
          t,
          kneeDeg: lerp(175, s.kneeDeg, u),
          kneeAnkleRatio: lerp(1, 1.5, u),
          heelRise: lerp(0, s.heelRise, u),
          trunkDeg: withTrunk ? lerp(5, 40, u) : undefined,
        }),
      );
    }
    reps.push({ index: i + 1, startT, bottomT, endT, bottomSignal: s.bottomSignal });
  });
  return { frames, reps };
}

const GOOD: RepSpec = { kneeDeg: 80, heelRise: 0.05, bottomSignal: 70 };
// 6회: 2회 얕음(3·5번째), 1회 뒤꿈치 들림(2번째), 1회 사람 없음(4번째)
const SIX: RepSpec[] = [
  GOOD,
  { ...GOOD, heelRise: 0.4 },
  { ...GOOD, bottomSignal: 95 },
  { ...GOOD, noPerson: true },
  { ...GOOD, bottomSignal: 90 },
  GOOD,
];

describe('SQUAT_SPEC', () => {
  it('설정 검증 문제가 없다', () => {
    expect(validateSpec(SQUAT_SPEC)).toEqual([]);
  });

  it('registerBuiltinSpecs를 두 번 불러도 안전하고 squat가 등록된다', () => {
    registerBuiltinSpecs();
    expect(() => registerBuiltinSpecs()).not.toThrow();
    expect(specFor('squat')).toBe(SQUAT_SPEC);
  });
});

describe('스쿼트 회귀(합성 프레임)', () => {
  it('6회(얕음 2·뒤꿈치 1·사람 없음 1) 결과가 기존 판정과 같다', () => {
    const { frames, reps } = makeSet(SIX, 2400);
    const { j, legacy } = expectSameAsLegacy(frames, reps);
    // 합성이 실제로 의미 있는 경우를 만드는지 확인한다
    const by = (id: string) => j.checks.find((c) => c.id === id)!;
    expect(by('depth').hitIndexes).toEqual([3, 5]);
    expect(by('depth').judged).toBe(6);
    expect(by('descent').hit).toBe(false);
    expect(by('trunkTibia').value).not.toBeNull();
    expect(legacy.findings).toEqual([]);
    // 꺼 둔 뒤꿈치 판정도 켜서 주면 2번째 반복을 잡는다(로직 회귀)
    expect(judgeSquat(computeSquatRepMetrics(frames, reps), [], { ...SQUAT_ENABLED, heel: true }).findings.map((f) => f.index)).toEqual([2]);
  });

  it('빠른 반복(내림+올림 평균 2초 미만)이면 descent가 걸리고 기존 판정과 같다', () => {
    const { frames, reps } = makeSet(SIX, 800);
    const { j, legacy } = expectSameAsLegacy(frames, reps);
    expect(legacy.notes.some((n) => n.kind === 'fastRep')).toBe(true);
    expect(j.checks.find((c) => c.id === 'descent')!.hit).toBe(true);
  });

  it('얕은 반복이 하나도 없으면 기존은 shallow 메모가 없고 엔진 judged는 3D 최저점이 있는 반복 수다', () => {
    const { frames, reps } = makeSet([GOOD, GOOD, GOOD, GOOD], 2400);
    const { j, legacy } = expectSameAsLegacy(frames, reps);
    expect(legacy.notes.some((n) => n.kind === 'shallow')).toBe(false);
    const depth = j.checks.find((c) => c.id === 'depth')!;
    expect(depth.hitIndexes).toEqual([]);
    expect(depth.judged).toBe(4);
  });

  it('어깨가 안 보여 스쿼트 유형이 없으면 기존(squatBias 없음)과 엔진 모두 null이다', () => {
    const { frames, reps } = makeSet(SIX, 2400, false);
    const { j, legacy } = expectSameAsLegacy(frames, reps);
    expect(legacy.notes.some((n) => n.kind === 'squatBias')).toBe(false);
    expect(j.checks.find((c) => c.id === 'trunkTibia')!.value).toBeNull();
  });

  it('반복이 없으면 예외 없이 비교가 같다', () => {
    expectSameAsLegacy([], []);
  });
});

// 개인 녹화(git에 없음): wom-train-*.jsonl이 있으면 세트별로 같은 비교를 한다.
const privDir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'private');
const trainFiles = existsSync(privDir) ? readdirSync(privDir).filter((f) => /^wom-train-.*\.jsonl$/.test(f)) : [];

type Row = {
  frames?: KpFrame[];
  rep?: RepTiming;
  sessionId?: string;
  exerciseIndex?: number;
  setIndex?: number;
  exercise?: string;
};

describe.skipIf(trainFiles.length === 0)('스쿼트 회귀(개인 녹화)', () => {
  // 실제 내보내기 파일이 생기면 exercise 필터와 프레임 t 중복 제거 가정부터 확인할 것
  it('세트별로 기존 판정과 같다', () => {
    let sets = 0;
    for (const file of trainFiles) {
      const rows: Row[] = readFileSync(join(privDir, file), 'utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as Row)
        .filter((r) => r.exercise === undefined || r.exercise === 'squat');
      const groups = new Map<string, Row[]>();
      for (const r of rows) {
        const key = `${r.sessionId}|${r.exerciseIndex}|${r.setIndex}`;
        groups.set(key, [...(groups.get(key) ?? []), r]);
      }
      for (const g of groups.values()) {
        const byT = new Map<number, KpFrame>();
        for (const r of g) for (const f of r.frames ?? []) byT.set(f.t, f);
        const frames = [...byT.values()].sort((a, b) => a.t - b.t);
        const reps = g.flatMap((r) => (r.rep ? [r.rep] : [])).sort((a, b) => a.index - b.index);
        if (frames.length === 0 || reps.length === 0) continue;
        expectSameAsLegacy(frames, reps);
        sets++;
      }
    }
    expect(sets).toBeGreaterThan(0);
  });
});
