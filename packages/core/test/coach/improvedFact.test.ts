import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { renderTemplate } from '../../src/coach/template';
import type { ExerciseSummary, SummaryCheck } from '../../src/coach/types';

/**
 * 좋아졌지만 오늘도 걸린 항목의 결론 사실 문장. 주어와 "줄었지만"을 되풀이하지 않는다:
 * 비율은 줄었어도 횟수는 늘 수 있고, 이름과 바뀐 값은 앞의 좋아진 점 문장이 이미 말했다.
 */
const per = (id: string, label: string, hit: number, judged: number): SummaryCheck => ({
  id, label, tier: 'judge', kind: 'perRep', hit, judged, value: null, unit: '',
});
const summary = (
  exercise: ExerciseSummary['exercise'], label: string, check: SummaryCheck, o: Partial<ExerciseSummary> = {},
): ExerciseSummary => ({
  exercise, label, date: '12/10', weightKg: null, repsPerSet: [check.judged], heldSec: null, checks: [check], unjudged: null, ...o,
});

type Case = { name: string; today: ExerciseSummary; last: ExerciseSummary; good: string; fact: string };
const curl = (hit: number, judged: number) => summary('dumbbellCurl', '덤벨 컬', per('upperArmDrift', '위팔 움직임', hit, judged));
const squat = (hit: number, judged: number) => summary('squat', '맨몸 스쿼트', per('depth', '덜 앉음', hit, judged));
const plank = (hit: number, judged: number) => summary('plank', '플랭크', per('hipShift', '엉덩이 처짐·들림', hit, judged), {
  repsPerSet: Array.from({ length: judged }, () => 1), heldSec: 60,
});

const CASES: Case[] = [
  {
    name: '덤벨 컬 25회 중 13회 → 64회 중 18회', today: curl(18, 64), last: curl(13, 25),
    good: '위팔이 움직인 비율이 25회 중 13회에서 64회 중 18회로 줄었습니다', fact: '오늘도 64회 중 18회 나왔습니다',
  },
  {
    name: '스쿼트 10회 중 6회 → 30회 중 9회', today: squat(9, 30), last: squat(6, 10),
    good: '충분히 앉지 못한 비율이 10회 중 6회에서 30회 중 9회로 줄었습니다', fact: '오늘도 30회 중 9회 나왔습니다',
  },
  {
    name: '플랭크 1세트 중 1세트 → 3세트 중 2세트', today: plank(2, 3), last: plank(1, 1),
    good: '엉덩이 높이가 흐트러진 세트 비율이', fact: '오늘도 3세트 중 2세트였습니다',
  },
];

describe('좋아졌지만 남은 항목의 결론', () => {
  for (const c of CASES) {
    test(c.name, () => {
      const f = buildCoachFacts(c.today, { ...c.last, date: '12/03' });
      expect(f.kind).toBe('stillHit');
      expect(f['좋아진 점']).toHaveLength(1);
      expect(f['좋아진 점'][0]).toContain(c.good);
      expect(f.결론.startsWith(`${c.fact}. 다음 운동은`), f.결론).toBe(true);
      const text = renderTemplate(f);
      expect(text).not.toContain('줄었지만');
      // 사실 문장은 그 항목의 좋아진 점 문장 뒤에 온다
      expect(text.indexOf(c.fact)).toBeGreaterThan(text.indexOf(f['좋아진 점'][0]!));
    });
  }

  test('항목 이름을 좋아진 점에서 한 번만 말한다', () => {
    const text = renderTemplate(buildCoachFacts(squat(9, 30), { ...squat(12, 20), date: '12/03' }));
    expect(text.split('충분히 앉지 못한')).toHaveLength(2);
  });
});
