import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { evidenceFor } from '../../src/coach/evidence';
import type { CoachFacts, ExerciseSummary } from '../../src/coach/types';

function sum(overrides: Partial<ExerciseSummary>): ExerciseSummary {
  return {
    exercise: 'squat',
    label: '바벨 스쿼트',
    date: '12/03',
    weightKg: 60,
    repsPerSet: [10, 10, 10],
    shallow: { count: 0, total: 30 },
    avgDescentSec: 2.0,
    heel: { count: 0, total: 30 },
    lateCollapseDeg: 2,
    unjudged: { count: 0, total: 30 },
    bias: 'neutral',
    ...overrides,
  };
}
const prev = (o: Partial<ExerciseSummary>) => sum({ date: '11/26', ...o });

describe('buildCoachFacts — 요약의 테스트', () => {
  test('weight up and deeper shallow -> weightUpWorse, must last weight', () => {
    const f = buildCoachFacts(sum({ weightKg: 60, shallow: { count: 7, total: 28 } }), prev({ weightKg: 55, shallow: { count: 1, total: 30 } }));
    expect(f.kind).toBe('weightUpWorse');
    expect(f.결론).toContain('55kg');
    expect(f.mustTerms).toEqual(['55kg']);
    expect(f['나빠진 점'].join()).toContain('1회에서 7회');
  });
  test('first session has no comparison', () => {
    const f = buildCoachFacts(sum({}), null);
    expect(f.kind).toBe('first');
    expect(f.지난번).toBeNull();
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
  });
  test('mostly unjudged gives camera conclusion', () => {
    const f = buildCoachFacts(sum({ unjudged: { count: 27, total: 45 } }), prev({}));
    expect(f.kind).toBe('camera');
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
  });
  test('no posture metrics skips posture items', () => {
    const none = { shallow: null, heel: null, avgDescentSec: null, lateCollapseDeg: null, unjudged: null, bias: null } as const;
    const f = buildCoachFacts(sum({ ...none, repsPerSet: [12, 12, 12] }), prev({ ...none, repsPerSet: [10, 10, 10] }));
    expect(Object.keys(f.오늘)).not.toContain('덜 앉은 반복');
    expect(f['좋아진 점'].join()).toContain('30회에서 36회');
  });
  test('same weight late collapse grows -> fatigue', () => {
    expect(buildCoachFacts(sum({ weightKg: 60, lateCollapseDeg: 11 }), prev({ weightKg: 60, lateCollapseDeg: 3 })).kind).toBe('fatigue');
  });
  test('only descent faster -> tempo with 2초', () => {
    const f = buildCoachFacts(sum({ avgDescentSec: 0.9 }), prev({ avgDescentSec: 1.9 }));
    expect(f.kind).toBe('tempo');
    expect(f.mustTerms).toEqual(['2초']);
  });
  test('bias change only -> biasInfo, forbidden 고치', () => {
    const f = buildCoachFacts(sum({ bias: 'hip' }), prev({ bias: 'neutral' }));
    expect(f.kind).toBe('biasInfo');
    expect(f.forbidden).toContain('고치');
  });
});

