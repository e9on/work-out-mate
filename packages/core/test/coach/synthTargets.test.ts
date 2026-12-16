import { describe, expect, test } from 'vitest';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { coachExerciseLabel } from '../../src/coach/names';
import {
  coachTargets, factsKey, factsKeysOf, makeInputRows, overwriteEvalSetError, makeInputs, pickEvalCasesC, targetKey, weightRange, type CoachTarget,
} from '../../src/coach/synth';
import { renderTemplate } from '../../src/coach/template';
import type { ConclusionKind } from '../../src/coach/types';
import { createHash } from 'node:crypto';
import { inV2CoachScope } from '../../src/exercises/equipment';
import { listSpecs } from '../../src/form/spec';
import { registerBuiltinSpecs } from '../../src/form/specs';

registerBuiltinSpecs();
/** 계획 2 범위 밖 28개(계획 3에서 새로 배운 이름). 평가 세트 C는 이 중에서 골랐다. */
const NEW_IN_V3 = () => coachTargets('all').filter((t) => !inV2CoachScope(t.exercise, t.equipment, t.variant));
// 2026-12-16 stillHit 결론을 더하며 바뀜(b5eca7e → 179a3a5): fatigue·allBetter·keepGoing 줄은 오늘 걸린 judge·guide 항목이 없게 만들고,
// 맨몸 allBetter 결론이 "횟수를 늘리거나"로 바뀌었다. 줄 순서·kind 개수와 다른 kind 줄은 그대로다.
const HASH = '179a3a5a4b4e3a018acff9bd9daf9a317150641c';

const T = (exercise: CoachTarget['exercise'], equipment: CoachTarget['equipment'], variant: CoachTarget['variant']): CoachTarget => ({ exercise, equipment, variant });
const keys = (which: 'trained' | 'untrained' | 'all') => coachTargets(which).map(targetKey);
const make = (targets: { target: CoachTarget; n: number }[], seed = 5) =>
  makeInputRows({ dists: {}, seed, split: 'train', targets });

describe('coachTargets', () => {
  test('all_trained_after_v3', () => {
    expect(coachTargets('untrained')).toHaveLength(0);
    expect(coachTargets('trained')).toHaveLength(46);
    expect(coachTargets('all')).toHaveLength(46);
  });

  test('new_in_v3_membership', () => {
    expect(NEW_IN_V3()).toHaveLength(28);
    const u = NEW_IN_V3().map(targetKey);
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
    for (const target of NEW_IN_V3()) {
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
    dists: {}, seed: 9, split: 'eval', targets: NEW_IN_V3().map((target) => ({ target, n: 10 })),
  });

  test('pickC_distinct_targets', () => {
    const avoid = new Set(rows.slice(0, 15).map((r) => factsKey(r.facts)));
    const c = pickEvalCasesC(rows, 20, avoid);
    expect(c).toHaveLength(20);
    expect(new Set(c.map((r) => r.target)).size).toBe(20);
    for (const r of c) expect(avoid.has(factsKey(r.facts))).toBe(false);
    expect(new Set(c.map((r) => r.kind)).size).toBeGreaterThanOrEqual(6);
    expect(pickEvalCasesC(rows, 20, avoid).map((r) => r.id)).toEqual(c.map((r) => r.id));
  });
});

describe('옛 길과 공식 세트 피하기', () => {
  test('legacy_path_unchanged', () => {
    // 대상 길을 더하기 전(79be8f8)과 같은 입력이어야 한다. 의도해서 바꿀 때만 이 값을 바꾼다.
    const rows = makeInputs({ specs: listSpecs(), dists: {}, seed: 7, total: 600, split: 'train' });
    expect(createHash('sha1').update(JSON.stringify(rows)).digest('hex')).toBe(HASH);
  });

  test('factsKeysOf는 facts 줄과 input 줄(평가 세트)을 모두 받는다', () => {
    const r = make([{ target: T('pushup', 'bodyweight', 'incline'), n: 2 }])[0]!;
    const asEval = { input: { 운동: r.facts.운동, 오늘: r.facts.오늘, 지난번: r.facts.지난번 } };
    expect([...factsKeysOf([asEval])]).toEqual([factsKey(r.facts)]);
    expect([...factsKeysOf([{ facts: r.facts }])]).toEqual([factsKey(r.facts)]);
  });

  test('factsKeysOf는 facts도 input도 없는 줄이면 몇 번째 줄인지 알려 준다', () => {
    expect(() => factsKeysOf([{ facts: { 운동: 'x', 오늘: {}, 지난번: null } }, { id: 'a' }])).toThrow('2번째 줄');
  });

  test('overwrite_refused: 이미 있는 평가 세트 파일은 덮어쓰지 않는다', () => {
    expect(overwriteEvalSetError('c.jsonl', true)).toMatch(/바꾸지 않습니다/);
    expect(overwriteEvalSetError('c.jsonl', false)).toBeNull();
  });
});
