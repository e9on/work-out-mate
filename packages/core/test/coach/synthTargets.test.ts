import { describe, expect, test } from 'vitest';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { coachExerciseLabel } from '../../src/coach/names';
import {
  KINDS, coachTargets, factsKey, makeInputRows, pickEvalCasesC, targetKey, weightRange, type CoachTarget,
} from '../../src/coach/synth';
import { renderTemplate } from '../../src/coach/template';
import type { ConclusionKind } from '../../src/coach/types';
import { registerBuiltinSpecs } from '../../src/form/specs';

registerBuiltinSpecs();

const T = (exercise: CoachTarget['exercise'], equipment: CoachTarget['equipment'], variant: CoachTarget['variant']): CoachTarget => ({ exercise, equipment, variant });
const keys = (which: 'trained' | 'untrained' | 'all') => coachTargets(which).map(targetKey);
const make = (targets: { target: CoachTarget; n: number }[], seed = 5) =>
  makeInputRows({ dists: {}, seed, split: 'train', targets });

describe('coachTargets', () => {
  test('untrained_is_28', () => {
    expect(coachTargets('untrained')).toHaveLength(28);
    expect(coachTargets('trained')).toHaveLength(18);
    expect(coachTargets('all')).toHaveLength(46);
  });

  test('untrained_membership', () => {
    const u = keys('untrained');
    for (const k of [
      'dumbbellCurl/dumbbell/alternating', 'hammerCurl/dumbbell/alternating', 'pushup/bodyweight/incline',
      'pullup/bodyweight/chinup', 'squat/dumbbell/standard', 'sidePlank/bodyweight/standard',
    ]) expect(u).toContain(k);
    expect(u).not.toContain('dumbbellCurl/dumbbell/standard');
    expect(u).not.toContain('dumbbellCurl/barbell/alternating');
    expect(keys('all')).not.toContain('dumbbellCurl/barbell/alternating');
  });
});

describe('대상 모드 입력', () => {
  test('target_counts', () => {
    const rows = make([{ target: T('squat', 'dumbbell', 'standard'), n: 85 }]);
    expect(rows).toHaveLength(85);
    for (const r of rows) {
      expect(r.target).toBe('squat/dumbbell/standard');
      expect(r.facts.운동).toBe('고블릿 스쿼트');
    }
  });

  test('target_pairs_same_target', () => {
    const all = coachTargets('all');
    const rows = make(all.map((target) => ({ target, n: 20 })), 11);
    const WEIGHT = new Set<ConclusionKind>(['weightUpWorse', 'weightUpOk', 'weightDownBetter']);
    let withLast = 0;
    for (const r of rows) {
      const t = all.find((x) => targetKey(x) === r.target)!;
      const label = coachExerciseLabel(t.exercise, t.equipment, t.variant);
      for (const s of [r.pair.today, r.pair.last]) {
        if (!s) continue;
        expect(s.exercise).toBe(t.exercise);
        expect(s.equipment).toBe(t.equipment);
        expect(s.variant).toBe(t.variant);
        expect(s.label).toBe(label);
      }
      if (r.pair.last) withLast++;
      if (WEIGHT.has(r.kind)) {
        expect(r.pair.today.weightKg, `${r.target} ${r.kind}`).not.toBeNull();
        expect(r.pair.last!.weightKg, `${r.target} ${r.kind}`).not.toBeNull();
      }
    }
    expect(withLast).toBeGreaterThan(0);
  });

  test('alternating_not_sided', () => {
    for (const t of [T('dumbbellCurl', 'dumbbell', 'alternating'), T('hammerCurl', 'dumbbell', 'alternating')]) {
      for (const r of make([{ target: t, n: 20 }])) {
        expect(r.pair.today.sides).toBeUndefined();
        expect(r.pair.last?.sides).toBeUndefined();
      }
    }
    const row = make([{ target: T('oneArmRow', 'dumbbell', 'standard'), n: 20 }]);
    for (const r of row) {
      expect(r.pair.today.sides).toBeDefined();
      if (r.pair.last) expect(r.pair.last.sides).toBeDefined();
    }
  });

  test('sidePlank_hold_sides', () => {
    const rows = make([{ target: T('sidePlank', 'bodyweight', 'standard'), n: 20 }]);
    for (const r of rows) {
      const s = r.pair.today;
      expect(s.heldSec).not.toBeNull();
      expect(s.sides!.left).toHaveLength(s.repsPerSet.length);
      expect(r.facts.오늘.세트).toMatch(/^양쪽 버틴 시간 합 /);
    }
  });

  test('bodyweight_no_weight', () => {
    for (const t of [T('pushup', 'bodyweight', 'incline'), T('pullup', 'bodyweight', 'chinup'), T('sidePlank', 'bodyweight', 'standard')]) {
      for (const r of make([{ target: t, n: 20 }])) {
        expect(r.pair.today.weightKg).toBeNull();
        if (r.pair.last) expect(r.pair.last.weightKg).toBeNull();
      }
    }
  });

  test('무게는 대상의 범위 안이다(스쿼트 맨몸·런지 맨몸은 없다)', () => {
    const wr = weightRange('squat', 'dumbbell')!;
    for (const r of make([{ target: T('squat', 'dumbbell', 'standard'), n: 40 }])) {
      for (const s of [r.pair.today, r.pair.last]) if (s) {
        expect(s.weightKg!).toBeGreaterThanOrEqual(wr.min);
        expect(s.weightKg!).toBeLessThanOrEqual(wr.max);
      }
    }
    for (const r of make([{ target: T('squat', 'bodyweight', 'standard'), n: 20 }])) expect(r.pair.today.weightKg).toBeNull();
  });

  test('같은 시드면 같다', () => {
    const t = [{ target: T('pullup', 'bodyweight', 'chinup'), n: 10 }];
    expect(make(t, 3)).toEqual(make(t, 3));
  });

  test('untrained_template_passes_check', () => {
    const bad: string[] = [];
    for (const target of coachTargets('untrained')) {
      const rows = make([{ target, n: 60 }], 21);
      const seen = new Set<ConclusionKind>();
      for (const r of rows) {
        if (seen.has(r.kind)) continue;
        seen.add(r.kind);
        const res = checkAnswer(r.facts, renderTemplate(r.facts));
        if (!res.ok) bad.push(`${r.target} ${r.kind}: ${JSON.stringify(res)}`);
      }
      expect(seen.size, `${targetKey(target)} 결론 종류`).toBeGreaterThanOrEqual(3);
    }
    expect(bad).toEqual([]);
  });
});

describe('pickEvalCasesC', () => {
  const rows = makeInputRows({
    dists: {}, seed: 9, split: 'eval', targets: coachTargets('untrained').map((target) => ({ target, n: 10 })),
  });

  test('pickC_distinct_targets', () => {
    const avoid = new Set(rows.slice(0, 15).map((r) => factsKey(r.facts)));
    const c = pickEvalCasesC(rows, 20, avoid);
    expect(c).toHaveLength(20);
    expect(new Set(c.map((r) => r.target)).size).toBe(20);
    for (const r of c) expect(avoid.has(factsKey(r.facts))).toBe(false);
    expect(new Set(c.map((r) => r.kind)).size).toBeGreaterThanOrEqual(6);
    expect(pickEvalCasesC(rows, 20, avoid).map((r) => r.id)).toEqual(c.map((r) => r.id));
    expect(KINDS.length).toBe(10);
  });
});
