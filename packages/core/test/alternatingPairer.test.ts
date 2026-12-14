import { describe, expect, it } from 'vitest';
import { AlternatingPairer } from '../src/counter/alternatingPairer';
import type { RepEvent } from '../src/counter/repEngine';

const ev = (i: number): RepEvent => ({
  index: i, startT: i * 1000, turnT: i * 1000 + 400, endT: i * 1000 + 800, outMs: 400, backMs: 400, valley: 50, valleyT: i * 1000 + 400,
});

describe('AlternatingPairer', () => {
  it('오른팔·왼팔을 번갈아 6번씩 하면 6회', () => {
    const p = new AlternatingPairer();
    const pairs = [];
    for (let i = 0; i < 12; i++) {
      const r = p.push(i % 2 === 0 ? 'right' : 'left', ev(i));
      if (r) pairs.push(r);
    }
    expect(pairs.map((x) => x.pair.index)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('왼팔로 시작해도 센다', () => {
    const p = new AlternatingPairer();
    expect(p.push('left', ev(0))).toBeNull();
    const r = p.push('right', ev(1))!;
    expect(r.first.side).toBe('left');
    expect(r.second.side).toBe('right');
  });

  it('같은 팔을 연달아 하면 두 번째는 세지 않는다', () => {
    const p = new AlternatingPairer();
    expect(p.push('right', ev(0))).toBeNull();
    expect(p.push('right', ev(1))).toBeNull();
    const r = p.push('left', ev(2))!;
    expect(r.pair.index).toBe(1);
    expect(r.first.ev).toEqual(ev(0));
  });

  it('한 번 놓쳐도 다음 짝에서 맞춰진다', () => {
    const p = new AlternatingPairer();
    const out = [p.push('right', ev(0)), p.push('right', ev(2)), p.push('left', ev(3))].filter(Boolean);
    expect(out).toHaveLength(1);
  });

  it('짝 반복 시각은 첫 팔 시작부터 둘째 팔 끝', () => {
    const p = new AlternatingPairer();
    p.push('right', ev(0));
    const r = p.push('left', ev(1))!;
    expect(r.pair.startT).toBe(r.first.ev.startT);
    expect(r.pair.endT).toBe(r.second.ev.endT);
    expect(r.pair.valleyT).toBe(r.second.ev.valleyT);
  });

  it('reset하면 처음부터', () => {
    const p = new AlternatingPairer();
    p.push('right', ev(0));
    p.reset();
    expect(p.push('left', ev(1))).toBeNull();
    expect(p.push('right', ev(2))!.pair.index).toBe(1);
  });
});
