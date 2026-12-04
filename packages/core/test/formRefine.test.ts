import { describe, expect, it } from 'vitest';
import { AdaptiveRepCounter } from '../src/counter/adaptiveRepCounter';
import { RepCounter } from '../src/counter/repCounter';
import type { RepEvent } from '../src/counter/repEngine';
import { EMA_ALPHA, EXERCISES } from '../src/exercises/definitions';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { refineRepTimings } from '../src/form/refine';
import { segmentReps } from '../src/form/segment';
import type { ExerciseSpec, View } from '../src/form/spec';
import { DEAD_HANG_SPEC, NEGATIVE_SPEC, PULLUP_SPEC, PUSHUP_SPEC } from '../src/form/specs';
import type { RepTiming } from '../src/session/model';
import { elbowFrame } from './helpers/elbowFrames';

/** 키프레임 [시각, 각도]를 선형 보간한다 */
function lerp(keys: [number, number][], t: number): number {
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]!;
    const [t0, v0] = keys[i - 1]!;
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return keys[keys.length - 1]![1];
}

type Counter = { update(t: number, s: number | null): RepEvent | null };

/**
 * 앱과 같은 흐름: 33ms 간격 신호에 EMA를 걸어 실제 카운터로 RepTiming을 만들고(setRunner와 같은 변환),
 * 분석 프레임은 15fps로 만든다.
 */
function simulate(counter: Counter, keys: [number, number][]): { frames: KpFrame[]; reps: RepTiming[] } {
  const dur = keys[keys.length - 1]![0];
  const reps: RepTiming[] = [];
  let ema: number | null = null;
  for (let t = 0; t <= dur; t += 33) {
    const deg = lerp(keys, t);
    ema = ema === null ? deg : EMA_ALPHA * deg + (1 - EMA_ALPHA) * ema;
    const ev = counter.update(t, ema);
    if (ev) reps.push({ index: ev.index, startT: ev.startT, bottomT: ev.valleyT, endT: ev.endT, bottomSignal: ev.valley });
  }
  const frames: KpFrame[] = [];
  for (let t = 0; t <= dur; t += 1000 / 15) frames.push(elbowFrame(t, lerp(keys, t)));
  return { frames, reps };
}

/** 다듬은 시각으로 판정해 항목별 걸린 반복 번호를 낸다 */
function hitsOf(spec: ExerciseSpec, view: View, frames: KpFrame[], reps: RepTiming[]) {
  const refined = refineRepTimings(spec, frames, reps);
  const items = computeRepItems(spec, view, frames, refined);
  const j = judgeSet(spec, view, items, frames, refined);
  return { refined, items, hits: Object.fromEntries(j.checks.map((c) => [c.id, c.hitIndexes])) as Record<string, number[]> };
}

const pullupCounter = () => {
  const d = EXERCISES.pullup;
  if (d.kind !== 'reps' || d.mode !== 'fixed') throw new Error('턱걸이 정의가 고정 카운터가 아님');
  return new RepCounter(d.rep);
};
const negativeCounter = () => {
  const d = EXERCISES.negative;
  if (d.kind !== 'reps' || d.mode !== 'fixed') throw new Error('네거티브 정의가 고정 카운터가 아님');
  return new RepCounter(d.rep);
};
const pushupCounter = () => {
  const d = EXERCISES.pushup;
  if (d.kind !== 'reps' || d.mode !== 'adaptive') throw new Error('푸시업 정의가 준비 자세 카운터가 아님');
  return new AdaptiveRepCounter(d.adaptive);
};

/** 매달림 hang에서 1초 정지 → 2초에 top까지 당김 → 1초 정지 → 2초에 내려옴, n번 */
function pullupKeys(hang: number, top: number, n: number): [number, number][] {
  const keys: [number, number][] = [[0, hang]];
  let t = 1000;
  keys.push([t, hang]);
  for (let i = 0; i < n; i++) {
    keys.push([t + 2000, top], [t + 3000, top], [t + 5000, hang], [t + 6000, hang]);
    t += 6000;
  }
  return keys;
}

/** 맨 위 top에서 2초 정지 → descentMs에 85까지 → 0.3초 → 1초에 top → 1초 정지, 3번 */
function pushupKeys(top: number, descentMs: number): [number, number][] {
  const keys: [number, number][] = [[0, top], [2000, top]];
  let t = 2000;
  for (let i = 0; i < 3; i++) {
    keys.push([t + descentMs, 85], [t + descentMs + 300, 85], [t + descentMs + 1300, top], [t + descentMs + 2300, top]);
    t += descentMs + 2300;
  }
  return keys;
}

