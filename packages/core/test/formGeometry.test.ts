import { describe, expect, it } from 'vitest';
import { estimateReference, nearSide, segmentLength, signedDistance } from '../src/form/geometry';
import { kpFrame } from './helpers/kpFrames';

describe('nearSide', () => {
  it('오른쪽 점수가 높으면 1, 같으면 0', () => {
    const r = Array.from({ length: 6 }, (_, i) => kpFrame(i, 1, { hip: { x: 0, y: 0 }, knee: { x: 0, y: 0 } }));
    expect(nearSide(r, ['hip', 'knee'])).toBe(1);
    const l = Array.from({ length: 6 }, (_, i) => kpFrame(i, 0, { hip: { x: 0, y: 0 }, knee: { x: 0, y: 0 } }));
    expect(nearSide(l, ['hip', 'knee'])).toBe(0);
    expect(nearSide([], ['hip'])).toBe(0);
  });
});

describe('segmentLength', () => {
  const mk = (n: number) =>
    Array.from({ length: n }, (_, i) => kpFrame(i, 0, { elbow: { x: 0, y: 0 }, wrist: { x: 60, y: 80 } }));
  it('5프레임이면 중앙값 길이, 4프레임이면 null', () => {
    expect(segmentLength(mk(5), 'forearm', 0)).toBeCloseTo(100);
    expect(segmentLength(mk(4), 'forearm', 0)).toBeNull();
  });
  it('점수가 낮은 프레임은 세지 않는다', () => {
    const fr = [...mk(4), kpFrame(9, 0, { elbow: { x: 0, y: 0, score: 0.1 }, wrist: { x: 60, y: 80 } })];
    expect(segmentLength(fr, 'forearm', 0)).toBeNull();
  });
});

describe('estimateReference floorStanding', () => {
  const feet = (n: number, slope: (x: number) => number, outlierEvery = 0) =>
    Array.from({ length: n }, (_, i) => {
      const x = 100 + i * 20;
      let y = slope(x);
      if (outlierEvery && i % outlierEvery === 0) y -= 100;
      return kpFrame(i, 0, { bigToe: { x, y }, heel: { x: x - 30, y: slope(x - 30) } });
    });
  it('수평 바닥, 이상치 20%에도 20±2', () => {
    const fr = feet(40, () => 900, 5);
    const line = estimateReference(fr, 'floorStanding', 0)!;
    expect(line).not.toBeNull();
    expect(signedDistance({ x: 500, y: 880 }, line)).toBeGreaterThan(18);
    expect(signedDistance({ x: 500, y: 880 }, line)).toBeLessThan(22);
  });
  it('5도 기운 바닥은 수직 거리로 50±2, y 차이로는 50이 아님', () => {
    const k = Math.tan((5 * Math.PI) / 180);
    const f = (x: number) => 900 + k * x;
    const line = estimateReference(feet(40, f), 'floorStanding', 0)!;
    const x0 = 500;
    const c = Math.cos((5 * Math.PI) / 180);
    // 선 위 점에서 수직 위로 50px
    const pt = { x: x0 + 50 * Math.sin((5 * Math.PI) / 180), y: f(x0) - 50 * c };
    const d = signedDistance(pt, line);
    expect(Math.abs(d - 50)).toBeLessThan(2);
    const yDiff = f(pt.x) - pt.y;
    expect(Math.abs(yDiff - 50)).toBeGreaterThan(0.01);
  });
  it('발 점이 9개뿐이면 null', () => {
    const fr = [
      ...Array.from({ length: 4 }, (_, i) => kpFrame(i, 0, { bigToe: { x: i * 10, y: 900 }, heel: { x: i * 10 + 5, y: 900 } })),
      kpFrame(9, 0, { bigToe: { x: 99, y: 900 } }),
    ];
    expect(estimateReference(fr, 'floorStanding', 0)).toBeNull();
  });
});

