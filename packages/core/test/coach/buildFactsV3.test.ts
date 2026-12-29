import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import type { ExerciseSummary, SummaryCheck } from '../../src/coach/types';

// ---- 요약 만들기 도우미 ----

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});

function squat(o: { weightKg?: number; depth?: [number, number]; heel?: [number, number]; guide?: [number, number] } = {}): ExerciseSummary {
  const { weightKg = 60, depth = [6, 10], heel = [0, 10], guide } = o;
  return {
    exercise: 'squat', label: '바벨 스쿼트', date: '12/10', weightKg, repsPerSet: [10], heldSec: null,
    checks: [
      per('depth', '덜 앉음', 'judge', depth[0], depth[1]),
      per('heel', '뒤꿈치 들림', 'judge', heel[0], heel[1]),
      ...(guide ? [per('knee', '무릎 모임', 'guide', guide[0], guide[1])] : []),
    ],
    unjudged: null,
  };
}

function plank(o: { hip?: [number, number]; unjudged?: { count: number; total: number } | null; heldSec?: number } = {}): ExerciseSummary {
  const { hip = [1, 2], unjudged = null, heldSec = 35 } = o;
  return {
    exercise: 'plank', label: '플랭크', date: '12/10', weightKg: null, repsPerSet: [1, 1], heldSec,
    checks: [per('hipShift', '엉덩이 처짐', 'guide', hip[0], hip[1])],
    unjudged,
  };
}

const withDate = (s: ExerciseSummary): ExerciseSummary => ({ ...s, date: '12/03' });

describe('무게 내림 결론', () => {
  test('weightDown_withWorse_mentionsFix', () => {
    // 덜 앉음(judge)이 좋아지고, 나빠진 항목은 judge가 아닌 guide(무릎 모임)여야 target에서 빠져 weightDownBetter가 된다
    const today = squat({ weightKg: 55, depth: [1, 10], guide: [4, 10] });
    const last = withDate(squat({ weightKg: 60, depth: [6, 10], guide: [0, 10] }));
    const f = buildCoachFacts(today, last);
    expect(f.kind).toBe('weightDownBetter');
    // T2(A3): 좋아진 사실은 '좋아진 점'에 두고, 결론은 나빠진 항목의 할 일과 오늘 무게를 말한다
    expect(f.결론).toBe('무게를 60kg에서 55kg으로 내렸습니다. 다음 운동은 55kg으로 무릎 모임을 줄이는 데 집중하고, 무릎 모임 반복이 줄면 무게를 다시 올려 보시길 바랍니다');
    expect(f['좋아진 점']).toEqual(['충분히 앉지 못한 횟수가 6회에서 1회로 줄었습니다']);
    expect(f.결론).not.toContain('자세를 지키고 있습니다');
  });

  test('weightDown_noWorse_unchanged', () => {
    const f = buildCoachFacts(squat({ weightKg: 55, depth: [1, 10] }), withDate(squat({ weightKg: 60, depth: [6, 10] })));
    expect(f.kind).toBe('weightDownBetter');
    // 수정 1회차: 오늘 덜 앉음 1회(문턱 아래)가 남아 있어 자세 칭찬 대신 중립 권유
    expect(f.결론).toBe('무게를 60kg에서 55kg으로 내린 뒤 나빠진 항목은 없습니다. 이 무게로 두 번 더 기록한 뒤 무게를 다시 올려 보시길 바랍니다');
    expect(buildCoachFacts(squat({ weightKg: 55, depth: [0, 10] }), withDate(squat({ weightKg: 60, depth: [6, 10] }))).결론)
      .toBe('무게를 60kg에서 55kg으로 내린 뒤 나빠진 항목 없이 자세를 지키고 있습니다. 같은 자세를 두 번 더 지킨 뒤 무게를 다시 올려 보시길 바랍니다');
  });
});

