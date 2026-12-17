import { describe, expect, it } from 'vitest';
import { angle2d } from '../src/form/geometry';
import { mean, median, nearestRankPercentile, percentile } from '../src/form/stats';

describe('form/stats', () => {
  it('median', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it('mean', () => {
    expect(mean([])).toBeNull();
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });
  it('percentile은 선형 보간', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.9)).toBeCloseTo(4.6, 10);
  });
  it('nearestRankPercentile', () => {
    expect(nearestRankPercentile([5, 1, 4, 2, 3], 0.9)).toBe(5);
    expect(nearestRankPercentile([], 0.9)).toBeNull();
  });
  it('angle2d', () => {
    const p = (x: number, y: number) => ({ x, y, score: 1 });
    expect(angle2d(p(1, 0), p(0, 0), p(0, 1))).toBeCloseTo(90, 10);
    expect(angle2d(p(0, 0), p(0, 0), p(0, 1))).toBeNaN();
  });
});