describe('buildCoachFacts — 우선순위 12단계', () => {
  test('1 camera: 문장, mustTerms, forbidden', () => {
    const f = buildCoachFacts(sum({ unjudged: { count: 27, total: 45 } }), null);
    expect(f.kind).toBe('camera');
    expect(f.결론).toBe('이번에는 27회를 판정하지 못했습니다. 다음 운동은 폰을 몸 바로 옆 허리 높이에 두고 몸 전체가 화면에 들어오게 하십시오');
    expect(f.mustTerms).toEqual(['화면']);
    expect(f.forbidden).toEqual(['좋아졌', '나빠졌']);
  });
  test('camera는 정확히 50%면 아님(초과만)', () => {
    expect(buildCoachFacts(sum({ unjudged: { count: 15, total: 30 } }), prev({})).kind).not.toBe('camera');
  });
  test('2 first: shallow 있음/없음 문장', () => {
    const a = buildCoachFacts(sum({ shallow: { count: 5, total: 42 } }), null);
    expect(a.kind).toBe('first');
    expect(a.결론).toBe('첫 기록입니다. 다음 운동에서는 덜 앉은 반복을 줄이는 것을 목표로 하십시오');
    expect(a.mustTerms).toEqual(['첫']);
    expect(a.forbidden).toEqual(['좋아졌', '나빠졌']);
    const b = buildCoachFacts(sum({}), null);
    expect(b.결론).toBe('첫 기록입니다. 다음 운동에서도 같은 자세로 기록을 쌓으십시오');
  });
  test('3 weightUpWorse: 결론과 forbidden, 나빠진 점 문장', () => {
    const f = buildCoachFacts(sum({ weightKg: 60, shallow: { count: 7, total: 28 } }), prev({ weightKg: 55, shallow: { count: 1, total: 30 } }));
    expect(f.결론).toBe('아직 무게를 올릴 때가 아닙니다. 다음 운동은 55kg으로 평행 깊이를 먼저 지키십시오');
    expect(f.forbidden).toEqual(['60kg을 유지', '무게를 더 올리']);
    expect(f['나빠진 점']).toEqual(['덜 앉은 반복이 1회에서 7회로 늘었습니다', '무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다']);
  });
  test('3 weightUpWorse: heel만 나빠지면 뒤꿈치 문장', () => {
    const f = buildCoachFacts(sum({ weightKg: 62.5, heel: { count: 9, total: 30 } }), prev({ weightKg: 60 }));
    expect(f.kind).toBe('weightUpWorse');
    expect(f.결론).toBe('아직 무게를 올릴 때가 아닙니다. 다음 운동은 60kg으로 뒤꿈치를 붙인 자세를 먼저 지키십시오');
    expect(f.forbidden).toEqual(['62.5kg을 유지', '무게를 더 올리']);
  });
  test('4 weightUpOk', () => {
    const f = buildCoachFacts(sum({ weightKg: 60, shallow: { count: 0, total: 30 } }), prev({ weightKg: 55, shallow: { count: 1, total: 30 } }));
    expect(f.kind).toBe('weightUpOk');
    expect(f.결론).toBe('새 무게에 잘 적응하고 있습니다. 다음 운동도 60kg으로 같은 자세를 지키십시오');
    expect(f.mustTerms).toEqual(['60kg']);
    expect(f['좋아진 점'].join()).toContain('55kg에서 60kg으로');
  });
  test('무게 0.5kg 미만 차이는 같음', () => {
    expect(buildCoachFacts(sum({ weightKg: 60.4 }), prev({ weightKg: 60 })).kind).toBe('keepGoing');
  });
  test('5 weightDownBetter', () => {
    const f = buildCoachFacts(sum({ weightKg: 50, shallow: { count: 0, total: 30 } }), prev({ weightKg: 60, shallow: { count: 8, total: 30 } }));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toBe('이 무게에서 자세를 지키고 있습니다. 같은 자세를 두 번 더 지키면 무게를 다시 올려 보십시오');
    expect(f.mustTerms).toEqual([]);
    expect(f['좋아진 점']).toEqual(['덜 앉은 반복이 8회에서 0회로 줄었습니다']);
  });
  test('6 fatigue: 문장과 나빠진 점', () => {
    const f = buildCoachFacts(sum({ lateCollapseDeg: 11, repsPerSet: [8, 8, 8, 6] }), prev({ lateCollapseDeg: 3, repsPerSet: [8, 8, 8, 8] }));
    expect(f.kind).toBe('fatigue');
    expect(f.결론).toBe('무게 때문이 아니라 피로가 쌓인 것으로 보입니다. 마지막 세트는 깊이가 무너지기 전에 멈추고, 충분히 쉬고 운동하십시오');
    expect(f.mustTerms).toEqual(['피로']);
    expect(f['나빠진 점']).toEqual(['무게는 같은데 마지막 세트 후반에 깊이가 더 많이 무너졌습니다(3°에서 11°)']);
    expect(f.오늘['세트 후반 무너짐']).toBe('4세트 마지막 3회에서 깊이가 처음보다 11° 얕아짐');
  });
  test('lateCollapse는 반올림한 값으로 판정(3.4→7.6은 3°→8°, 차이 5라 나빠짐)', () => {
    const f = buildCoachFacts(sum({ lateCollapseDeg: 7.6 }), prev({ lateCollapseDeg: 3.4 }));
    expect(f.kind).toBe('fatigue');
    expect(f['나빠진 점']).toEqual(['무게는 같은데 마지막 세트 후반에 깊이가 더 많이 무너졌습니다(3°에서 8°)']);
  });
  test('lateCollapse 4° 차이는 나빠짐 아님', () => {
    expect(buildCoachFacts(sum({ lateCollapseDeg: 7 }), prev({ lateCollapseDeg: 3 })).kind).toBe('keepGoing');
  });
  test('7 condition: 나빠짐 2개 + 반복 감소', () => {
    const f = buildCoachFacts(sum({ repsPerSet: [8, 8, 8], shallow: { count: 6, total: 24 } }), prev({}));
    expect(f.kind).toBe('condition');
    expect(f.결론).toBe('오늘은 컨디션이 떨어진 것으로 보입니다. 충분히 쉰 뒤 지난번 기록을 다시 목표로 하십시오');
    expect(f.mustTerms).toEqual(['쉬', '쉰']);
    expect(f['나빠진 점']).toContain('총 반복이 30회에서 24회로 줄었습니다');
  });
  test('8 tempo: 문장', () => {
    const f = buildCoachFacts(sum({ avgDescentSec: 0.9 }), prev({ avgDescentSec: 1.9 }));
    expect(f.결론).toBe('다음 운동은 2초 이상 천천히 내려가십시오');
    expect(f['나빠진 점']).toEqual(['평균 내려가는 시간이 1.9초에서 0.9초로 빨라졌습니다']);
  });
  test('descent 0.2초 차이는 나빠짐 아님', () => {
    expect(buildCoachFacts(sum({ avgDescentSec: 1.6 }), prev({ avgDescentSec: 1.8 })).kind).toBe('keepGoing');
  });
  test('9 heel', () => {
    const f = buildCoachFacts(sum({ heel: { count: 9, total: 45 }, shallow: { count: 2, total: 45 } }), prev({ heel: { count: 1, total: 45 }, shallow: { count: 3, total: 45 } }));
    expect(f.kind).toBe('heel');
    expect(f.결론).toBe('다음 운동은 발 전체로 바닥을 누르며 뒤꿈치를 붙이십시오');
    expect(f.mustTerms).toEqual(['뒤꿈치']);
    expect(f['나빠진 점']).toEqual(['뒤꿈치가 들린 반복이 1회에서 9회로 늘었습니다']);
  });
  test('10 allBetter', () => {
    const f = buildCoachFacts(
      sum({ weightKg: null, repsPerSet: [20, 20, 20], shallow: { count: 0, total: 60 }, avgDescentSec: 2.2 }),
      prev({ weightKg: null, repsPerSet: [15, 15, 15], shallow: { count: 6, total: 45 }, avgDescentSec: 1.7 }),
    );
    expect(f.kind).toBe('allBetter');
    expect(f.결론).toBe('나빠진 항목 없이 좋아졌습니다. 다음 운동은 무게를 더하거나 실패 가까이까지 반복하십시오');
    expect(f.mustTerms).toEqual(['좋아']);
    expect(f['좋아진 점']).toEqual(['총 반복이 45회에서 60회로 늘었습니다', '덜 앉은 반복이 6회에서 0회로 줄었습니다', '평균 내려가는 시간이 1.7초에서 2.2초로 느려졌습니다']);
    expect(f.오늘).not.toHaveProperty('무게');
  });
  test('11 biasInfo: 받침에 맞는 조사', () => {
    expect(buildCoachFacts(sum({ bias: 'hip' }), prev({})).결론).toBe('자세 문제는 없습니다. 스쿼트 유형이 엉덩이 위주로 바뀌었지만 오류가 아닙니다');
    const f = buildCoachFacts(sum({ bias: 'neutral' }), prev({ bias: 'knee' }));
    expect(f.결론).toBe('자세 문제는 없습니다. 스쿼트 유형이 균형으로 바뀌었지만 오류가 아닙니다');
    expect(f.mustTerms).toEqual(['오류가 아']);
    expect(f.forbidden).toEqual(['고치', '잘못', '교정']);
  });
  test('12 keepGoing', () => {
    const f = buildCoachFacts(sum({}), prev({}));
    expect(f.kind).toBe('keepGoing');
    expect(f.결론).toBe('지난번과 비슷하게 운동했습니다. 다음 운동도 같은 깊이와 속도를 지키십시오');
    expect(f.mustTerms).toEqual([]);
    expect(f.forbidden).toEqual([]);
  });
});

