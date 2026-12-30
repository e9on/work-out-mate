import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { D_CONDS, daysBefore, isNewExercise, keepWithHit, maxPerTarget } from '../../src/coach/train/evalSetD';
import { KINDS, factsKey, factsKeysOf } from '../../src/coach/train/synth';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts, ExerciseSummary } from '../../src/coach/types';
import type { ExerciseId } from '../../src/exercises/definitions';
import { templateReasons } from './templateCheck';

/**
 * v4 평가 세트(coach-v4 T4) 고정 시험. 세트는 결과를 본 뒤 바꾸지 않는다.
 * 쌍 파일(eval_cases_v4_pairs.jsonl)의 오늘·지난번 요약을 지금 buildCoachFacts에 넣은 결과가 세트 줄과 같아야 한다.
 * 이 시험이 깨지면 결론 규칙이 바뀐 것이다: 세트를 고치지 말고, 새 이름으로 세트를 다시 만들지 정한다.
 */
const ml = (n: string) => fileURLToPath(new URL(`../../../../ml/llm_coach/${n}`, import.meta.url));
const read = (n: string): Record<string, any>[] =>
  readFileSync(ml(n), 'utf-8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

const SETS = { v4a: 'eval_cases_v4a.jsonl', v4b: 'eval_cases_v4b.jsonl', v4c: 'eval_cases_v4c.jsonl', v4d: 'eval_cases_v4d.jsonl' } as const;
const SIZE = { v4a: 20, v4b: 20, v4c: 20, v4d: 40 } as const;
const sets = Object.fromEntries(Object.entries(SETS).map(([k, n]) => [k, read(n)])) as Record<keyof typeof SETS, Record<string, any>[]>;
const pairs = read('eval_cases_v4_pairs.jsonl') as { id: string; set: keyof typeof SETS; today: ExerciseSummary; last: ExerciseSummary | null }[];
const pairOf = new Map(pairs.map((p) => [`${p.set}/${p.id}`, p]));
const all = Object.entries(sets).flatMap(([set, rows]) => rows.map((c) => ({ set: set as keyof typeof SETS, c })));

const asFacts = (c: Record<string, any>): CoachFacts => ({ ...c.input, kind: c.kind, mustTerms: c.must, forbidden: c.forbidden });

describe('v4 평가 세트', () => {
  test('줄 수: A4·B4·C4 20개, D 40개, 쌍 100개(세트마다 한 줄씩)', () => {
    for (const k of Object.keys(SETS) as (keyof typeof SETS)[]) expect(sets[k], k).toHaveLength(SIZE[k]);
    expect(pairs).toHaveLength(100);
    expect(new Set(pairs.map((p) => `${p.set}/${p.id}`)).size).toBe(100);
    expect(new Set(all.map((x) => x.c.id)).size).toBe(100);
  });

  test('지금 buildCoachFacts 결과와 같다(kind·must·forbidden·운동·오늘·지난번)', () => {
    // 2026-12-30 의도한 바꿈: 피로 결론을 뺐으므로 피로 줄은 비교하지 않는다.
    for (const { set, c } of all.filter((x) => x.c.kind !== 'fatigue')) {
      const p = pairOf.get(`${set}/${c.id}`);
      expect(p, c.id).toBeDefined();
      const f = buildCoachFacts(p!.today, p!.last);
      // 2026-12-23 의도한 바꿈: 스쿼트 빠른 내림이 반복 시간(내림+올림) 기준이 되어 이름과 할 일 문구만 바뀌었다.
      // 세트 파일은 v4 평가 기록이라 고치지 않고, 그 두 문구만 옛 말로 되돌려 비교한다(다른 바뀜은 그대로 잡는다).
      // 2026-12-29 의도한 바꿈: 문장(좋아진·나빠진 점·결론·근거)을 사람 말로 다시 썼으므로 비교하지 않는다. 문장은 buildFacts 시험이 본다.
      const old = (s: unknown): unknown => (typeof s === 'string'
        ? s.replaceAll('평균 반복 시간', '평균 내려가는 시간').replaceAll('반복을 더 천천히 하는 데', '더 천천히 내려가는 데')
        : Array.isArray(s) ? s.map(old) : s && typeof s === 'object' ? Object.fromEntries(Object.entries(s).map(([k, v]) => [old(k) as string, old(v)])) : s);
      const { 운동, 오늘, 지난번 } = c.input;
      expect({ 운동, 오늘, 지난번, kind: c.kind, must: c.must, forbidden: c.forbidden }, c.id).toEqual(old({
        운동: f.운동, 오늘: f.오늘, 지난번: f.지난번, kind: f.kind, must: f.mustTerms, forbidden: f.forbidden,
      }));
      expect(c.exercise, c.id).toBe(p!.today.exercise);
    }
  });

  test('네 세트끼리, 옛 세트 A·B·C와 factsKey가 겹치지 않는다', () => {
    const keys = all.map((x) => factsKey(asFacts(x.c)));
    expect(new Set(keys).size).toBe(keys.length);
    const old = factsKeysOf(['eval_cases.jsonl', 'eval_cases_b.jsonl', 'eval_cases_c.jsonl'].flatMap(read));
    for (const [i, k] of keys.entries()) expect(old.has(k), all[i]!.c.id).toBe(false);
  });

  test('오늘 걸린 항목이 있는데 자세를 지키라는 결론이 없고, 결론은 새 말투다', () => {
    for (const { set, c } of all) {
      const p = pairOf.get(`${set}/${c.id}`)!;
      expect(keepWithHit(asFacts(c), p.today), c.id).toBeNull();
      expect(c.input.결론, c.id).toMatch(/시길 바랍니다$/);
      expect(c.input.결론, c.id).not.toMatch(/십시오/);
    }
  });

  test('결론을 옮긴 틀 답이 지금 검사를 통과한다(세트 자체가 검사와 부딪치지 않음)', () => {
    for (const { c } of all) {
      const f = asFacts(c);
      expect(templateReasons(f), c.id).toEqual([]);
    }
  });

  test('A4·B4·C4는 세트마다 결론 11종이 다 있고 대상이 겹치지 않으며, 중립 권유가 들어 있다', () => {
    // 세트는 실패 결론(2026-12-30)보다 먼저 만들었다
    const v4Kinds = new Set(KINDS.filter((k) => k !== 'failure'));
    for (const k of ['v4a', 'v4b', 'v4c'] as const) {
      expect(new Set(sets[k].map((c) => c.kind)), k).toEqual(v4Kinds);
      expect(new Set(sets[k].map((c) => `${c.exercise}/${c.input.운동}`)).size, k).toBe(20);
      expect(sets[k].some((c) => /같은 방식으로|지금처럼 기록을/.test(c.input.결론)), k).toBe(true);
    }
  });

  test('D는 제안 조건 40개를 순서대로 채우고, 조건 판정이 지금도 참이며, 새 운동이 절반쯤이다', () => {
    // 2026-12-30 피로 결론을 빼며 피로 조건 2개(bodyweight_fatigue·weighted_fatigue)를 D_CONDS에서 뺐다. 세트 파일은 그대로 둔다.
    const kept = sets.v4d.filter((c) => !String(c.cond).endsWith('_fatigue'));
    expect(kept.map((c) => c.cond)).toEqual(D_CONDS.map((d) => d.cond));
    for (const [i, c] of kept.entries()) {
      const p = pairOf.get(`v4d/${c.id}`)!;
      const dc = D_CONDS[i]!;
      expect(c.group, c.id).toBe(dc.group);
      expect(dc.ok(buildCoachFacts(p.today, p.last), p), `${c.id} ${dc.cond}`).toBe(true);
    }
    const newN = sets.v4d.filter((c) => isNewExercise(c.exercise as ExerciseId)).length;
    expect(newN).toBeGreaterThanOrEqual(16);
    expect(newN).toBeLessThanOrEqual(24);
    const groups = Object.fromEntries([...new Set(D_CONDS.map((d) => d.group))].map((g) => [g, sets.v4d.filter((c) => c.group === g).length]));
    expect(groups).toEqual({
      '첫 기록': 6, '판정 못 함': 4, '무게 올림': 6, '무게 내림': 4, '맨몸 반복': 4, '버티기': 5, '한쪽 운동': 3, '무게 운동 보통': 3, 'stillHit 가려내기': 3, '보충': 2,
    });
    // 수정 1회차 Minor 5: 대상마다 상한(사이드 플랭크 2번 이하)
    const byTarget = new Map<string, number>();
    for (const c of sets.v4d) {
      const p = pairOf.get(`v4d/${c.id}`)!;
      const k = `${p.today.exercise}/${p.today.equipment}/${p.today.variant}`;
      byTarget.set(k, (byTarget.get(k) ?? 0) + 1);
      expect(byTarget.get(k)!, k).toBeLessThanOrEqual(maxPerTarget({ exercise: p.today.exercise, equipment: p.today.equipment!, variant: p.today.variant! }));
    }
    expect(sets.v4d.filter((c) => c.exercise === 'sidePlank').length).toBeLessThanOrEqual(2);
    // 지난번이 있으면 오늘보다 앞 날짜다(Minor 7)
    for (const c of sets.v4d) {
      const p = pairOf.get(`v4d/${c.id}`)!;
      if (p.last) expect(p.last.date, c.id).not.toBe(p.today.date);
    }
  });

  test('A4·B4·C4는 세트끼리 (운동, 결론) 짝이 겹치지 않는다', () => {
    const pairs = [...sets.v4a, ...sets.v4b, ...sets.v4c].map((c) => `${c.exercise}/${c.kind}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  test('daysBefore는 달을 넘겨도 늘 앞 날짜다', () => {
    expect(daysBefore('07/18', 3)).toBe('07/15');
    expect(daysBefore('03/02', 3)).toBe('02/27');
    expect(daysBefore('01/01', 3)).toBe('12/26');
  });
});