describe('버티기 운동은 세트 단위로 말한다', () => {
  test('hold_record_usesSets', () => {
    const f = buildCoachFacts(plank(), null);
    expect(f.오늘['엉덩이 처짐']).toBe('2세트 중 1세트');
    expect(JSON.stringify(f)).not.toContain('반복');
  });

  test('hold_change_sentence', () => {
    const f = buildCoachFacts(plank({ hip: [0, 2] }), withDate(plank({ hip: [1, 2] })));
    // T2(B1): 0세트를 세지 않는다
    expect(f['좋아진 점']).toContain('엉덩이 높이가 흐트러진 세트가 지난번 1세트였고 오늘은 없었습니다');
  });

  test('hold_worse_sentence_fix', () => {
    const f = buildCoachFacts(plank({ hip: [2, 2] }), withDate(plank({ hip: [0, 2] })));
    expect(f['나빠진 점']).toContain('엉덩이 높이가 흐트러진 세트가 지난번에는 없었고 오늘은 2세트였습니다');
    expect(JSON.stringify(f)).not.toContain('반복');
  });

  test('hold_judgeWorse_fixPhrase', () => {
    const judge = (s: ExerciseSummary): ExerciseSummary => ({ ...s, checks: s.checks.map((c) => ({ ...c, tier: 'judge' as const })) });
    const f = buildCoachFacts(judge(plank({ hip: [2, 2] })), withDate(judge(plank({ hip: [0, 2] }))));
    expect(f.kind).toBe('judgeWorse');
    expect(f.결론).toBe('다음 운동은 엉덩이 높이를 그대로 유지하는 데 집중하시길 바랍니다');
  });

  test('hold_unjudged_sets', () => {
    const f = buildCoachFacts(plank({ unjudged: { count: 1, total: 2 } }), null);
    expect(f.오늘['판정 못 한 세트']).toBe('2세트 중 1세트');
    expect(f.오늘).not.toHaveProperty('판정 못 한 반복');
  });

  test('hold_judgedZero_omitted', () => {
    const f = buildCoachFacts(plank({ hip: [0, 0] }), null);
    expect(f.오늘).not.toHaveProperty('엉덩이 처짐');
  });

  test('hold_weightDown_worseHeld_usesHeldPhrase', () => {
    // 버틴 시간이 줄어 나빠졌고, 다른 항목이 좋아져 weightDownBetter가 되는 경우
    // 비교 대상(target)은 judge 항목이라, 엉덩이 처짐을 judge로 두면 버틴 시간(guide)은 target 밖이다.
    const mk = (hip: [number, number], heldSec: number, kg: number): ExerciseSummary => {
      const p = plank({ hip, heldSec });
      return { ...p, weightKg: kg, checks: p.checks.map((c) => ({ ...c, tier: 'judge' as const })) };
    };
    const f = buildCoachFacts(mk([0, 2], 20, 5), withDate(mk([2, 2], 40, 10)));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toContain('지난번처럼 버틴 시간 합 40초를 채우는 데 집중하고');
  });

  test('sidePlank_sumLabel', () => {
    const s: ExerciseSummary = { ...plank({ heldSec: 75 }), exercise: 'sidePlank', label: '사이드 플랭크', sides: { left: [1, 1], right: [1, 1] } };
    expect(buildCoachFacts(s, null).오늘.세트).toBe('2세트 양쪽 버틴 시간 합 75초');
  });
});

describe('판정 못 함(camera)', () => {
  test('hold_camera_usesSets', () => {
    const f = buildCoachFacts(plank({ unjudged: { count: 3, total: 4 } }), null);
    expect(f.kind).toBe('camera');
    expect(f.결론).toContain('3세트를 판정하지 못했습니다');
    const json = JSON.stringify(f);
    expect(json).not.toContain('반복');
    expect(json).not.toContain('회를 판정');
  });

  test('reps_camera_unchanged', () => {
    const f = buildCoachFacts({ ...squat(), unjudged: { count: 6, total: 10 } }, null);
    expect(f.kind).toBe('camera');
    expect(f.결론).toContain('6회를 판정하지 못했습니다');
  });
});

describe('무게 내림 결론의 좋아진 항목 문구', () => {
  test('weightDown_betterIsSet', () => {
    const mk = (kg: number, hit: 0 | 1, v: number): ExerciseSummary => ({
      ...squat({ weightKg: kg, depth: [kg === 55 ? 0 : 5, 10] }),
      checks: [
        { id: 'tempo', label: '빠른 내림', tier: 'judge', kind: 'set', hit, judged: 10, value: v, unit: '초' },
        per('knee', '무릎 모임', 'guide', kg === 55 ? 5 : 0, 10),
      ],
    });
    const f = buildCoachFacts(mk(55, 0, 2), withDate(mk(60, 1, 1)));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toBe('무게를 60kg에서 55kg으로 내렸습니다. 다음 운동은 55kg으로 무릎 모임을 줄이는 데 집중하고, 무릎 모임 반복이 줄면 무게를 다시 올려 보시길 바랍니다');
    expect(f['좋아진 점']).toEqual(['빠른 내림이 1초에서 2초로 바뀌어 기준 안으로 들어왔습니다']);
  });

  test('hold_weightDown_betterPerRep', () => {
    const mk = (hip: [number, number], heldSec: number, kg: number): ExerciseSummary => {
      const p = plank({ hip, heldSec });
      return { ...p, weightKg: kg, checks: p.checks.map((c) => ({ ...c, tier: 'judge' as const })) };
    };
    const f = buildCoachFacts(mk([0, 2], 20, 5), withDate(mk([2, 2], 40, 10)));
    expect(f['좋아진 점']).toContain('엉덩이 높이가 흐트러진 세트가 지난번 2세트였고 오늘은 없었습니다');
  });
});

describe('반복 운동은 그대로', () => {
  test('reps_unchanged', () => {
    const f = buildCoachFacts(squat({ depth: [3, 10] }), null);
    expect(f.오늘['덜 앉음']).toBe('10회 중 3회');
  });
});
