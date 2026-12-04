import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { validateSpec } from '../src/form/spec';
import { DEAD_HANG_SPEC } from '../src/form/specs/deadHang';
import { holdPseudoRep } from '../src/form/specs/common';
import { kpFrame } from './helpers/kpFrames';

const rad = (d: number) => (d * Math.PI) / 180;

/** 손목(0,0) 고정, 팔꿈치(0,100), 어깨는 팔꿈치 각도대로. 엉덩이는 어깨 아래 300 + hipDx */
function pose(t: number, elbowDeg: number, hipDx = 0): KpFrame {
  const sx = 100 * Math.sin(rad(elbowDeg));
  const sy = 100 - 100 * Math.cos(rad(elbowDeg));
  return kpFrame(t, 0, {
    wrist: { x: 0, y: 0 },
    elbow: { x: 0, y: 100 },
    shoulder: { x: sx, y: sy },
    hip: { x: sx + hipDx, y: sy + 300 },
  });
}

function judge(frames: KpFrame[], startT: number, endT: number) {
  const reps = [holdPseudoRep(startT, endT)];
  const items = computeRepItems(DEAD_HANG_SPEC, 'front', frames, reps);
  return { items, j: judgeSet(DEAD_HANG_SPEC, 'front', items, frames, reps) };
}

describe('DEAD_HANG_SPEC', () => {
  it('설정 문제가 없고 버티기 설정이다', () => {
    expect(validateSpec(DEAD_HANG_SPEC)).toEqual([]);
    expect(DEAD_HANG_SPEC.kind).toBe('hold');
    expect(DEAD_HANG_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' });
    expect(DEAD_HANG_SPEC.views).toEqual([{ view: 'front', checks: ['bentElbow', 'sway', 'holdTime'] }]);
  });

  it('3초 중 1초가 140도면 bentElbow 약 0.33으로 걸리고 holdTime은 3', () => {
    const frames: KpFrame[] = [];
    for (let t = 0; t <= 3000; t += 10) frames.push(pose(t, t >= 1000 && t < 2000 ? 140 : 170));
    const { items, j } = judge(frames, 0, 3000);
    const v = items[0]!.values;
    expect(v.bentElbow).toBeCloseTo(100 / 301, 1);
    expect(v.holdTime).toBe(3);
    expect(j.checks.find((c) => c.id === 'bentElbow')!.hitIndexes).toEqual([0]);
    expect(j.checks.find((c) => c.id === 'holdTime')!.hit).toBe(false);
  });

  it('몸이 흔들리면 sway가 걸리고 가만히 있으면 걸리지 않는다', () => {
    const still: KpFrame[] = [];
    const swing: KpFrame[] = [];
    for (let t = 0; t <= 3000; t += 50) {
      still.push(pose(t, 170));
      swing.push(pose(t, 170, 120 * Math.sin(t / 200)));
    }
    expect(judge(still, 0, 3000).j.checks.find((c) => c.id === 'sway')!.hitIndexes).toEqual([]);
    expect(judge(swing, 0, 3000).j.checks.find((c) => c.id === 'sway')!.hitIndexes).toEqual([0]);
  });

  it('0.5초 프레임 3개여도 예외 없이 null이거나 유한한 수', () => {
    const frames = [pose(0, 170), pose(250, 170), pose(500, 170)];
    const { items } = judge(frames, 0, 500);
    for (const id of ['bentElbow', 'sway', 'holdTime']) {
      const v = items[0]!.values[id];
      expect(v === null || Number.isFinite(v)).toBe(true);
    }
  });

  it('프레임이 하나뿐이면 sway는 null, 프레임이 없으면 bentElbow도 null', () => {
    const one = judge([pose(0, 170)], 0, 500).items[0]!.values;
    expect(one.sway).toBeNull();
    const none = judge([], 0, 500).items[0]!.values;
    expect(none.bentElbow).toBeNull();
    expect(none.holdTime).toBe(0.5);
  });
});
