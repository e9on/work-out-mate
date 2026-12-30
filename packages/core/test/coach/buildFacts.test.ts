import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { evidenceFor } from '../../src/coach/evidence';
import { itemWords } from '../../src/coach/items';
import type { CoachFacts, ExerciseSummary, SummaryCheck } from '../../src/coach/types';

/** 스쿼트 요약(SQUAT_SPEC 판정 항목). 계획 1의 스쿼트 전용 테스트를 새 정의로 옮겼다. */
function sum(o: { depth?: [number, number]; heel?: [number, number]; descent?: [number, 0 | 1] | null } & Partial<ExerciseSummary> = {}): ExerciseSummary {
  const { depth = [0, 30], heel = [0, 30], descent = [2.0, 0], ...rest } = o;
  const checks: SummaryCheck[] = [
    { id: 'depth', label: '덜 앉음', tier: 'judge', kind: 'perRep', hit: depth[0], judged: depth[1], value: null, unit: '도' },
    { id: 'heel', label: '뒤꿈치 들림', tier: 'judge', kind: 'perRep', hit: heel[0], judged: heel[1], value: null, unit: '' },
  ];
  if (descent) checks.push({ id: 'descent', label: '빠른 내림', tier: 'guide', kind: 'set', hit: descent[1], judged: 30, value: descent[0], unit: '초' });
  return {
    exercise: 'squat',
    label: '바벨 스쿼트',
    date: '12/03',
    weightKg: 60,
    repsPerSet: [10, 10, 10],
    heldSec: null,
    checks,
    unjudged: { count: 0, total: 30 },
    ...rest,
  };
}
const prev = (o: Parameters<typeof sum>[0] = {}) => sum({ date: '11/26', ...o });

