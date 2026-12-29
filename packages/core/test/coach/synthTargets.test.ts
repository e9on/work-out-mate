import { describe, expect, test } from 'vitest';
import { coachExerciseLabel } from '../../src/coach/names';
import {
  KINDS, coachTargets, factsKey, factsKeysOf, makeInputRows, makeStillHitRows, overwriteEvalSetError, makeInputs, pickEvalCasesC, stillHitLead, targetKey, weightRange, type CoachTarget,
} from '../../src/coach/train/synth';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderTemplate } from '../../src/coach/template';
import type { ConclusionKind } from '../../src/coach/types';
import { createHash } from 'node:crypto';
import { inV2CoachScope } from '../../src/exercises/equipment';
import { listSpecs } from '../../src/form/spec';
import { registerBuiltinSpecs } from '../../src/form/specs';
import { templateReasons } from './templateCheck';

registerBuiltinSpecs();
/** 계획 2 범위 밖 28개(계획 3에서 새로 배운 이름). 평가 세트 C는 이 중에서 골랐다. */
const NEW_IN_V3 = () => coachTargets('all').filter((t) => !inV2CoachScope(t.exercise, t.equipment, t.variant));
// 2026-12-16 stillHit 결론을 더하며 바뀜(b5eca7e → 179a3a5): fatigue·allBetter·keepGoing 줄은 오늘 걸린 judge·guide 항목이 없게 만들고,
// 맨몸 allBetter 결론이 "횟수를 늘리거나"로 바뀌었다. 줄 순서·kind 개수와 다른 kind 줄은 그대로다.
// 2026-12-16 수정 1회차(179a3a5 → bf41b2d): weightUpOk 줄도 오늘 걸림을 0으로(60줄), 빠른 내림 행동 구절로 weightDownBetter 결론 3줄이 바뀌었다.
// 2026-12-16 T1 말투·빠른 내림 2초(bf41b2d → 7679104): 600줄 모두 결론이 "~하시길 바랍니다"로 바뀌었다(user 문장도 같이).
// 그중 스쿼트 36줄은 빠른 내림 기준이 1초에서 2초가 되어 합성 내림 시간 값과 좋아진·나빠진 점 문장도 바뀌었다. 줄 순서·kind는 그대로다.
// 2026-12-16 T1 수정 1회차(7679104 → 9b854b9): 피로 결론을 "충분히 쉰 뒤 운동하시길 바랍니다"로 되돌려 fatigue 60줄의 결론·user만 바뀌었다.
// 2026-12-16 T2 결론 규칙(9b854b9 → 87fe481): 600줄이 모두 바뀌었다(같은 user 문장 0줄, 같은 오늘·지난번 기록 0줄, 같은 자리 같은 줄 0줄).
// 까닭: KINDS에 stillHit를 넣어 결론 배정이 10종 60줄씩에서 11종 54~55줄씩(stillHit 55줄)으로 바뀌었고, 1세트 3~6회 모양(15%)·판정 못 한 반복 50%까지·
// 반복 수 ±15% 제한 없앰·촬영 결론은 판정 항목 있는 운동만으로 난수 뽑는 순서가 달라졌다. 결론 문장(할 일 구절·걸린 횟수)·항목 이름·세트 칸도 바뀌었다.
// 2026-12-16 T2 수정 1회차(87fe481 → e6a0491): 600줄이 모두 바뀌었다(같은 자리 같은 줄 0줄, 같은 오늘·지난번 기록 0줄).
// 까닭: 판정 6회 이하에서 1회 걸림도 문턱을 넘게 되어(1세트 3~6회 줄) 결론이 바라는 kind와 달라진 쌍을 다시 뽑으므로 첫 줄부터 난수 순서가 밀렸다.
// 그 밖에 코치 이름(뒷무릎 덜 내림·가슴 덜 내림 등) 바꿈, 버티기 걸린 사실 문장 꼴, 문턱 아래 걸림의 중립 권유, 무게 내림의 판정 항목 우선이 바뀌었다.
// 2026-12-16 T3(e6a0491 → dbc12b7): 무게를 바꾼 weightUpOk·keepGoing(무게 내림) 결론의 "~kg으로 같은 방식으로"를 "~kg으로 지금처럼"으로 바꿔
// 그 52줄의 결론·user만 바뀌었다. 줄 순서·kind·기록 칸은 그대로다.
// 2026-12-16 T4 수정 1회차(dbc12b7 → a674cb6): 덤벨 플라이·사이드 레터럴·덤벨 컬·해머 컬의 무게 최대를 줄여(두 손 합 32·20·32·36kg)
// 그 운동 줄의 무게 값과 그 무게를 담은 결론·나빠진 점이 바뀌었다(뽑는 칸 수가 줄어 난수 순서도 밀린다).
// 2026-12-23(a674cb6 → fd391f1): 스쿼트 빠른 내림을 반복 시간(내림+올림) 기준으로 바꿔 코치 이름(평균 반복 시간)과
// 할 일(반복을 더 천천히 하)만 바뀌었다. 줄 순서·kind·값은 그대로다.
// 2026-12-28(fd391f1 → 8243896): 스쿼트 뒤꿈치 판정을 꺼서(Heavy 측면 영상 헛경보) 스쿼트 판정 항목에서 heel이 빠졌다.
// 뒤꿈치 줄이 없어지고 뽑는 항목 수가 줄어 난수 순서도 밀린다.
// 2026-12-30(7be0d06 → 이 커밋): 피로 결론을 빼서 학습 입력이 fatigue 줄을 만들지 않게 되었다(11종 → 10종, 종마다 59~61줄).
// 결론 배정이 바뀌어 첫 줄부터 난수 순서가 밀렸다. 바벨 스쿼트는 안전 안내가 실패 지점을 막아 모두 좋아짐 권유도 바뀌었다.
const HASH = 'e8c2da516e95ab9e87b226b4cf0c54d5b4337602';