/** 위 60에서 1초 → descentMs에 175 → 1초 매달림 → 1초에 60(다시 올라감) → 1초, 2번 */
function negativeKeys(descentMs: number): [number, number][] {
  const keys: [number, number][] = [[0, 60]];
  let t = 1000;
  keys.push([t, 60]);
  for (let i = 0; i < 2; i++) {
    keys.push([t + descentMs, 175], [t + descentMs + 1000, 175], [t + descentMs + 2000, 60], [t + descentMs + 3000, 60]);
    t += descentMs + 3000;
  }
  return keys;
}

describe('실제 카운터가 낸 RepTiming을 다듬으면 정상 자세가 걸리지 않는다', () => {
  it('완벽한 턱걸이(매달림 170, 꼭대기 40): hangExtension·topElbow 걸림 0', () => {
    const { frames, reps } = simulate(pullupCounter(), pullupKeys(170, 40, 3));
    expect(reps).toHaveLength(3);
    const { hits, items } = hitsOf(PULLUP_SPEC, 'front', frames, reps);
    for (const it of items) expect(it.values.hangExtension).toBeGreaterThan(165);
    expect(hits.hangExtension).toEqual([]);
    expect(hits.topElbow).toEqual([]);
  });

  it('턱걸이 매달림 140이면 hangExtension이 여전히 걸린다(오프라인 반복 나누기 시각)', () => {
    // 고정 카운터는 155를 넘어 돌아와야 1회라 매달림 140은 세지 못한다. 그래서 오프라인 나누기 시각으로 본다
    const keys = pullupKeys(140, 40, 3);
    const frames: KpFrame[] = [];
    for (let t = 0; t <= keys[keys.length - 1]![0]; t += 1000 / 15) frames.push(elbowFrame(t, lerp(keys, t)));
    const reps = segmentReps(frames, PULLUP_SPEC, 'front');
    expect(reps).toHaveLength(3);
    const items = computeRepItems(PULLUP_SPEC, 'front', frames, reps);
    const j = judgeSet(PULLUP_SPEC, 'front', items, frames, reps);
    expect(j.checks.find((c) => c.id === 'hangExtension')!.hitIndexes).toHaveLength(3);
  });

  it('완벽한 푸시업(맨 위 168, 1.5초 내림): lockout·descent 걸림 0', () => {
    const { frames, reps } = simulate(pushupCounter(), pushupKeys(168, 1500));
    expect(reps).toHaveLength(3);
    const { hits, items } = hitsOf(PUSHUP_SPEC, 'side', frames, reps);
    for (const it of items) expect(it.values.descent).toBeGreaterThan(1000);
    expect(hits.lockout).toEqual([]);
    expect(hits.descent).toEqual([]);
  });

  it('푸시업 맨 위 140이면 lockout이 걸린다', () => {
    const { frames, reps } = simulate(pushupCounter(), pushupKeys(140, 1500));
    expect(reps.length).toBeGreaterThan(0);
    const { hits } = hitsOf(PUSHUP_SPEC, 'side', frames, reps);
    expect(hits.lockout).toHaveLength(reps.length);
  });

  it('푸시업 맨 위 155는 lockout(문턱 150)에 안 걸리고 145는 걸린다', () => {
    for (const [top, hit] of [[155, false], [145, true]] as const) {
      const { frames, reps } = simulate(pushupCounter(), pushupKeys(top, 1500));
      expect(reps.length).toBeGreaterThan(0);
      const { hits } = hitsOf(PUSHUP_SPEC, 'side', frames, reps);
      expect(hits.lockout).toHaveLength(hit ? reps.length : 0);
    }
  });

  it('푸시업 내림 700ms는 descent(문턱 500ms)에 안 걸리고 300ms는 걸린다', () => {
    for (const [ms, hit] of [[700, false], [300, true]] as const) {
      const { frames, reps } = simulate(pushupCounter(), pushupKeys(168, ms));
      expect(reps.length).toBeGreaterThan(0);
      const { hits } = hitsOf(PUSHUP_SPEC, 'side', frames, reps);
      expect(hits.descent).toHaveLength(hit ? reps.length : 0);
    }
  });

  it('완벽한 6초 네거티브(60→175): descent·endExtension·endDrop 걸림 0, 다듬은 bottomT는 175 쪽', () => {
    const { frames, reps } = simulate(negativeCounter(), negativeKeys(6000));
    expect(reps).toHaveLength(2);
    const { hits, items, refined } = hitsOf(NEGATIVE_SPEC, 'front', frames, reps);
    for (const it of items) expect(it.values.endExtension).toBeGreaterThan(170);
    for (const r of refined) expect(r.endT).toBeGreaterThan(r.bottomT);
    expect(hits.descent).toEqual([]);
    expect(hits.endExtension).toEqual([]);
    expect(hits.endDrop).toEqual([]);
  });

  it('2초 네거티브는 descent가 걸린다', () => {
    const { frames, reps } = simulate(negativeCounter(), negativeKeys(2000));
    expect(reps).toHaveLength(2);
    const { hits } = hitsOf(NEGATIVE_SPEC, 'front', frames, reps);
    expect(hits.descent).toHaveLength(2);
  });
});