describe('buildCoachFacts — 스쿼트(옮긴 테스트)', () => {
  test('camera: 문장, mustTerms, forbidden, 비교 없음', () => {
    const f = buildCoachFacts(sum({ unjudged: { count: 27, total: 45 } }), prev());
    expect(f.kind).toBe('camera');
    expect(f.결론).toBe('이번에는 27회를 판정하지 못했습니다. 다음 운동은 몸 전체가 화면에 들어오도록 폰을 몸 바로 옆 허리 높이에 두시길 바랍니다');
    expect(f.mustTerms).toEqual(['화면']);
    expect(f.forbidden).toEqual(['좋아졌', '나빠졌']);
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
  });
  test('first: judge 걸림 있음/없음 문장', () => {
    // T2(A8): 오늘 2회 이상·20% 이상 걸려야 고칠 항목으로 본다(42회 중 9회)
    const a = buildCoachFacts(sum({ depth: [9, 42] }), null);
    expect(a.kind).toBe('first');
    expect(a.결론).toBe('첫 기록입니다. 충분히 앉지 못한 횟수가 오늘 42회 중 9회 나왔습니다. 다음 운동은 더 깊이 앉는 데 집중하시길 바랍니다');
    expect(a.mustTerms).toEqual(['첫']);
    expect(a.forbidden).toEqual(['좋아졌', '나빠졌', '같은 자세', '지금 자세를 지키', '잘 적응', '무게를 더하', '무게를 올려 보']);
    // 문턱 아래(42회 중 5회)는 고칠 항목이 아니지만, 걸림이 남아 있으므로 자세 칭찬 대신 중립 권유(수정 1회차)
    expect(buildCoachFacts(sum({ depth: [5, 42] }), null).결론).toBe('첫 기록입니다. 다음 운동에서도 같은 방식으로 기록을 이어 가시길 바랍니다');
    expect(a.지난번).toBeNull();
    const b = buildCoachFacts(sum(), null);
    expect(b.결론).toBe('첫 기록입니다. 다음 운동에서도 같은 자세로 기록을 이어 가시길 바랍니다');
  });
  test('weightUpWorse: 뒤꿈치만 나빠져도 judge라 해당', () => {
    const f = buildCoachFacts(sum({ weightKg: 62.5, heel: [9, 30] }), prev({ weightKg: 60 }));
    expect(f.kind).toBe('weightUpWorse');
    expect(f.결론).toBe('아직 무게를 올릴 때가 아닙니다. 다음 운동은 60kg으로 먼저 뒤꿈치를 바닥에 붙이는 데 집중하시길 바랍니다');
    expect(f.forbidden).toEqual(['62.5kg을 유지', '무게를 더 올려 보', '무게를 더 올리시']);
  });
  test('weightUpOk 문장', () => {
    const f = buildCoachFacts(sum({ weightKg: 60 }), prev({ weightKg: 55, depth: [3, 30] }));
    expect(f.kind).toBe('weightUpOk');
    expect(f.결론).toBe('새 무게에 잘 적응하고 있습니다. 다음 운동도 60kg으로 같은 자세를 지키시길 바랍니다');
  });
  test('weightDownBetter 문장', () => {
    const f = buildCoachFacts(sum({ weightKg: 50 }), prev({ weightKg: 60, depth: [8, 30] }));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toBe('무게를 60kg에서 50kg으로 내린 뒤 나빠진 항목 없이 자세를 지키고 있습니다. 같은 자세를 두 번 더 지킨 뒤 무게를 다시 올려 보시길 바랍니다');
    expect(f.mustTerms).toEqual(['50kg', '다시 올']);
  });
  test('judgeWorse: 결론과 label 핵심어', () => {
    const f = buildCoachFacts(sum({ heel: [8, 30] }), prev({ heel: [1, 30] }));
    expect(f.kind).toBe('judgeWorse');
    expect(f.결론).toBe('다음 운동은 뒤꿈치를 바닥에 붙이는 데 집중하시길 바랍니다');
    expect(f.mustTerms).toEqual(itemWords('squat', 'heel')!.terms);
    expect(f['나빠진 점']).toEqual(['뒤꿈치가 들린 횟수가 1회에서 8회로 늘었습니다']);
  });
  test('반복 수가 달라 횟수와 비율 방향이 어긋나면 비율로 쓴다', () => {
    // T2(A11): 걸린 횟수가 2회 이상 달라야 비교하므로 4회와 6회로 둔다
    const f = buildCoachFacts(sum({ depth: [4, 10] }), prev({ depth: [6, 30] }));
    expect(f['나빠진 점']).toEqual(['충분히 앉지 못한 비율이 30회 중 6회에서 10회 중 4회로 늘었습니다']);
  });
  test('guideWorse(set 항목): 빠른 내림이 기준에 걸림', () => {
    const f = buildCoachFacts(sum({ descent: [0.9, 1] }), prev({ descent: [1.9, 0] }));
    expect(f.kind).toBe('guideWorse');
    expect(f.결론).toBe('다음 운동은 반복을 더 천천히 하는 데 집중하시길 바랍니다');
    // 코치 입력에서는 값 이름이 '평균 반복 시간'이다(값이 줄어든 것이 나빠짐이라 '빠른 내림이 1.9초에서 0.9초로'는 거꾸로 읽힌다)
    expect(f['나빠진 점']).toEqual(['평균 반복 시간이 1.9초에서 0.9초로 바뀌어 기준에 걸렸습니다']);
  });
  test('allBetter와 keepGoing 문장', () => {
    const a = buildCoachFacts(sum({ depth: [0, 36] }), prev({ depth: [6, 30] }));
    expect(a.kind).toBe('allBetter');
    // 바벨 스쿼트는 2026-12-30부터 안전 안내가 실패 지점을 막아 실패 가까이를 권하지 않는다
    expect(a.결론).toBe('나빠진 항목 없이 좋아졌습니다. 다음 운동은 무게를 조금 올리거나 횟수를 한두 번 늘려 보시길 바랍니다');
    const k = buildCoachFacts(sum(), prev());
    expect(k.kind).toBe('keepGoing');
    expect(k.결론).toBe('지난번과 비슷하게 운동했습니다. 다음 운동도 지금 자세를 그대로 이어 가시길 바랍니다');
  });
  test('근거는 evidenceFor(kind, exercise, checkIds)', () => {
    const f = buildCoachFacts(sum(), null);
    expect(f.근거).toEqual(evidenceFor('first', 'squat', []));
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
  const sets = int(0, 5);
  const reps = Array.from({ length: sets }, () => int(3, 20));
  const total = reps.reduce((a, b) => a + b, 0);
  const checks: SummaryCheck[] = [];
  const add = (c: SummaryCheck) => { if (r() > 0.2) checks.push(c); };
  add({ id: 'a', label: '덜 내려감', tier: 'judge', kind: 'perRep', hit: int(0, total), judged: total, value: null, unit: '도' });
  add({ id: 'b', label: '몸통 반동', tier: 'guide', kind: 'perRep', hit: int(0, total), judged: total, value: null, unit: '' });
  add({ id: 'c', label: '빠른 내림', tier: 'guide', kind: 'set', hit: int(0, 1), judged: total, value: int(5, 35) / 10, unit: '초' });
  add({ id: 'fatigue', label: '반복 속도 저하', tier: 'info', kind: 'set', hit: int(0, 1), judged: total, value: int(8, 25) / 10, unit: '배' });
  add({ id: 'd', label: '몸통 기울기', tier: 'info', kind: 'set', hit: 0, judged: total, value: int(0, 40), unit: '도' });
  return {
    exercise: 'pushup',
    label: '푸시업',
    date,
    weightKg: maybe(int(40, 140) / 2),
    repsPerSet: reps,
    heldSec: null,
    checks,
    unjudged: maybe({ count: int(0, total), total }),
  };
}

function allowedNumbers(...ss: ExerciseSummary[]): Set<number> {
  const out = new Set<number>();
  for (const s of ss) {
    for (const p of s.date.split('/')) out.add(Number(p));
    if (s.weightKg !== null) out.add(Number(s.weightKg.toFixed(1)));
    out.add(s.repsPerSet.length);
    for (const n of s.repsPerSet) out.add(n);
    for (const c of s.checks) {
      out.add(c.hit);
      out.add(c.judged);
      if (c.value !== null) out.add(c.unit === '도' ? Math.round(c.value) : Number(c.value.toFixed(1)));
    }
    if (s.unjudged) { out.add(s.unjudged.count); out.add(s.unjudged.total); }
  }
  return out;
}

function factNumbers(f: CoachFacts): number[] {
  const texts = [...Object.values(f.오늘), ...Object.values(f.지난번 ?? {}), ...f['좋아진 점'], ...f['나빠진 점'], f.결론, ...f.mustTerms, ...f.forbidden];
  return texts.flatMap((t) => (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
}

describe('buildCoachFacts — 지어낸 숫자 없음', () => {
  test('사실 문자열의 모든 숫자는 요약에서 나온다', () => {
    const r = rng(20261210);
    const kinds = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const today = randomSummary(r, '12/10');
      const last = r() < 0.1 ? null : randomSummary(r, '12/03');
      const f = buildCoachFacts(today, last);
      kinds.add(f.kind);
      const allowed = allowedNumbers(today, ...(last ? [last] : []));
      for (const n of factNumbers(f)) expect(allowed, `${f.kind}: ${n}`).toContain(n);
    }
    expect(kinds.size).toBeGreaterThan(6);
  });
});

describe('buildCoachFacts — 도구와 무게 비교', () => {
  const WEIGHT_KINDS = ['weightUpOk', 'weightUpWorse', 'weightDownBetter'];
  test('equipment가 다르면 무게 비교 결론을 내지 않는다', () => {
    // 무게가 오르고 판정 항목이 나빠짐(도구가 같으면 weightUpWorse)
    const up = buildCoachFacts(sum({ equipment: 'barbell', weightKg: 60, heel: [9, 30] }), prev({ equipment: 'dumbbell', weightKg: 20 }));
    expect(WEIGHT_KINDS).not.toContain(up.kind);
    // 무게가 오르고 그대로(도구가 같으면 weightUpOk)
    const ok = buildCoachFacts(sum({ equipment: 'barbell', weightKg: 60 }), prev({ equipment: 'dumbbell', weightKg: 20, depth: [1, 30] }));
    expect(WEIGHT_KINDS).not.toContain(ok.kind);
    // 무게가 내리고 좋아짐(도구가 같으면 weightDownBetter)
    const down = buildCoachFacts(sum({ equipment: 'dumbbell', weightKg: 20 }), prev({ equipment: 'barbell', weightKg: 60, depth: [8, 30] }));
    expect(WEIGHT_KINDS).not.toContain(down.kind);
    // 한쪽에만 도구 칸이 없으면(옛 요약) 같은 도구로 본다
    expect(buildCoachFacts(sum({ weightKg: 62.5, heel: [9, 30] }), prev({ equipment: 'barbell', weightKg: 60 })).kind).toBe('weightUpWorse');
  });
  test('무게가 null이면 무게 비교 결론을 내지 않는다', () => {
    for (const [t, l] of [[null, 60], [60, null]] as const) {
      const a = buildCoachFacts(sum({ weightKg: t, heel: [9, 30] }), prev({ weightKg: l }));
      expect(WEIGHT_KINDS).not.toContain(a.kind);
      const b = buildCoachFacts(sum({ weightKg: t }), prev({ weightKg: l, depth: [8, 30] }));
      expect(WEIGHT_KINDS).not.toContain(b.kind);
    }
  });
});

describe('buildCoachFacts — 방식', () => {
  test('variant가 다르면 비교 결론을 내지 않는다', () => {
    const pull = (o: Parameters<typeof sum>[0] = {}) => sum({ exercise: 'pullup', label: '턱걸이', weightKg: null, ...o });
    // 친업 오늘 vs 오버그립 지난번: 지난번이 없는 것처럼(첫 기록) 다룬다
    const f = buildCoachFacts(pull({ variant: 'chinup', heel: [9, 30] }), pull({ date: '11/26', variant: 'overhand' }));
    expect(f.kind).toBe('first');
    expect(f.지난번).toBeNull();
    expect(f['나빠진 점']).toEqual([]);
    // 방식 칸 없는 옛 요약은 기본 방식(오버그립)으로 본다
    expect(buildCoachFacts(pull({ variant: 'overhand', heel: [9, 30] }), pull({ date: '11/26' })).kind).not.toBe('first');
    expect(buildCoachFacts(pull({ variant: 'chinup', heel: [9, 30] }), pull({ date: '11/26' })).kind).toBe('first');
  });
});