describe('estimateReference 큰 입력과 빈 프레임', () => {
  it('1000프레임(점 약 4000개)도 빠르고 결과가 맞다', () => {
    const fr = Array.from({ length: 1000 }, (_, i) => {
      const x = 100 + (i % 50) * 20;
      const y = i % 5 === 0 ? 800 : 900;
      return kpFrame(i, 0, { bigToe: { x, y }, heel: { x: x - 30, y } });
    });
    const t0 = Date.now();
    const line = estimateReference(fr, 'floorStanding', 0)!;
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(Math.abs(signedDistance({ x: 500, y: 880 }, line) - 20)).toBeLessThan(2);
  });
  it('kps가 null인 프레임이 섞여도 동작한다', () => {
    const fr = Array.from({ length: 12 }, (_, i) =>
      i % 2 ? { t: i, kps: null } : kpFrame(i, 0, { elbow: { x: 0, y: 0 }, wrist: { x: 0, y: 100 } }),
    );
    expect(segmentLength(fr, 'forearm', 0)).toBeCloseTo(100);
    expect(nearSide(fr, ['elbow'])).toBe(0);
  });
});

describe('estimateReference bar', () => {
  it('손목이 어깨 위인 6프레임이면 y≈200', () => {
    const fr = Array.from({ length: 6 }, (_, i) =>
      kpFrame(i, 0, { shoulder: { x: 500, y: 400 }, wrist: { x: 500, y: 200 + (i % 2) } }),
    );
    const line = estimateReference(fr, 'bar', 0)!;
    expect(Math.abs(signedDistance({ x: 0, y: 150 }, line) - 50)).toBeLessThan(1);
    expect(signedDistance({ x: 0, y: 250 }, line)).toBeLessThan(0);
  });
  it('손목이 어깨 아래인 프레임뿐이면 null', () => {
    const fr = Array.from({ length: 6 }, (_, i) =>
      kpFrame(i, 0, { shoulder: { x: 500, y: 400 }, wrist: { x: 500, y: 600 } }),
    );
    expect(estimateReference(fr, 'bar', 0)).toBeNull();
  });
});

describe('estimateReference floorProne', () => {
  it('손목 (300,800), 발끝 (1100,820)을 지나는 선', () => {
    const fr = Array.from({ length: 6 }, (_, i) =>
      kpFrame(i, 0, { wrist: { x: 300, y: 800 }, bigToe: { x: 1100, y: 820 } }),
    );
    const line = estimateReference(fr, 'floorProne', 0)!;
    expect(Math.abs(signedDistance({ x: 300, y: 800 }, line))).toBeLessThan(1e-6);
    expect(Math.abs(signedDistance({ x: 1100, y: 820 }, line))).toBeLessThan(1e-6);
  });
  it('점이 5개 미만이면 null', () => {
    const fr = Array.from({ length: 4 }, (_, i) =>
      kpFrame(i, 0, { wrist: { x: 300, y: 800 }, bigToe: { x: 1100, y: 820 } }),
    );
    expect(estimateReference(fr, 'floorProne', 0)).toBeNull();
  });
});

describe('estimateReference bench', () => {
  it('몸통 수평 6프레임이면 어깨–엉덩이 선', () => {
    const fr = Array.from({ length: 6 }, (_, i) =>
      kpFrame(i, 0, { shoulder: { x: 200, y: 500 }, hip: { x: 700, y: 520 } }),
    );
    const line = estimateReference(fr, 'bench', 0)!;
    expect(Math.abs(signedDistance({ x: 200, y: 500 }, line))).toBeLessThan(1e-6);
    expect(Math.abs(signedDistance({ x: 700, y: 520 }, line))).toBeLessThan(1e-6);
    expect(signedDistance({ x: 450, y: 400 }, line)).toBeGreaterThan(0);
  });
  it('몸통이 수직이면 null', () => {
    const fr = Array.from({ length: 6 }, (_, i) =>
      kpFrame(i, 0, { shoulder: { x: 500, y: 300 }, hip: { x: 510, y: 700 } }),
    );
    expect(estimateReference(fr, 'bench', 0)).toBeNull();
  });
});

describe('signedDistance', () => {
  it('방향 벡터 부호와 무관하게 위쪽이 +', () => {
    expect(signedDistance({ x: 0, y: 90 }, { p: { x: 0, y: 100 }, dir: { x: 1, y: 0 } })).toBeCloseTo(10);
    expect(signedDistance({ x: 0, y: 90 }, { p: { x: 0, y: 100 }, dir: { x: -1, y: 0 } })).toBeCloseTo(10);
  });
});
