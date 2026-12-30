import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { FABRICATION_REASONS, fabricationReasons, isCameraConclusion, isFatigueConclusion, type FactsInput } from '../../src/coach/fabrication';
import { SYNTH_KINDS, coachTargets, makeInputRows, targetKey } from '../../src/coach/train/synth';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts, ConclusionKind } from '../../src/coach/types';
import { forCheck } from './templateCheck';

// T3(2026-12-16): 지어낸 말을 거르는 검사. 예문은 파이썬 ml/llm_coach/tests/test_fabrication.py와 같은 파일을 읽는다.
type Fixture = {
  bases: Record<string, FactsInput>;
  cases: { name: string; base: string; text: string; expect: string[]; check?: string; want?: boolean }[];
};
const fx: Fixture = JSON.parse(
  readFileSync(fileURLToPath(new URL('../fixtures/coach_fabrication_cases.json', import.meta.url)), 'utf-8'),
);
// kind 기본값을 넣지 않는다: kind 없는 예문(ropeCameraNoKind)은 파이썬과 같이 결론 문구로 판단한다
const facts = (b: FactsInput): CoachFacts => ({ ...b, mustTerms: [], forbidden: [] }) as CoachFacts;

describe('fabricationReasons: 예문(파이썬과 같은 판정)', () => {
  test.each(fx.cases.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    expect(fabricationReasons(fx.bases[c.base]!, c.text)).toEqual(c.expect);
  });

  // 수정 3회차: 세 검사의 대조 예문 묶음. check 사유가 want대로 나와야 한다(expect는 같은 판정의 전체 사유 목록).
  test('대조 묶음: connective·madeUpCause·reversedNoPair마다 잡음 25개·통과 25개 이상, 모두 맞힌다', () => {
    for (const r of ['connective', 'madeUpCause', 'reversedNoPair'] as const) {
      const cs = fx.cases.filter((c) => c.check === r);
      expect(cs.filter((c) => c.want).length, `${r} 잡음`).toBeGreaterThanOrEqual(25);
      expect(cs.filter((c) => !c.want).length, `${r} 통과`).toBeGreaterThanOrEqual(25);
      for (const c of cs) expect(fabricationReasons(fx.bases[c.base]!, c.text).includes(r), c.name).toBe(c.want);
    }
  });

  test('검사마다 잡아야 하는 예문과 잡으면 안 되는 예문이 있다', () => {
    for (const r of FABRICATION_REASONS) {
      expect(fx.cases.some((c) => c.expect.includes(r)), `${r} 잡는 예문`).toBe(true);
      expect(fx.cases.some((c) => c.name.startsWith(`${r}_`) && !c.expect.includes(r)), `${r} 통과 예문`).toBe(true);
    }
  });
});

describe('checkAnswer에 들어간다', () => {
  test('madeUpRatio: 입력에 "39회 중 16회"만 있는데 답이 "39회 중 39회"이면 숫자는 모두 입력에 있어도 걸린다', () => {
    const f = facts(fx.bases.pushupRatio39!);
    const bad = fx.cases.find((c) => c.name === 'madeUpRatio')!.text;
    const good = fx.cases.find((c) => c.name === 'madeUpRatio_ok_same')!.text;
    const r = checkAnswer(f, bad);
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('madeUpRatio');
    expect(r.reasons).not.toContain('madeUpNumber');
    expect(checkAnswer(f, good).reasons).not.toContain('madeUpRatio');
  });

  test('예문 사유가 checkAnswer 사유에 그대로 있다', () => {
    for (const c of fx.cases) {
      const r = checkAnswer(facts(fx.bases[c.base]!), c.text);
      const got = r.reasons.filter((x) => (FABRICATION_REASONS as readonly string[]).includes(x));
      expect(got, c.name).toEqual(c.expect);
    }
  });
});

describe('템플릿은 지어냄 검사를 모두 통과한다(모든 대상 × 결론 갈래)', () => {
  test('47개 대상 × 대상마다 120줄(두 시드)의 renderTemplate 답이 0줄 걸리고, 결론 문구가 kind와 맞는다', () => {
    const bad: string[] = [];
    const kinds = new Set<ConclusionKind>();
    let n = 0;
    for (const seed of [21, 33]) {
      for (const target of coachTargets('all')) {
        for (const r of makeInputRows({ dists: {}, seed, split: 'train', targets: [{ target, n: 60 }] })) {
          n++;
          kinds.add(r.kind);
          const got = fabricationReasons(r.facts, forCheck(r.facts, renderTemplate(r.facts)));
          if (got.length > 0) bad.push(`${targetKey(target)} ${r.kind}: ${got.join(',')}`);
          // kind가 없는 학습 데이터는 결론 문구로 촬영·피로 결론을 가른다. 문구가 바뀌면 여기서 깨진다.
          const noKind = { ...r.facts, kind: undefined };
          if (isCameraConclusion(noKind) !== (r.kind === 'camera')) bad.push(`${r.id} 촬영 문구: ${r.facts.결론}`);
          if (isFatigueConclusion(noKind) !== (r.kind === 'fatigue')) bad.push(`${r.id} 피로 문구: ${r.facts.결론}`);
          if (!/(시길 바랍니다|십시오)$/u.test(r.facts.결론)) bad.push(`${r.id} 권유 끝말: ${r.facts.결론}`);
        }
      }
    }
    expect(n).toBe(47 * 120);
    // 학습 입력은 피로(2026-12-30에 뺌)·실패(사용자가 고른 실패 지점에서만 나옴) 결론을 만들지 않는다
    expect([...kinds].sort()).toEqual([...SYNTH_KINDS].sort());
    expect(bad).toEqual([]);
  });
});
