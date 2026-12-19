import { describe, expect, it } from 'vitest';
import { routineSetWeightKg, stepWeightKg } from '../src/session/model';

const base = { exercise: 'dumbbellBench', sets: 4, target: { kind: 'reps', reps: 6 }, restSec: 60 } as const;

describe('routineSetWeightKg·stepWeightKg', () => {
  it('목록이 없으면 모든 세트가 weightKg다', () => {
    expect([0, 3].map((i) => routineSetWeightKg({ ...base, weightKg: 23 }, i))).toEqual([23, 23]);
  });
  it('목록이 있으면 세트마다 그 값이다', () => {
    const re = { ...base, weightKg: 23, setWeightsKg: [23, 33, 33, 23] };
    expect([0, 1, 2, 3].map((i) => routineSetWeightKg(re, i))).toEqual([23, 33, 33, 23]);
  });
  it('목록의 0은 무게 없음이다', () => {
    expect(routineSetWeightKg({ ...base, setWeightsKg: [0, 20, 20, 20] }, 0)).toBeUndefined();
  });
  it('목록보다 뒤 세트는 weightKg로 돌아간다', () => {
    expect(routineSetWeightKg({ ...base, weightKg: 23, setWeightsKg: [30] }, 2)).toBe(23);
  });
  it('stepWeightKg는 5씩, 0~500 안에서 움직인다', () => {
    expect([stepWeightKg(0, -1), stepWeightKg(0, 1), stepWeightKg(32.5, 1), stepWeightKg(498, 1), stepWeightKg(3, -1)]).toEqual([0, 5, 37.5, 500, 0]);
  });
});
