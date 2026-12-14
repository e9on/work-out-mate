import { describe, expect, it } from 'vitest';
import { analyzeAlternatingSet } from '../src/form/alternating';
import type { KpFrame } from '../src/form/halpe';
import { specFor, validateSpec, listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import type { ArmRepTiming, RepTiming } from '../src/session/model';
import { kpFrame } from './helpers/kpFrames';

registerBuiltinSpecs();

/** 팔꿈치 각도 a(도)인 팔: 어깨 위, 팔꿈치 아래, 손목은 위쪽에서 a도 돌아간 방향 */
const armPts = (x: number, a: number, score = 0.9) => {
  const r = (a * Math.PI) / 180;
  return {
    shoulder: { x, y: 0, score },
    elbow: { x, y: 100, score },
    wrist: { x: x + 100 * Math.sin(r), y: 100 - 100 * Math.cos(r), score },
  };
};

/** 한 반복(2000ms) 안의 각도: 300ms 이하는 시작 쉬는 값, 1700ms 이상은 끝 쉬는 값, 700~1300ms는 굽은 값, 사이는 직선 */
const wave = (u: number, rest: number, restEnd: number, flex: number) =>
  u <= 300 ? rest : u >= 1700 ? restEnd : u >= 700 && u <= 1300 ? flex : u < 700 ? rest + ((flex - rest) * (u - 300)) / 400 : flex + ((restEnd - flex) * (u - 1300)) / 400;

const PAIRS = 3;
/**
 * 짝 i(0부터): 왼팔 [4000i, +2000), 오른팔 [4000i+2000, +2000).
 * 팔의 쉬는 각도는 restOf(쪽, 짝)이고, 반복이 끝나면 다음 짝의 쉬는 각도로 간다(한 팔의 쉬는 값이 갑자기 뛰지 않게).
 */
function build(restOf: (side: 'left' | 'right', i: number) => number, leftScore = 0.9): KpFrame[] {
  const out: KpFrame[] = [];
  for (let t = 0; t <= PAIRS * 4000; t += 10) {
    const ang = (side: 'left' | 'right') => {
      const off = side === 'left' ? 0 : 2000;
      const w = Math.min(PAIRS - 1, Math.max(0, Math.floor((t - off) / 4000)));
      const next = restOf(side, Math.min(PAIRS - 1, w + 1));
      const u = t - off - 4000 * w;
      return u < 0 ? restOf(side, w) : u < 2000 ? wave(u, restOf(side, w), next, 50) : next;
    };
    const l = kpFrame(t, 0, armPts(0, ang('left'), leftScore));
    const r = kpFrame(t, 1, armPts(300, ang('right')));
    out.push({ t, kps: l.kps!.map((k, n) => (k.score > 0 ? k : r.kps![n]!)) });
  }
  return out;
}

const armReps: ArmRepTiming[] = Array.from({ length: PAIRS }, (_, i) => i).flatMap((i) => [
  { index: i + 1, startT: i * 4000 + 100, bottomT: i * 4000 + 1000, endT: i * 4000 + 1900, side: 'left' as const },
  { index: i + 1, startT: i * 4000 + 2100, bottomT: i * 4000 + 3000, endT: i * 4000 + 3900, side: 'right' as const },
]);
const pairReps: RepTiming[] = Array.from({ length: PAIRS }, (_, i) => ({
  index: i + 1,
  startT: i * 4000 + 100,
  bottomT: i * 4000 + 3000,
  endT: i * 4000 + 3900,
}));
const view = specFor('dumbbellCurl', 'dumbbell', 'alternating')!;
const check = (r: ReturnType<typeof analyzeAlternatingSet>, id: string) => r.judgement.checks.find((c) => c.id === id)!;

describe('번갈아 컬 판정 설정', () => {
  it('정면, 위팔 움직임 없음, 덜 폄은 안내', () => {
    const s = specFor('dumbbellCurl', 'dumbbell', 'alternating')!;
    expect(s.defaultView).toBe('front');
    expect(s.views.map((v) => v.view)).toEqual(['front']);
    expect(s.checks.map((c) => c.id)).toEqual(['bottomExtension', 'topFlexion', 'torsoSwing', 'descent', 'fatigue']);
    expect(s.checks.find((c) => c.id === 'bottomExtension')!.tier).toBe('guide');
    expect(validateSpec(specFor('hammerCurl', 'dumbbell', 'alternating')!)).toEqual([]);
  });
  it('기본 방식 컬 판정 설정은 그대로', () => {
    const s = specFor('dumbbellCurl', 'dumbbell')!;
    expect(s.defaultView).toBe('side');
    expect(s.checks.map((c) => c.id)).toContain('upperArmDrift');
  });
  it('byVariant의 views·defaultView 검증', () => {
    const base = specFor('dumbbellCurl', 'dumbbell')!;
    const bad = { ...base, byVariant: { alternating: { views: [{ view: 'front' as const, checks: ['nope'] }], defaultView: 'side' as const } } };
    expect(validateSpec(bad)).toHaveLength(2);
  });
  it('등록된 설정 전부 문제 없음', () => {
    for (const s of listSpecs()) expect(validateSpec(s)).toEqual([]);
  });
});

describe('번갈아 세트 분석', () => {
  it('오른팔만 2번째 짝에서 덜 펴면 그 짝만 걸린다', () => {
    const frames = build((side, i) => (side === 'right' && i === 1 ? 140 : 170));
    const r = analyzeAlternatingSet(view, 'front', frames, armReps, pairReps);
    expect(r.items).toHaveLength(3);
    expect(r.items.map((it) => it.index)).toEqual([1, 2, 3]);
    const be = check(r, 'bottomExtension');
    expect(be.judged).toBe(3);
    expect(be.hitIndexes).toEqual([2]);
    expect(r.items[1]!.bottomT).toBe(4000 + 3000);
  });
  it('왼팔 점수가 전부 낮아도 오른팔 값으로 판정한다', () => {
    const frames = build((side, i) => (side === 'right' && i === 1 ? 140 : 170), 0.1);
    const r = analyzeAlternatingSet(view, 'front', frames, armReps, pairReps);
    const be = check(r, 'bottomExtension');
    expect(be.judged).toBe(3);
    expect(be.hitIndexes).toEqual([2]);
  });
});
