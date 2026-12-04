import { beforeEach, describe, expect, it } from 'vitest';
import { HALPE } from '../src/form/halpe';
import {
  __resetSpecsForTest,
  listSpecs,
  registerSpec,
  specFor,
  validateSpec,
  type CheckSpec,
  type ExerciseSpec,
} from '../src/form/spec';

function makeSpec(over: Partial<ExerciseSpec> = {}): ExerciseSpec {
  return {
    id: 'x',
    label: '테스트',
    equipment: 'bodyweight',
    unilateral: false,
    views: [{ view: 'side', checks: ['depth'] }],
    defaultView: 'side',
    checks: [
      {
        id: 'depth',
        label: '깊이',
        tier: 'judge',
        source: 'paper',
        kind: 'angle',
        joints: ['hip', 'knee', 'ankle'],
        at: 'bottom',
        op: 'gt',
        threshold: 100,
      },
    ],
    ...over,
  };
}

describe('validateSpec', () => {
  it('문제 없는 설정은 빈 배열', () => {
    expect(validateSpec(makeSpec())).toEqual([]);
  });

  it('항목 id 중복', () => {
    const [first] = makeSpec().checks as [CheckSpec];
    const spec = makeSpec({ checks: [first, first] });
    expect(validateSpec(spec)).toContain('항목 id 중복: depth');
  });

  it('views가 없는 항목 id를 가리킴', () => {
    const spec = makeSpec({ views: [{ view: 'side', checks: ['nope'] }] });
    expect(validateSpec(spec).length).toBeGreaterThan(0);
  });

  it('defaultView가 views에 없음', () => {
    const spec = makeSpec({ defaultView: 'front' });
    expect(validateSpec(spec).length).toBeGreaterThan(0);
  });

  it('info가 아닌 custom의 op가 null', () => {
    const spec = makeSpec({
      views: [{ view: 'side', checks: ['c'] }],
      checks: [
        { id: 'c', label: 'c', tier: 'judge', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'perRep' },
      ],
    });
    expect(validateSpec(spec).length).toBeGreaterThan(0);
  });

  it('info custom은 op가 null이어도 됨', () => {
    const spec = makeSpec({
      views: [{ view: 'side', checks: ['c'] }],
      checks: [
        { id: 'c', label: 'c', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'perRep' },
      ],
    });
    expect(validateSpec(spec)).toEqual([]);
  });
});

describe('등록표', () => {
  beforeEach(() => __resetSpecsForTest());

  it('등록 뒤 specFor가 돌려주고 없으면 null', () => {
    const spec = makeSpec();
    registerSpec(spec);
    expect(specFor('x')).toBe(spec);
    expect(specFor('zzz')).toBeNull();
    expect(listSpecs()).toEqual([spec]);
  });

  it('같은 id 두 번 등록하면 예외', () => {
    registerSpec(makeSpec());
    expect(() => registerSpec(makeSpec())).toThrow();
  });
});

describe('HALPE 번호', () => {
  it('26점 번호', () => {
    expect(HALPE.L_WRIST).toBe(9);
    expect(HALPE.R_HEEL).toBe(25);
    expect(HALPE.HIP_MID).toBe(19);
  });
});
