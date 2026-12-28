import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import type { ExerciseSpec } from '../src/form/spec';
import { DUMBBELL_BENCH_SPEC } from '../src/form/specs/dumbbellBench';
import { INCLINE_DUMBBELL_PRESS_SPEC } from '../src/form/specs/inclineDumbbellPress';
import { wristDescentMs } from '../src/form/specs/common';
import type { RepTiming } from '../src/session/model';
import { kpFrame } from './helpers/kpFrames';

/**
 * 손목 높이만 움직이는 측면 프레스 합성 세트. 어깨(0,0) 팔꿈치(100,0)는 그대로, 팔 길이 200.
 * 반복마다 위 머묾 500ms → 내림 descentMs(손목 y 0→rom 직선) → 바닥 100ms → 올림 600ms.
 */
function pressSet(descents: number[], rom = 150, step = 10) {
  const frames: KpFrame[] = [];
  const reps: RepTiming[] = [];
  let t0 = 0;
  descents.forEach((d, i) => {
    const top = t0 + 500;
    const bottomT = top + d;
    const upEnd = bottomT + 100 + 600;
    for (let t = t0; t < upEnd; t += step) {
      let y = 0;
      if (t >= top && t < bottomT) y = (rom * (t - top)) / d;
      else if (t >= bottomT && t < bottomT + 100) y = rom;
      else if (t >= bottomT + 100) y = rom * (1 - (t - bottomT - 100) / 600);
      frames.push(kpFrame(t, 0, { shoulder: { x: 0, y: 0 }, elbow: { x: 100, y: 0 }, wrist: { x: 200, y } }));
    }
    reps.push({ index: i, startT: t0, bottomT, endT: upEnd });
    t0 = upEnd;
  });
  return { frames, reps };
}

function descentOf(spec: ExerciseSpec, frames: KpFrame[], reps: RepTiming[]) {
  const items = computeRepItems(spec, 'side', frames, reps);
  const j = judgeSet(spec, 'side', items, reps);
  return { values: items.map((it) => it.values.descent ?? null), check: j.checks.find((c) => c.id === 'descent')! };
}

describe('손목 높이로 재는 빠른 내림', () => {
  it('내림 1초는 약 0.85초로 재고 걸리지 않으며, 0.3초 내림만 걸린다', () => {
    const { frames, reps } = pressSet([1000, 300]);
    const { values, check } = descentOf(DUMBBELL_BENCH_SPEC, frames, reps);
    expect(values[0]).toBeGreaterThan(820);
    expect(values[0]).toBeLessThan(880);
    expect(values[1]).toBeLessThan(500);
    expect(check.hitIndexes).toEqual([1]);
  });

  it('반복 시작 시각이 내림 한가운데로 밀려도 앞 꼭대기부터 잰다', () => {
    const { frames, reps } = pressSet([1000, 1000]);
    const late = reps.map((r) => ({ ...r, startT: r.startT + 500 + 500 }));
    const { values, check } = descentOf(DUMBBELL_BENCH_SPEC, frames, late);
    expect(values[1]).toBeGreaterThan(820);
    expect(check.hitIndexes).toEqual([]);
  });

  it('손목이 팔 길이의 20%보다 덜 움직이면 반복으로 보지 않고 값이 없다', () => {
    const { frames, reps } = pressSet([200], 20);
    const { values, check } = descentOf(DUMBBELL_BENCH_SPEC, frames, reps);
    expect(values[0]).toBeNull();
    expect(check.hitIndexes).toEqual([]);
  });

  it('인클라인 덤벨 프레스도 손목 높이로 잰다', () => {
    const { frames, reps } = pressSet([1000, 300]);
    expect(descentOf(INCLINE_DUMBBELL_PRESS_SPEC, frames, reps).check.hitIndexes).toEqual([1]);
  });

  it('손목이 보이지 않으면 null', () => {
    const { reps } = pressSet([1000]);
    const blind: KpFrame[] = [{ t: 0, kps: null }, { t: 1000, kps: null }];
    expect(wristDescentMs(blind, reps, 0)).toEqual([null]);
  });
});
