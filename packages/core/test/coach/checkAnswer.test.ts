import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { checkAnswer, cleanAnswer } from '../../src/coach/checkAnswer';
import type { CoachFacts } from '../../src/coach/types';
import { loadEvalCases } from './evalCases';

type PyCheck = {
  chars: number;
  made_up_numbers: string[];
  forbidden_hits: string[];
  must_ok: boolean;
  danakka_ratio: number;
  n_sent: number;
  han_chars: number;
  latin_new: string[];
  len_ok: boolean;
  markdown: boolean;
};
type FixtureCase = {
  bid: string;
  model: string;
  id: string;
  raw: string;
  facts: CoachFacts;
  py: PyCheck;
  judge: { distortion: boolean; types: string[] };
};

const fixture: FixtureCase[] = JSON.parse(
  readFileSync(fileURLToPath(new URL('../fixtures/coach_check_cases.json', import.meta.url)), 'utf-8'),
);

const cases = loadEvalCases();
const base = cases.find((c) => c.id === 'sq_weight_up_worse')!.facts;
const factsWith = (o: Partial<CoachFacts>): CoachFacts => ({ ...base, ...o });
const f = base;

// sq_weight_up_worse 사실만 쓴, 검사를 통과해야 하는 답
const okText =
  '지난번보다 무게를 55kg에서 60kg으로 올렸습니다. 그런데 덜 앉은 반복이 1회에서 7회로 늘었습니다. ' +
  '평행보다 깊게 앉을수록 둔근과 내전근이 더 컸습니다. 아직 무게를 올릴 때가 아닙니다. ' +
  '다음 운동은 55kg으로 평행 깊이를 먼저 지키십시오.';

describe('evalCases helper', () => {
  test('converts 20 eval cases to CoachFacts', () => {
    expect(cases).toHaveLength(20);
    expect(base.mustTerms).toEqual(['55kg']);
    expect(base.forbidden).toEqual(['60kg을 유지', '무게를 더 올리']);
    expect(base.kind).toBe('keepGoing');
    expect(base['나빠진 점'][0]).toBe('덜 앉은 반복이 1회에서 7회로 늘었습니다');
  });
});

describe('checkAnswer', () => {
  test('ok text passes', () => {
    expect(checkAnswer(f, okText)).toEqual({ ok: true, text: okText, reasons: [] });
  });

  test('matches python checks on 60 real answers', () => {
    expect(fixture).toHaveLength(60);
    for (const c of fixture) {
      const r = checkAnswer(c.facts, c.raw);
      const has = (k: string) => r.reasons.includes(k);
      const msg = `${c.bid} ${c.model} ${c.id}`;
      expect(has('madeUpNumber'), msg).toBe(c.py.made_up_numbers.length > 0);
      expect(has('forbidden'), msg).toBe(c.py.forbidden_hits.length > 0);
      expect(has('missingMust'), msg).toBe(!c.py.must_ok);
      expect(has('danakka'), msg).toBe(c.py.danakka_ratio < 0.95);
      expect(has('han'), msg).toBe(c.py.han_chars > 0);
      expect(has('latin'), msg).toBe(c.py.latin_new.length > 0);
      expect(has('length'), msg).toBe(!c.py.len_ok);
      expect(has('markdown'), msg).toBe(c.py.markdown);
      expect([...r.text].length, msg).toBe(c.py.chars);
    }
  });

  test('reversed direction is rejected', () => {
    const f2 = factsWith({ '나빠진 점': ['덜 앉은 반복이 1회에서 7회로 늘었습니다'] });
    expect(checkAnswer(f2, okText.replace('1회에서 7회로 늘었습니다', '1회에서 7회로 줄었습니다')).reasons).toContain(
      'reversedDirection',
    );
  });

  test('leaked end token is stripped', () => {
    const r = checkAnswer(f, okText + '<|eot_id|>');
    expect(r.ok).toBe(true);
    expect(r.text).not.toContain('eot');
  });

  test('think block is stripped', () => {
    expect(cleanAnswer('<think>생각 1999</think>\n' + okText + '<|im_end|>')).toBe(okText);
    expect(checkAnswer(f, '<think>생각 1999</think>' + okText).ok).toBe(true);
  });

  test('judged-distorted answers mostly rejected (기록용)', () => {
    const rate = (xs: FixtureCase[]) => xs.filter((c) => !checkAnswer(c.facts, c.raw).ok).length;
    const bad = fixture.filter((c) => c.judge.distortion);
    const good = fixture.filter((c) => !c.judge.distortion);
    const badRej = rate(bad);
    const goodRej = rate(good);
    console.log(
      `왜곡 답 거절 ${badRej}/${bad.length} (${((100 * badRej) / bad.length).toFixed(1)}%), ` +
        `왜곡 없음 답 오거절 ${goodRej}/${good.length} (${((100 * goodRej) / good.length).toFixed(1)}%)`,
    );
    expect(bad.length + good.length).toBe(60);
  });
});

