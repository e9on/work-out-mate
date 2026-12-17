import { describe, expect, it } from 'vitest';
import { toSummaryCheck } from '../../src/coach/buildFacts';
import { registerBuiltinSpecs } from '../../src/form/specs';
import { specFor } from '../../src/form/spec';
import type { CheckSpec } from '../../src/form/spec';
import type { CheckResult } from '../../src/form/engine';

registerBuiltinSpecs();
const descentSpec = (): CheckSpec => specFor('squat', 'barbell')!.checks.find((c) => c.id === 'descent')!;

const cr = (o: Partial<CheckResult>): CheckResult => ({
  id: 'descent',
  tier: 'guide',
  value: null,
  hit: false,
  hitIndexes: [],
  judged: 5,
  total: 5,
  skipped: null,
  ...o,
});

describe('toSummaryCheck: 세트 평균 항목은 저장된 hit 대신 지금 문턱으로 다시 판정(I1)', () => {
  it('옛 1초 기준으로 저장된 1.6초(hit false)는 지금 2초 기준으로 걸림', () => {
    expect(toSummaryCheck(descentSpec(), cr({ value: 1600, hit: false }))).toMatchObject({ hit: 1, value: 1.6, unit: '초' });
  });

  it('옛 기준으로 걸림이 저장됐어도 지금 기준에 안 걸리면 hit 0', () => {
    expect(toSummaryCheck(descentSpec(), cr({ value: 2400, hit: true }))).toMatchObject({ hit: 0, value: 2.4 });
  });

  it('값이 없으면 hit 0', () => {
    expect(toSummaryCheck(descentSpec(), cr({ value: null, hit: true, judged: 0 }))).toMatchObject({ hit: 0, value: null });
  });
});

describe('toSummaryCheck: 걸림은 찍히는 값(0.1초 반올림)으로 판정(M6)', () => {
  it('1.97초·1.95초는 2.0초로 찍히므로 2초 미만 기준에 걸리지 않는다', () => {
    expect(toSummaryCheck(descentSpec(), cr({ value: 1970, hit: true }))).toMatchObject({ hit: 0, value: 2 });
    expect(toSummaryCheck(descentSpec(), cr({ value: 1950, hit: true }))).toMatchObject({ hit: 0, value: 2 });
  });

  it('1.94초는 1.9초로 찍히고 걸린다', () => {
    expect(toSummaryCheck(descentSpec(), cr({ value: 1940, hit: false }))).toMatchObject({ hit: 1, value: 1.9 });
  });

  it('참고(info) 항목은 문턱이 있어도 걸리지 않는다', () => {
    const info = { ...descentSpec(), tier: 'info' } as CheckSpec;
    expect(toSummaryCheck(info, cr({ value: 1000, hit: false }))).toMatchObject({ hit: 0 });
  });
});
