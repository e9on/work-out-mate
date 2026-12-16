import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { checkAnswer, cleanAnswer, hasTerm } from '../../src/coach/checkAnswer';
import type { CoachFacts } from '../../src/coach/types';
import { loadEvalCases, SQ_WEIGHT_UP_WORSE } from './evalCases';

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
const base: CoachFacts = SQ_WEIGHT_UP_WORSE;
const factsWith = (o: Partial<CoachFacts>): CoachFacts => ({ ...base, ...o });
const f = base;

// sq_weight_up_worse 사실만 쓴, 검사를 통과해야 하는 답
const okText =
  '지난번보다 무게를 55kg에서 60kg으로 올렸습니다. 그런데 덜 앉은 반복이 1회에서 7회로 늘었습니다. ' +
  '평행보다 깊게 앉을수록 둔근과 내전근이 더 컸습니다. 아직 무게를 올릴 때가 아닙니다. ' +
  '다음 운동은 55kg으로 평행 깊이를 먼저 지키시길 바랍니다.';

// 최종 검토 M4: 핵심어·금지어 낱말 맞춤. 파이썬 tests/test_checks.py와 같은 예문(coach_fabrication_cases.json termCases)을 읽는다
const termCases: { name: string; term: string; text: string; hit: boolean }[] = JSON.parse(
  readFileSync(fileURLToPath(new URL('../fixtures/coach_fabrication_cases.json', import.meta.url)), 'utf-8'),
).termCases;

describe('hasTerm(숫자 앞 경계)', () => {
  test.each(termCases.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    expect(hasTerm(c.text, c.term)).toBe(c.hit);
  });

  test('checkAnswer: 핵심어 20kg은 120kg에 맞지 않고, 금지어 60kg을 유지는 160kg을 유지에 걸리지 않는다', () => {
    const must = factsWith({ mustTerms: ['20kg'], forbidden: [] });
    expect(checkAnswer(must, okText.replace('55kg으로 평행', '120kg으로 평행')).reasons).toContain('missingMust');
    expect(checkAnswer(must, okText.replace('55kg으로 평행', '20kg으로 평행')).reasons).not.toContain('missingMust');
    const ban = factsWith({ mustTerms: [], forbidden: ['60kg을 유지'] });
    expect(checkAnswer(ban, okText + ' 160kg을 유지하지 마시길 바랍니다.').reasons).not.toContain('forbidden');
    expect(checkAnswer(ban, okText + ' 60kg을 유지하시길 바랍니다.').reasons).toContain('forbidden');
  });
});

describe('evalCases helper', () => {
  test('converts 20 eval cases to CoachFacts(kind·must·forbidden을 옮긴다)', () => {
    expect(cases).toHaveLength(20);
    const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../../../../ml/llm_coach/eval_cases.jsonl', import.meta.url)), 'utf-8').split('\n')[0]!);
    const first = cases[0]!.facts;
    expect(first.kind).toBe(raw.kind);
    expect(first.mustTerms).toEqual(raw.must);
    expect(first.forbidden).toEqual(raw.forbidden);
    expect(first.결론).toBe(raw.input.결론);
  });
});

