import { beforeEach, describe, expect, it } from 'vitest';
import { HALPE } from '../src/form/halpe';
import { ROMANIAN_DEADLIFT_SPEC } from '../src/form/specs/deadlifts';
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

describe('도구별 차이', () => {
  beforeEach(() => {
    __resetSpecsForTest();
    registerSpec(ROMANIAN_DEADLIFT_SPEC);
  });

  it('도구를 주면 항목 이름이 바뀌고 원본은 그대로', () => {
    const label = (e?: 'dumbbell') =>
      specFor('romanianDeadlift', e)!.checks.find((c) => c.id === 'barDistance')!.label;
    expect(label('dumbbell')).toBe('덤벨이 몸에서 멂');
    expect(label()).toBe('바가 몸에서 멂');
    expect(ROMANIAN_DEADLIFT_SPEC.checks.find((c) => c.id === 'barDistance')!.label).toBe('바가 몸에서 멂');
  });

  it('byEquipment가 없는 도구는 지금과 같다', () => {
    expect(specFor('romanianDeadlift', 'barbell')).toEqual(specFor('romanianDeadlift'));
  });

  it('checks를 주면 항목과 촬영 각도의 항목이 같이 걸러진다', () => {
    registerSpec(makeSpec({ id: 'y', byEquipment: { dumbbell: { checks: ['depth'] } },
      checks: [...makeSpec().checks, { ...makeSpec().checks[0]!, id: 'other' } as CheckSpec],
      views: [{ view: 'side', checks: ['depth', 'other'] }] }));
    const s = specFor('y', 'dumbbell')!;
    expect(s.checks.map((c) => c.id)).toEqual(['depth']);
    expect(s.views[0]!.checks).toEqual(['depth']);
    expect(specFor('y')!.checks).toHaveLength(2);
  });

  it('byEquipment.checks가 없는 항목 id를 가리키면 validateSpec이 문제로 알린다', () => {
    const problems = validateSpec(makeSpec({ byEquipment: { dumbbell: { checks: ['nope'] }, barbell: { labels: { nope2: 'x' } } } }));
    expect(problems.some((p) => p.includes('nope'))).toBe(true);
  });

  it('byVariant.checks가 없는 항목 id를 가리키면 validateSpec이 문제로 알린다', () => {
    const problems = validateSpec(
      makeSpec({ byVariant: { incline: { checks: ['nope1'], labels: { nope2: 'x' }, tiers: { nope3: 'guide' } } } }),
    );
    for (const id of ['nope1', 'nope2', 'nope3']) expect(problems.some((p) => p.includes(id))).toBe(true);
    expect(validateSpec(makeSpec({ byVariant: { incline: { checks: ['depth'], tiers: { depth: 'guide' } } } }))).toEqual([]);
  });

  it('byVariant는 도구 거르기 뒤에 적용되고 tier를 덮어쓰면 source가 provisional', () => {
    registerSpec(makeSpec({ id: 'z', byVariant: { incline: { tiers: { depth: 'guide' }, labels: { depth: '얕음' } } } }));
    const s = specFor('z', undefined, 'incline')!;
    expect(s.checks[0]).toMatchObject({ tier: 'guide', source: 'provisional', label: '얕음' });
    expect(specFor('z')!.checks[0]).toMatchObject({ tier: 'judge', source: 'paper', label: '깊이' });
  });
});