describe('refineRepTimings', () => {
  const frames = (keys: [number, number][]) => {
    const out: KpFrame[] = [];
    for (let t = 0; t <= keys[keys.length - 1]![0]; t += 50) out.push(elbowFrame(t, lerp(keys, t)));
    return out;
  };

  it('쉬는 쪽 극값·반대쪽 극값·복귀 시각으로 다시 잡고 index와 다른 필드는 그대로 둔다', () => {
    const f = frames([[0, 170], [1000, 170], [2000, 90], [3000, 170], [4000, 170]]);
    const [r] = refineRepTimings(PUSHUP_SPEC, f, [{ index: 7, startT: 1300, bottomT: 1900, endT: 2800, bottomSignal: 91 }]);
    expect(r).toEqual({ index: 7, startT: 1000, bottomT: 2000, endT: 2950, bottomSignal: 91 });
  });

  it('구간에 신호 표본이 없으면 원래 값을 쓴다', () => {
    const rep = { index: 1, startT: 1300, bottomT: 1900, endT: 2800 };
    // 사람 없는 프레임뿐
    const empty: KpFrame[] = [0, 500, 1000, 1500, 2000, 2500, 3000].map((t) => ({ t, kps: null }));
    expect(refineRepTimings(PUSHUP_SPEC, empty, [rep])).toEqual([rep]);
    // 시작 구간(300~1300)에만 표본이 없으면 startT만 원래 값
    const f = frames([[0, 170], [1000, 170], [2000, 90], [3000, 170], [4000, 170]]).map((x) =>
      x.t <= 1300 ? { t: x.t, kps: null } : x,
    );
    const [r] = refineRepTimings(PUSHUP_SPEC, f, [rep]);
    expect(r!.startT).toBe(1300);
    expect(r!.bottomT).toBe(2000);
  });

  it('결과는 startT ≤ bottomT ≤ endT이고, 순서가 깨지면 그 반복은 원래 값을 쓴다', () => {
    const f = frames([[0, 170], [1000, 170], [2000, 90], [3000, 170], [4000, 170]]);
    const reps = [
      { index: 1, startT: 1300, bottomT: 1900, endT: 2800 },
      { index: 2, startT: 3300, bottomT: 3600, endT: 3900 },
    ];
    const out = refineRepTimings(PUSHUP_SPEC, f, reps);
    for (const r of out) {
      expect(r.startT).toBeLessThanOrEqual(r.bottomT);
      expect(r.bottomT).toBeLessThanOrEqual(r.endT);
    }
    // 원래 순서부터 깨진 반복은 다듬어도 순서를 보장할 수 없어 그대로 둔다
    // (표본이 0.5초까지만 있어 모든 구간이 원래 값으로 돌아가는 경우)
    const broken = { index: 3, startT: 4000, bottomT: 3500, endT: 4500 };
    expect(refineRepTimings(PUSHUP_SPEC, f.filter((x) => x.t <= 500), [broken])).toEqual([broken]);
  });

  it('신호가 없거나 버티기 설정이면 그대로 돌려준다', () => {
    const f = frames([[0, 170], [1000, 170], [2000, 90], [3000, 170]]);
    const reps = [{ index: 1, startT: 1300, bottomT: 1900, endT: 2800 }];
    expect(refineRepTimings({ ...PUSHUP_SPEC, signal: undefined }, f, reps)).toBe(reps);
    expect(refineRepTimings(DEAD_HANG_SPEC, f, reps)).toBe(reps);
  });

});
