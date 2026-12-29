import { describe, expect, test } from 'vitest';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts } from '../../src/coach/types';

/** 같은 방향 문장 묶기(template.ts groupChanges·chunkSizes). 근거 없는 keepGoing 사실로 좋아진·나빠진 점만 본다. */
const ADVICE = '다음 운동도 기록을 이어 가시길 바랍니다.';
const render = (good: string[], bad: string[] = []) => {
  const f: CoachFacts = {
    운동: '바벨 스쿼트', 오늘: {}, 지난번: {}, '좋아진 점': good, '나빠진 점': bad,
    결론: ADVICE, 근거: [], kind: 'keepGoing', mustTerms: [], forbidden: [],
  };
  const text = renderTemplate(f);
  expect(text.endsWith(ADVICE)).toBe(true);
  return text.slice(0, -ADVICE.length).trim();
};
const down = (sub: string) => `${sub} 8회에서 1회로 줄었습니다`;
const up = (sub: string) => `${sub} 1회에서 8회로 늘었습니다`;
const R = '8회에서 1회로';
const U = '1회에서 8회로';

describe('같은 방향 문장 묶기', () => {
  test('하나는 그대로 둔다', () => {
    expect(render([down('가가')])).toBe(`${down('가가')}.`);
  });
  test('셋까지는 한 문장이다', () => {
    expect(render([down('가가'), down('나가'), down('다가')])).toBe(`가는 ${R}, 나는 ${R}, 다는 ${R} 줄었습니다.`);
  });
  test('넷은 둘씩 묶는다', () => {
    expect(render(['가', '나', '다', '라'].map((x) => down(`${x}가`)))).toBe(
      `가는 ${R}, 나는 ${R} 줄었습니다. 다는 ${R}, 라는 ${R} 줄었습니다.`);
  });
  test('다섯은 셋과 둘로 묶는다', () => {
    expect(render(['가', '나', '다', '라', '마'].map((x) => down(`${x}가`)))).toBe(
      `가는 ${R}, 나는 ${R}, 다는 ${R} 줄었습니다. 라는 ${R}, 마는 ${R} 줄었습니다.`);
  });
  test('받침이 있으면 은, 없으면 는', () => {
    expect(render([down('횟수가'), down('반동 사용이')])).toBe(`횟수는 ${R}, 반동 사용은 ${R} 줄었습니다.`);
  });
  test('방향이 다른 문장은 섞어 묶지 않는다', () => {
    expect(render([down('가가'), down('나가'), up('다가'), up('라가')])).toBe(
      `가는 ${R}, 나는 ${R} 줄었습니다. 다는 ${U}, 라는 ${U} 늘었습니다.`);
  });
  test('꼴이 다른 문장(세트 항목)은 그대로 두고 앞뒤를 나눈다', () => {
    const set = '평균 반복 시간이 0.8초에서 2.4초로 바뀌어 기준 안으로 들어왔습니다';
    expect(render([down('가가'), set, down('나가')])).toBe(`${down('가가')}. ${set}. ${down('나가')}.`);
  });
  test('좋아진 점이 있으면 나빠진 점 앞에 "다만"을 붙이고, 없으면 붙이지 않는다', () => {
    expect(render([down('가가')], [up('나가'), up('다가')])).toBe(`${down('가가')}. 다만 나는 ${U}, 다는 ${U} 늘었습니다.`);
    expect(render([], [up('나가')])).toBe(`${up('나가')}.`);
  });
});
