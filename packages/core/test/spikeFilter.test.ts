import { describe, expect, it } from 'vitest';
import { SignalFilter, SpikeFilter } from '../src/pose/signal';

const run = (f: { next(v: number | null): number | null }, xs: Array<number | null>) => xs.map((x) => f.next(x));

describe('SpikeFilter(3장, 15°)', () => {
  it('평소 값은 바꾸지 않는다(장면마다 10° 이하로 움직이면 그대로, 30장/초에 초당 300°)', () => {
    const xs = [170, 160, 150, 140, 130, 120, 110, 100, 95, 90, 95, 105, 115, 125, 135, 145, 155, 165, 170];
    expect(run(new SpikeFilter(3, 15), xs)).toEqual(xs);
  });

  it('1장만 튄 값은 중앙값으로 바꾼다', () => {
    expect(run(new SpikeFilter(3, 15), [170, 170, 100, 170, 170])).toEqual([170, 170, 170, 170, 170]);
  });

  it('2장 이어 튄 값은 진짜 움직임으로 보고 둘째 장부터 받아들인다', () => {
    expect(run(new SpikeFilter(3, 15), [170, 170, 100, 100, 100])).toEqual([170, 170, 170, 100, 100]);
  });

  it('가림(null)은 null로 내고 창에 넣지 않는다', () => {
    expect(run(new SpikeFilter(3, 15), [170, null, 170, 100, 170])).toEqual([170, null, 170, 170, 170]);
  });
});

describe('SignalFilter', () => {
  it('튐을 자른 뒤 EMA를 건다(튄 장면이 EMA에 들어가지 않는다)', () => {
    expect(run(new SignalFilter(3, 15, 0.5), [170, 170, 100, 170])).toEqual([170, 170, 170, 170]);
  });
});