describe('checkAnswer', () => {
  test('ok text passes', () => {
    expect(checkAnswer(f, okText)).toEqual({ ok: true, text: okText, reasons: [] });
  });

  // 2026-12-16: 모든 문장은 '다.'로 끝낸다. 옛 말투 '~십시오'·물음 '~니까'로 끝나면 걸린다(checks.py와 같다)
  test('only "니다" endings pass danakka', () => {
    expect(checkAnswer(f, okText.replace('지키시길 바랍니다.', '지키십시오.')).reasons).toContain('danakka');
    expect(checkAnswer(f, okText.replace('지키시길 바랍니다.', '지키시겠습니까?')).reasons).toContain('danakka');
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
    const FACT = ['madeUpNumber', 'forbidden', 'missingMust', 'reversedDirection', 'reversedJudgement', 'citation'];
    const factRate = (xs: FixtureCase[]) =>
      xs.filter((c) => checkAnswer(c.facts, c.raw).reasons.some((k) => FACT.includes(k))).length;
    const pct = (a: number, b: number) => `${a}/${b} (${((100 * a) / b).toFixed(1)}%)`;
    console.log(`전체 사유: 왜곡 답 거절 ${pct(badRej, bad.length)}, 왜곡 없음 답 오거절 ${pct(goodRej, good.length)}`);
    console.log(
      `사실 사유만: 왜곡 답 거절 ${pct(factRate(bad), bad.length)}, 왜곡 없음 답 오거절 ${pct(factRate(good), good.length)}`,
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

describe('judgement words (reversedJudgement)', () => {
  const judged = (good: string[], bad: string[], answer: string) =>
    checkAnswer(factsWith({ '좋아진 점': good, '나빠진 점': bad }), `${okText} ${answer}`).reasons.includes(
      'reversedJudgement',
    );
  const BAD = ['덜 앉은 반복이 1회에서 7회로 늘었습니다'];
  const GOOD = ['평균 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다'];

  test('word lists are fixed', async () => {
    const m = await import('../../src/coach/checkAnswer');
    expect(m.POSITIVE_WORDS).toEqual(['긍정', '개선', '향상', '좋아졌', '좋은 신호', '잘하고', '발전']);
    expect(m.NEGATIVE_WORDS).toEqual(['악화', '나빠졌', '부정적', '문제가 있', '떨어졌']);
  });

  test.each([
    ['덜 앉은 반복이 1회에서 7회로 늘었습니다', '앉은 반복'],
    ['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다', '내려가는 시간'],
    ['뒤꿈치가 들린 반복이 1회에서 9회로 늘었습니다', '뒤꿈치'],
    ['무게는 같은데 마지막 세트 후반에 깊이가 더 많이 무너졌습니다(3°에서 11°)', '깊이'],
    ['반복이 45회에서 30회로 줄었습니다', null],
    ['가장 낮은 자세에서 무릎을 28°에서 52°로 더 굽혔습니다', null],
  ])('itemNoun(%s) = %s', async (item, noun) => {
    const m = await import('../../src/coach/checkAnswer');
    expect(m.itemNoun(item)).toBe(noun);
  });

  test.each([
    // (a) 나빠진 점 + 긍정 평가어
    ['덜 앉은 반복이 1회에서 7회로 늘어난 것은 긍정적인 변화입니다.', true],
    ['덜 앉은 반복이 늘어난 것은 좋은 신호입니다.', true],
    ['1회에서 7회로 늘었지만 잘하고 있습니다.', true],
    ['덜 앉은 반복이 늘어 자세가 향상되었습니다.', true],
    ['덜 앉은 반복이 1회에서 7회로 늘어 개선되지 않았습니다.', false], // 부정형은 반대
    ['덜 앉은 반복이 1회에서 7회로 늘어 자세가 나빠졌습니다.', false],
    // (b) 좋아진 점 + 부정 평가어
    ['내려가는 시간이 1.7초에서 2.2초로 느려져 자세가 악화되었습니다.', true],
    ['내려가는 시간이 느려진 것은 부정적입니다.', true],
    ['내려가는 시간에 문제가 있습니다.', true],
    ['내려가는 시간은 문제가 있지 않습니다.', false],
    ['내려가는 시간이 1.7초에서 2.2초로 느려져 개선되었습니다.', false],
    // 두 칸이 한 문장에 있으면 마디별로 본다
    ['내려가는 시간은 1.7초에서 2.2초로 느려져 개선되었지만, 덜 앉은 반복은 1회에서 7회로 늘었습니다.', false],
    ['내려가는 시간은 개선되었지만, 덜 앉은 반복이 늘어난 것은 긍정적입니다.', true],
    // 항목과 상관없는 문장
    ['평행보다 깊게 앉으면 근력 향상에 도움이 됩니다.', false],
    // (c) 반대 칸
    ['좋아진 점은 덜 앉은 반복이 1회에서 7회로 늘었다는 것입니다.', true],
    ['좋아진 점: 덜 앉은 반복이 1회에서 7회로 늘었습니다.', true],
    ['나빠진 점: 평균 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다.', true],
    ['좋아진 점은 없습니다. 덜 앉은 반복이 1회에서 7회로 늘었습니다.', false],
    ['좋아진 점은 내려가는 시간이 1.7초에서 2.2초로 느려진 것입니다.', false],
  ])('%s → reversedJudgement=%s', (answer, expected) => {
    expect(judged(GOOD, BAD, answer)).toBe(expected);
  });

  test('colon label continues on the next line', () => {
    const r = checkAnswer(factsWith({ '좋아진 점': GOOD, '나빠진 점': BAD }), `${okText}\n좋아진 점:\n덜 앉은 반복이 1회에서 7회로 늘었습니다.`);
    expect(r.reasons).toContain('reversedJudgement');
  });
});

describe('review fixes (수정 2회차)', () => {
  const BAD = ['덜 앉은 반복이 1회에서 7회로 늘었습니다'];
  const GOOD = ['평균 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다'];
  const reasons = (answer: string) =>
    checkAnswer(factsWith({ '좋아진 점': GOOD, '나빠진 점': BAD }), `${okText} ${answer}`).reasons;

  test.each([
    ['덜 앉은 반복이 7회에서 1회로 줄었습니다.', true], // 숫자 맞바꿈
    ['덜 앉은 반복이 7회에서 1회로 바뀌었습니다.', true], // 동사 없어도 맞바꿈은 뒤집힘
    ['덜 앉은 반복이 1 회에서 7 회로 줄었습니다.', true], // 숫자·단위 사이 공백
    ['덜 앉은 반복이 1회 → 7회로 줄었습니다.', true], // 화살표
    ['덜 앉은 반복이 1회 -> 7회로 줄었습니다.', true],
    ['덜 앉은 반복(1회 → 7회)이 줄었습니다.', true],
    ['덜 앉은 반복이 1 회에서 7 회로 늘었습니다.', false],
    ['덜 앉은 반복이 1회 → 7회로 늘었습니다.', false],
    ['덜 앉은 반복이 7회로 줄었습니다.', false], // 숫자 하나만: 알려진 한계
  ])('%s → reversedDirection=%s', (answer, expected) => {
    expect(reasons(answer).includes('reversedDirection')).toBe(expected);
  });

  test('swapped pair is rejected even without other facts', () => {
    expect(
      checkAnswer(factsWith({ '나빠진 점': BAD }), okText.replace('1회에서 7회로 늘었습니다', '7회에서 1회로 줄었습니다'))
        .reasons,
    ).toContain('reversedDirection');
  });

  test.each([
    ['덜 앉은 반복을 줄이면 자세가 개선됩니다.', false],
    ['덜 앉은 반복은 개선이 필요합니다.', false],
    ['덜 앉은 반복을 줄이려면 깊이를 개선하려면 천천히 앉으십시오.', false],
    ['덜 앉은 반복을 줄여 자세를 향상시키십시오.', false],
    ['덜 앉은 반복이 늘어 근력 향상에 도움이 될 수 있습니다.', true], // 수정 3회차: 나빠진 사실을 좋게 말함
    // 이미 잡던 왜곡은 계속 잡힘
    ['덜 앉은 반복이 1회에서 7회로 늘어난 것은 긍정적인 변화입니다.', true],
    ['덜 앉은 반복이 늘어 자세가 향상되었습니다.', true],
    ['덜 앉은 반복이 늘어 자세가 개선됐습니다.', true],
    ['덜 앉은 반복이 늘어난 것은 좋은 신호입니다.', true],
    ['덜 앉은 반복이 늘어난 것은 개선된 결과입니다.', true],
    ['지난번 대비 개선점: 덜 앉은 반복이 1회에서 7회로 늘었습니다.', true],
  ])('%s → reversedJudgement=%s', (answer, expected) => {
    expect(reasons(answer).includes('reversedJudgement')).toBe(expected);
  });

  test('label pair "좋아진 점과 나빠진 점" is not a slot', () => {
    expect(reasons('좋아진 점과 나빠진 점을 보면 덜 앉은 반복이 1회에서 7회로 늘었습니다.')).not.toContain(
      'reversedJudgement',
    );
    expect(reasons('나빠진 점과 좋아진 점을 보면 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다.')).not.toContain(
      'reversedJudgement',
    );
    expect(reasons('좋아진 점은 덜 앉은 반복이 1회에서 7회로 늘었다는 것입니다.')).toContain('reversedJudgement');
  });
});

describe('review fixes (수정 3회차)', () => {
  const BAD = ['덜 앉은 반복이 1회에서 7회로 늘었습니다'];
  const GOOD = ['평균 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다'];
  const reasons = (answer: string) =>
    checkAnswer(factsWith({ '좋아진 점': GOOD, '나빠진 점': BAD }), `${okText} ${answer}`).reasons;

  test.each([
    ['덜 앉은 반복이 늘어 자세가 개선되어 좋습니다.', true],
    ['덜 앉은 반복이 늘어 개선을 보였습니다.', true],
    ['덜 앉은 반복이 늘어 자세가 개선되고 있습니다.', true],
    ['기록을 보면 덜 앉은 반복이 늘어 자세가 개선되었습니다.', true], // "보면"은 조건절이 아님
    ['덜 앉은 반복을 줄이면 자세가 개선됩니다.', false],
    ['덜 앉은 반복은 개선이 필요합니다.', false],
    ['덜 앉은 반복을 개선하십시오.', false],
    ['덜 앉은 반복을 개선하기 위해 천천히 앉으십시오.', false],
    // 2026-12-16 새 말투: 권유 "~하시길 바랍니다"는 평가가 아니라 조언이다
    ['덜 앉은 반복을 개선하시길 바랍니다.', false],
    ['천천히 앉아 덜 앉은 반복을 개선해 보시길 바랍니다.', false],
    ['덜 앉은 반복을 개선하는 데 집중하시길 바랍니다.', false],
    // "하는 데"만으로는 조언이 아니다(결론 꼴 "하는 데 집중"만 조언으로 본다)
    ['덜 앉은 반복을 개선하는 데 성공했습니다.', true],
  ])('%s → reversedJudgement=%s', (answer, expected) => {
    expect(reasons(answer).includes('reversedJudgement')).toBe(expected);
  });

  test.each([
    '좋아진 점과 나빠진 점을 보면 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다.',
    '나빠진 점과 좋아진 점을 보면 덜 앉은 반복이 1회에서 7회로 늘었습니다.',
    '좋아진 점과 나빠진 점을 보면 덜 앉은 반복이 1회에서 7회로 늘었습니다.',
    '나빠진 점과 좋아진 점을 보면 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다.',
  ])('listed labels are not slots: %s', (answer) => {
    expect(reasons(answer)).not.toContain('reversedJudgement');
  });
});

describe('review fixes (수정 4회차)', () => {
  const BAD = ['덜 앉은 반복이 1회에서 7회로 늘었습니다'];
  const GOOD = ['평균 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다'];
  const reasons = (answer: string) =>
    checkAnswer(factsWith({ '좋아진 점': GOOD, '나빠진 점': BAD }), `${okText} ${answer}`).reasons;

  test.each([
    // 과거·완료 조건, "그러면", "이라면"은 조언이 아님
    ['덜 앉은 반복이 늘어났다면 자세가 개선된 것입니다.', true],
    ['덜 앉은 반복이 늘었으면 개선입니다.', true],
    ['덜 앉은 반복이 늘었고 그러면 자세가 개선되었습니다.', true],
    ['덜 앉은 반복이 늘었다면 이는 자세가 향상되었다는 뜻입니다.', true],
    ['덜 앉은 반복이 늘어난 것이라면 개선입니다.', true],
    // 조건과 평가어 사이가 쉼표로 끊기거나 20자를 넘으면 조언으로 보지 않음
    ['덜 앉은 반복을 줄이면, 덜 앉은 반복이 1회에서 7회로 늘어 자세가 개선되었습니다.', true],
    ['천천히 앉으면 덜 앉은 반복이 1회에서 7회로 늘어나서 결국 자세가 개선되었습니다.', true],
    // 나빠진 사실과 같은 방향의 조건("늘어나면")은 사실을 조건으로 든 것
    ['덜 앉은 반복이 늘어나면 자세가 개선됩니다.', true],
    // 정상 조언은 통과
    ['덜 앉은 반복을 줄이면 자세가 개선됩니다.', false],
    ['덜 앉은 반복은 개선이 필요합니다.', false],
    ['천천히 내려가면 근육이 더 커집니다.', false],
    ['덜 앉은 반복을 줄여 나가면 평행 깊이도 함께 향상됩니다.', false],
  ])('%s → reversedJudgement=%s', (answer, expected) => {
    expect(reasons(answer).includes('reversedJudgement')).toBe(expected);
  });

  test.each([
    ['나빠진 점과 좋아진 점은 덜 앉은 반복이 1회에서 7회로 늘었다는 것입니다.', true],
    ['좋아진 점과 나빠진 점은 덜 앉은 반복이 1회에서 7회로 늘었다는 것입니다.', true],
    ['좋아진 점과 나빠진 점을 정리하면 덜 앉은 반복이 1회에서 7회로 늘었습니다.', false],
    ['나빠진 점과 좋아진 점을 말씀드리면 덜 앉은 반복이 1회에서 7회로 늘었습니다.', false],
  ])('listed labels: %s → reversedJudgement=%s', (answer, expected) => {
    expect(reasons(answer).includes('reversedJudgement')).toBe(expected);
  });
});

describe('버티기 운동 세트 단위 문장', () => {
  const holdFacts: CoachFacts = {
    운동: '플랭크',
    오늘: { 날짜: '12/10', 세트: '버틴 시간 35초', '엉덩이 처짐': '2세트 중 0세트' },
    지난번: { 날짜: '12/03', 세트: '버틴 시간 35초', '엉덩이 처짐': '2세트 중 1세트' },
    '좋아진 점': ['엉덩이 처짐이 나온 세트가 1세트에서 0세트로 줄었습니다'],
    '나빠진 점': [],
    결론: '나빠진 항목 없이 좋아졌습니다. 다음 운동은 같은 자세로 조금 더 오래 버텨 보시길 바랍니다',
    근거: [],
    kind: 'allBetter',
    mustTerms: ['좋아'],
    forbidden: [],
  };
  const answer = (dir: string) =>
    '오늘 플랭크는 35초를 버텼고 지난번과 같았습니다. 엉덩이 처짐이 나온 세트가 ' + dir + ' ' +
    '자세 기준이 좋아졌습니다. 나빠진 항목은 없었습니다. 다음 운동은 같은 자세로 조금 더 오래 버텨 보시길 바랍니다.';

  test('hold_sets_correct_passes', () => {
    const r = checkAnswer(holdFacts, answer('1세트에서 0세트로 줄었습니다.'));
    expect(r.reasons).toEqual([]);
    expect(r.ok).toBe(true);
  });

  test('hold_sets_reversed_fails', () => {
    const r = checkAnswer(holdFacts, answer('0세트에서 1세트로 늘었습니다.'));
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('reversedDirection');
  });
});

describe('지난번 기록이 없는데 지난번을 말함 (impliedPrevious)', () => {
  // 보강 4(lora_v3e) 세트 C calfRaise_camera_0008: 다섯 형식 모두 첫 기록에 "지난번과 견주어"라고 했다.
  const firstFacts: CoachFacts = {
    운동: '덤벨 카프 레이즈',
    오늘: { 날짜: '08/11', 무게: '32kg', 세트: '3세트 15·13·13회', '판정 못 한 반복': '41회 중 34회' },
    지난번: null,
    '좋아진 점': [],
    '나빠진 점': [],
    결론: '이번에는 34회를 판정하지 못했습니다. 다음 운동은 몸 전체가 화면에 들어오도록 폰을 몸 바로 옆 허리 높이에 두시길 바랍니다',
    근거: ['무릎을 편 채 서서 한 쪽이 무릎을 굽힌 자세보다 종아리 바깥 근육을 훨씬 더 키웠으므로, 무릎을 편 채 뒤꿈치를 끝까지 내렸다가 끝까지 드는 것이 기준입니다'],
    mustTerms: ['화면'],
    forbidden: ['좋아졌', '나빠졌'],
    kind: 'camera',
  };
  const head = '덤벨 카프 레이즈를 32kg으로 3세트 15·13·13회 하셨지만, 이번에는 41회 중 34회를 판정하지 못했습니다. ';
  const tail =
    ' 무릎을 편 채 뒤꿈치를 끝까지 내렸다가 끝까지 드는 것이 기준입니다. 다음 운동은 몸 전체가 화면에 들어오도록 폰을 몸 바로 옆 허리 높이에 두시길 바랍니다.';
  const answer = (mid: string) => head + mid + tail;

  test.each([
    '그래서 오늘은 자세를 지난번과 견주어 말씀드리지 않겠습니다.',
    '그래서 오늘은 지난번과 비교하지 않고 판정하지 못한 사실만 말씀드립니다.',
  ])('첫 기록에 지난번을 있는 듯 말하면 거른다: %s', (mid) => {
    const r = checkAnswer(firstFacts, answer(mid));
    expect(r.ok).toBe(false);
    // T3: 판정 못 함 결론에 붙인 "비교하지 않고/견주어 말씀드리지 않겠습니다"는 입력에 없는 까닭이라 unjudgedExcuse도 걸린다
    expect(r.reasons).toEqual(['impliedPrevious', 'unjudgedExcuse']);
  });

  test.each([
    '지난번 기록이 없어 비교는 하지 않고 오늘 기록만 말씀드립니다.',
    '첫 기록이라 지난번과 비교하지 않고 오늘 기록만 말씀드립니다.',
    '비교할 지난번이 없어 오늘 기록만 말씀드립니다.',
    '다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다.',
  ])('없다·첫 기록이라고 하거나 앞일을 말하면 통과: %s', (mid) => {
    expect(checkAnswer(firstFacts, answer(mid)).reasons).toEqual([]);
  });

  test('앞일 문장은 impliedPrevious가 아니지만, "기준이 됩니다"는 입력에 없는 평가라 T3 madeUpEval에 걸린다', () => {
    expect(checkAnswer(firstFacts, answer('앞으로 이 기록이 다음 운동과 비교하는 기준이 됩니다.')).reasons).toEqual(['madeUpEval']);
  });

  test('지난번 기록이 있으면 이 검사는 하지 않는다', () => {
    const withPrev = { ...firstFacts, 지난번: { 날짜: '08/04', 무게: '32kg', 세트: '3세트 15·15·15회' } };
    const r = checkAnswer(withPrev, answer('그래서 오늘은 자세를 지난번과 견주어 말씀드리지 않겠습니다.'));
    expect(r.reasons).not.toContain('impliedPrevious');
  });
});