const NEG_DEG = /[-−]\s*\d+\s*°/;

describe('buildCoachFacts — 세트 후반 무너짐 판정', () => {
  const late = (t: number, l: number, o: Partial<ExerciseSummary> = {}) =>
    buildCoachFacts(sum({ lateCollapseDeg: t, ...o }), prev({ lateCollapseDeg: l, ...o }));
  test('지난번 -10°, 오늘 -4°(둘 다 깊어짐)는 무너짐 아님', () => {
    const f = late(-4, -10);
    expect(f.kind).toBe('keepGoing');
    expect(f['나빠진 점']).toEqual([]);
    expect(f['좋아진 점']).toEqual([]);
  });
  test('경계: 오늘 4°는 지난번보다 5° 커도 무너짐 아님', () => {
    expect(late(4, -1).kind).toBe('keepGoing');
    expect(late(4.4, -1).kind).toBe('keepGoing');
  });
  test('경계: 오늘 5°, 지난번 0°는 무너짐', () => {
    const f = late(5, 0);
    expect(f.kind).toBe('fatigue');
    expect(f['나빠진 점']).toEqual(['무게는 같은데 마지막 세트 후반에 깊이가 더 많이 무너졌습니다(0°에서 5°)']);
  });
  test('지난번이 음수면 음수 각도를 문장에 쓰지 않는다', () => {
    const f = late(8, -3);
    expect(f.kind).toBe('fatigue');
    expect(f['나빠진 점']).toEqual(['무게는 같은데 마지막 세트 후반에 깊이가 더 많이 무너졌습니다(오늘 8°)']);
  });
  test('좋아짐: 지난번 9°, 오늘 3°', () => {
    const f = late(3, 9);
    expect(f['좋아진 점']).toEqual(['마지막 세트 후반에 깊이가 덜 무너졌습니다(9°에서 3°)']);
    expect(f['나빠진 점']).toEqual([]);
  });
  test('좋아짐: 오늘이 음수면 음수 각도를 쓰지 않는다', () => {
    const f = late(-3, 8);
    expect(f['좋아진 점']).toEqual(['마지막 세트 후반에 깊이가 덜 무너졌습니다(지난번 8°)']);
  });
  test('좋아짐 경계: 지난번 4°면 좋아짐 아님', () => {
    const f = late(-2, 4);
    expect(f['좋아진 점']).toEqual([]);
    expect(f.kind).toBe('keepGoing');
  });
  test('무작위 입력에서 비교 문장에 음수 각도가 없다', () => {
    const r = rng(77);
    for (let i = 0; i < 500; i++) {
      const t = Math.round((r() * 40 - 20) * 10) / 10;
      const l = Math.round((r() * 40 - 20) * 10) / 10;
      const f = late(t, l);
      for (const s of [...f['좋아진 점'], ...f['나빠진 점']]) expect(s, `${t} ${l}`).not.toMatch(NEG_DEG);
      if (f['나빠진 점'].length > 0) expect(Math.round(t), `${t} ${l}`).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('buildCoachFacts — allBetter', () => {
  test('두 항목만 좋아지고 나머지는 같으면 "나빠진 항목 없이"', () => {
    const f = buildCoachFacts(sum({ repsPerSet: [12, 12, 12], avgDescentSec: 2.5 }), prev({}));
    expect(f.kind).toBe('allBetter');
    expect(f.결론).toBe('나빠진 항목 없이 좋아졌습니다. 다음 운동은 무게를 더하거나 실패 가까이까지 반복하십시오');
    expect(f.결론).not.toContain('모든');
    expect(f.mustTerms).toEqual(['좋아']);
  });
  test('무게를 60kg에서 50kg으로 내리고 자세는 그대로면 allBetter가 아니라 keepGoing', () => {
    const f = buildCoachFacts(
      sum({ weightKg: 50, repsPerSet: [12, 12, 12], avgDescentSec: 2.5, shallow: { count: 3, total: 36 } }),
      prev({ shallow: { count: 3, total: 30 } }),
    );
    expect(f.kind).toBe('keepGoing');
  });
  test('무게를 내리고 자세가 좋아지면 weightDownBetter', () => {
    const f = buildCoachFacts(
      sum({ weightKg: 50, repsPerSet: [12, 12, 12], shallow: { count: 0, total: 36 } }),
      prev({ shallow: { count: 6, total: 30 } }),
    );
    expect(f.kind).toBe('weightDownBetter');
  });
});

describe('buildCoachFacts — 맨몸 운동(무게 둘 다 없음)', () => {
  test('fatigue에 무게 문구가 없다', () => {
    const f = buildCoachFacts(
      sum({ weightKg: null, label: '맨몸 스쿼트', lateCollapseDeg: 12 }),
      prev({ weightKg: null, label: '맨몸 스쿼트' }),
    );
    expect(f.kind).toBe('fatigue');
    expect(f['나빠진 점']).toEqual(['마지막 세트 후반에 깊이가 더 많이 무너졌습니다(2°에서 12°)']);
    expect(f.결론).toBe('피로가 쌓인 것으로 보입니다. 마지막 세트는 깊이가 무너지기 전에 멈추고, 충분히 쉬고 운동하십시오');
    expect(f.mustTerms).toEqual(['피로']);
    expect(JSON.stringify([f['나빠진 점'], f.결론])).not.toContain('무게');
  });
});

describe('buildCoachFacts — 오늘·지난번 모양', () => {
  test('키 이름과 숫자 서식', () => {
    const f = buildCoachFacts(sum({ weightKg: 62.5, avgDescentSec: 1.75, lateCollapseDeg: 4.4, unjudged: { count: 3, total: 30 }, bias: 'hip' }), null);
    expect(f.운동).toBe('바벨 스쿼트');
    expect(f.오늘).toEqual({
      날짜: '12/03',
      무게: '62.5kg',
      세트: '3세트 10·10·10회',
      '덜 앉은 반복': '30회 중 0회',
      '평균 내려가는 시간': '1.8초',
      '뒤꿈치 들림': '30회 중 0회',
      '세트 후반 무너짐': '3세트 마지막 3회에서 깊이가 처음보다 4° 얕아짐',
      '판정 못 한 반복': '30회 중 3회',
      '스쿼트 유형': '엉덩이 위주',
    });
    expect(f.근거).toEqual(evidenceFor('first', 'squat'));
  });
});

// 시드 고정 의사 난수(테스트 재현용)
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function randomSummary(r: () => number, date: string): ExerciseSummary {
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const maybe = <T,>(v: T): T | null => (r() < 0.15 ? null : v);
  const sets = int(1, 5);
  const reps = Array.from({ length: sets }, () => int(3, 20));
  const total = reps.reduce((a, b) => a + b, 0);
  return {
    exercise: 'squat',
    label: '바벨 스쿼트',
    date,
    weightKg: maybe(int(40, 140) / 2),
    repsPerSet: reps,
    shallow: maybe({ count: int(0, total), total }),
    avgDescentSec: maybe(int(5, 35) / 10),
    heel: maybe({ count: int(0, total), total }),
    lateCollapseDeg: maybe(int(-5, 20)),
    unjudged: maybe({ count: int(0, total), total }),
    bias: maybe((['hip', 'neutral', 'knee'] as const)[int(0, 2)]!),
  };
}

function allowedNumbers(...ss: ExerciseSummary[]): Set<number> {
  const out = new Set<number>([2, 3]); // 결론 문장의 '2초', 세트 후반 무너짐의 '마지막 3회'
  for (const s of ss) {
    for (const p of s.date.split('/')) out.add(Number(p));
    if (s.weightKg !== null) out.add(Number(s.weightKg.toFixed(1)));
    out.add(s.repsPerSet.length);
    out.add(s.repsPerSet.reduce((a, b) => a + b, 0));
    for (const n of s.repsPerSet) out.add(n);
    for (const m of [s.shallow, s.heel, s.unjudged]) if (m) { out.add(m.count); out.add(m.total); }
    if (s.avgDescentSec !== null) out.add(Number(s.avgDescentSec.toFixed(1)));
    if (s.lateCollapseDeg !== null) out.add(Math.abs(Math.round(s.lateCollapseDeg)));
  }
  return out;
}

function factNumbers(f: CoachFacts): number[] {
  const texts = [
    ...Object.values(f.오늘),
    ...Object.values(f.지난번 ?? {}),
    ...f['좋아진 점'],
    ...f['나빠진 점'],
    f.결론,
    ...f.mustTerms,
    ...f.forbidden,
  ];
  return texts.flatMap((t) => (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
}

describe('buildCoachFacts — 지어낸 숫자 없음', () => {
  test('every number in facts strings comes from summaries', () => {
    const r = rng(20261204);
    const kinds = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const today = randomSummary(r, '12/03');
      const last = r() < 0.1 ? null : randomSummary(r, '11/26');
      const f = buildCoachFacts(today, last);
      kinds.add(f.kind);
      const allowed = allowedNumbers(today, ...(last ? [last] : []));
      for (const n of factNumbers(f)) expect(allowed, `${f.kind}: ${n}`).toContain(n);
    }
    expect(kinds.size).toBeGreaterThan(3);
  });
});