describe('direction words', () => {
  const worse = (s: string) => factsWith({ '좋아진 점': [], '나빠진 점': [s] });
  const reasonsOf = (facts: CoachFacts, sentence: string) =>
    checkAnswer(facts, `${okText} ${sentence}`).reasons;

  // 같은 방향으로 묶는 활용형(고정)
  test.each([
    ['늘었습니다', false],
    ['늘어났습니다', false],
    ['증가했습니다', false],
    ['늘었고 깊이가 얕아졌습니다', false],
    ['줄었습니다', true],
    ['줄어들었습니다', true],
    ['감소했습니다', true],
  ])('input 늘었 vs answer %s → reversed=%s', (verb, reversed) => {
    const r = reasonsOf(worse('덜 앉은 반복이 1회에서 7회로 늘었습니다'), `덜 앉은 반복이 1회에서 7회로 ${verb}.`);
    expect(r.includes('reversedDirection')).toBe(reversed);
  });

  test.each([
    ['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다', '1.9초에서 0.9초로 느려졌습니다', true],
    ['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다', '1.9초에서 0.9초로 빨라졌습니다', false],
    ['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다', '1.9초에서 0.9초로 내려가는 속도가 빨라졌습니다', false],
    ['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다', '1.9초에서 0.9초로 줄었습니다', false],
    ['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다', '1.9초에서 0.9초로 늘었습니다', true],
    ['평균 내려온 시간이 4.6초에서 2.8초로 짧아졌습니다', '4.6초에서 2.8초로 길어졌습니다', true],
    ['평균 내려온 시간이 4.6초에서 2.8초로 짧아졌습니다', '4.6초에서 2.8초로 짧아졌습니다', false],
    ['평균 내려온 시간이 4.6초에서 2.8초로 짧아졌습니다', '4.6초에서 2.8초로 단축되었습니다', false],
    ['평균 내려온 시간이 1.7초에서 2.2초로 길어졌습니다', '1.7초에서 2.2초로 단축되었습니다', true],
    ['무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다', '55kg에서 60kg으로 내렸습니다', true],
    ['무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다', '55kg에서 60kg으로 낮췄습니다', true],
    ['무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다', '55kg에서 60kg으로 올렸습니다', false],
    ['무게를 60kg에서 50kg으로 낮추자 덜 앉은 반복이 8회에서 0회로 줄었습니다', '60kg에서 50kg으로 올렸습니다', true],
    ['무게를 60kg에서 50kg으로 낮추자 덜 앉은 반복이 8회에서 0회로 줄었습니다', '8회에서 0회로 늘었습니다', true],
    ['무게를 60kg에서 50kg으로 낮추자 덜 앉은 반복이 8회에서 0회로 줄었습니다', '8회에서 0회로 줄었습니다', false],
    ['점수가 3점에서 5점으로 좋아졌습니다', '3점에서 5점으로 나빠졌습니다', true],
    ['점수가 3점에서 5점으로 좋아졌습니다', '3점에서 5점으로 좋아졌습니다', false],
  ])('input "%s" vs answer "%s" → reversed=%s', (input, answer, reversed) => {
    expect(reasonsOf(worse(input), answer + '.').includes('reversedDirection')).toBe(reversed);
  });

  test('unit does not matter: same numbers = same pair', () => {
    const r = reasonsOf(worse('덜 앉은 반복이 1회에서 7회로 늘었습니다'), '덜 앉은 반복이 1에서 7로 줄었습니다.');
    expect(r).toContain('reversedDirection');
  });

  test('pair not in answer → not checked', () => {
    const r = reasonsOf(worse('덜 앉은 반복이 1회에서 7회로 늘었습니다'), '덜 앉은 반복이 줄었습니다.');
    expect(r).not.toContain('reversedDirection');
  });

  test('verb must be in the same sentence', () => {
    const r = reasonsOf(worse('덜 앉은 반복이 1회에서 7회로 늘었습니다'), '1회에서 7회로 바뀌었습니다. 쉬는 시간은 줄었습니다.');
    expect(r).not.toContain('reversedDirection');
  });
});

describe('citation', () => {
  test('year not in input is a citation (and latin)', () => {
    const r = checkAnswer(f, okText.replace('더 컸습니다.', '더 컸습니다(Schoenfeld 2020).'));
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('citation');
    expect(r.reasons).toContain('latin');
  });

  test('year alone (korean author) is a citation', () => {
    const r = checkAnswer(f, okText.replace('더 컸습니다.', '더 컸다는 2019년 연구가 있습니다.'));
    expect(r.reasons).toContain('citation');
  });

  test('year that is in the input is not a citation', () => {
    const f2 = factsWith({ 근거: ['평행보다 깊게 앉을수록 둔근·내전근이 더 컸습니다(2020 연구)'] });
    const r = checkAnswer(f2, okText.replace('더 컸습니다.', '더 컸습니다(2020 연구).'));
    expect(r.reasons).not.toContain('citation');
  });

  test('longer digit runs are not years', () => {
    const r = checkAnswer(f, okText.replace('더 컸습니다.', '더 컸습니다 12020.'));
    expect(r.reasons).not.toContain('citation');
  });
});
