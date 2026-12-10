import { describe, expect, test } from 'vitest';
import { checkBatch, expandAnswerArgs } from '../../src/coach/checkBatch';
import { coachUserMessage } from '../../src/coach/prompt';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts } from '../../src/coach/types';

const facts: CoachFacts = {
  운동: '푸시업',
  오늘: { 날짜: '12/03', 세트: '3세트 15·12·10회', '덜 내려간 반복': '37회 중 11회' },
  지난번: { 날짜: '11/27', 세트: '3세트 12·12·10회', '덜 내려간 반복': '34회 중 2회' },
  '좋아진 점': ['반복이 34회에서 37회로 늘었습니다'],
  '나빠진 점': ['덜 내려간 반복이 2회에서 11회로 늘었습니다'],
  결론: '횟수보다 깊이가 먼저입니다. 다음 운동은 가슴이 바닥 가까이 갈 때까지 내려가십시오. 어려우면 무릎을 대고 하십시오',
  근거: ['가슴을 바닥 가까이까지 내린 푸시업은 실패 가까이 하면 대흉근을 키웠습니다'],
  kind: 'judgeWorse', mustTerms: ['깊이'], forbidden: [],
};
const inputLine = (id: string) => JSON.stringify({ id, exercise: 'pushup', kind: 'x', user: coachUserMessage(facts), facts, mustTerms: [], forbidden: [], source: 'synthetic' });

describe('checkBatch', () => {
  test('통과·실패 답에 결과를 붙이고, 깨진 줄·모르는 id·빈 줄은 사유별로 센다', () => {
    const good = renderTemplate(facts);
    const answers = [
      JSON.stringify({ id: 'a', answer: good }),
      JSON.stringify({ id: 'a', answer: '짧습니다.' }),
      '',
      '{"id": "a", "answer": "잘린',
      JSON.stringify({ id: 'zzz', answer: good }),
      JSON.stringify({ id: 'a' }),
    ];
    const r = checkBatch([inputLine('a'), '', 'not json'], answers);
    expect(r.rows.map((x) => [x.id, x.ok])).toEqual([['a', true], ['a', false]]);
    expect(r.rows[1]!.reasons).toContain('length');
    expect(r.skipped).toEqual({ blank: 1, badJson: 1, unknownId: 1, badShape: 1 });
    expect(r.inputSkipped).toEqual({ blank: 1, badJson: 1, badShape: 0 });
  });

  test('answer 앞뒤의 <think>와 끝 토큰은 text에서 지워진다', () => {
    const r = checkBatch([inputLine('a')], [JSON.stringify({ id: 'a', answer: `<think>x</think>${renderTemplate(facts)}<|im_end|>` })]);
    expect(r.rows[0]!.ok).toBe(true);
    expect(r.rows[0]!.text).not.toContain('think');
  });
});

describe('expandAnswerArgs', () => {
  test('와일드카드가 없으면 그대로, 있으면 폴더에서 이름으로 찾는다', () => {
    const files = ['a/x1.jsonl', 'a/x2.jsonl', 'a/y.txt'];
    expect(expandAnswerArgs(['a/x*.jsonl', 'b/c.jsonl'], (d) => (d === 'a' ? files.map((f) => f.slice(2)) : []))).toEqual(['a/x1.jsonl', 'a/x2.jsonl', 'b/c.jsonl']);
  });
});