const T = (exercise: CoachTarget['exercise'], equipment: CoachTarget['equipment'], variant: CoachTarget['variant']): CoachTarget => ({ exercise, equipment, variant });
const keys = (which: 'trained' | 'untrained' | 'all') => coachTargets(which).map(targetKey);
const make = (targets: { target: CoachTarget; n: number }[], seed = 5) =>
  makeInputRows({ dists: {}, seed, split: 'train', targets });

describe('coachTargets', () => {
  test('all_trained_after_v3', () => {
    // 원암 랫풀다운(2026-12-23 추가)만 아직 배우지 않았다
    expect(coachTargets('untrained').map(targetKey)).toEqual(['oneArmLatPulldown/cable/standard']);
    expect(coachTargets('trained')).toHaveLength(46);
    expect(coachTargets('all')).toHaveLength(47);
  });

  test('new_in_v3_membership', () => {
    expect(NEW_IN_V3()).toHaveLength(29);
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
      // T2(A14): 세트 수를 밝히고 2세트 이상이면 '합'
      expect(r.facts.오늘.세트).toMatch(/^\d세트 양쪽 버틴 시간( 합)? /);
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
        const text = renderTemplate(r.facts);
        const reasons = templateReasons(r.facts, text);
        if (reasons.length > 0) bad.push(`${r.target} ${r.kind}: ${reasons.join(',')} ${text}`);
      }
      // T2(E4): 판정 항목이 없는 카프 레이즈는 촬영 결론이 빠져 첫 기록·이어 가기 두 가지다
      expect(seen.size, `${targetKey(target)} 결론 종류`).toBeGreaterThanOrEqual(target.exercise === 'calfRaise' ? 2 : 3);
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

describe('makeStillHitRows(stillHit 평가 입력)', () => {
  const official = ['eval_cases.jsonl', 'eval_cases_b.jsonl', 'eval_cases_c.jsonl'].flatMap((n) =>
    readFileSync(fileURLToPath(new URL(`../../../../ml/llm_coach/${n}`, import.meta.url)), 'utf-8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)));
  const exclude = factsKeysOf(official);
  const rows = makeStillHitRows({ dists: {}, seed: 7, n: 20, exclude });

  test('20개 모두 진짜 buildCoachFacts가 stillHit이고, 공식 세트와 겹치지 않으며 답 틀이 검사를 통과한다', () => {
    expect(rows).toHaveLength(20);
    for (const r of rows) {
      const f = buildCoachFacts(r.pair.today, r.pair.last);
      expect(f.kind, r.id).toBe('stillHit');
      expect(f).toEqual(r.facts);
      expect(exclude.has(factsKey(f)), r.id).toBe(false);
      expect(templateReasons(f), r.id).toEqual([]);
    }
    expect(new Set(rows.map((r) => factsKey(r.facts))).size).toBe(20);
    expect(new Set(rows.map((r) => r.target)).size).toBe(20);
    expect(new Set(rows.map((r) => r.exercise)).size).toBeGreaterThanOrEqual(15);
  });

  test('맨몸 스쿼트 빠른 내림·푸시업 몸 일직선을 넣고, 앞 문장 종류를 섞는다', () => {
    expect(rows.some((r) => r.target === 'squat/bodyweight/standard' && r.facts.결론.includes('반복을 더 천천히 하'))).toBe(true);
    expect(rows.some((r) => r.target === 'pushup/bodyweight/standard' && r.facts.결론.includes('몸을 곧게'))).toBe(true);
    const leads = rows.map((r) => stillHitLead(r.facts));
    for (const l of ['same', 'better', 'weightUp'] as const) expect(leads.filter((x) => x === l).length, l).toBeGreaterThanOrEqual(3);
  });

  test('같은 시드면 같은 결과, 학습 KINDS에도 stillHit가 있다(T2)', () => {
    expect(makeStillHitRows({ dists: {}, seed: 7, n: 20, exclude }).map((r) => r.facts)).toEqual(rows.map((r) => r.facts));
    expect(KINDS).toContain('stillHit');
  });
});
