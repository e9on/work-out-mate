import { describe, expect, test } from 'vitest';
import { buildCoachFacts, keyTerms, ro, toSummaryCheck } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { renderTemplate } from '../../src/coach/template';
import { evidenceFor } from '../../src/coach/evidence';
import type { CheckResult } from '../../src/form/engine';
import { DUMBBELL_CURL_SPEC, LUNGE_SPEC, PLANK_SPEC, PUSHUP_SPEC, SQUAT_SPEC } from '../../src/form/specs';
import type { CheckSpec } from '../../src/form/spec';
import type { ExerciseSummary, SummaryCheck } from '../../src/coach/types';

// ---- 요약 만들기 도우미 ----

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});
const set = (id: string, label: string, tier: SummaryCheck['tier'], value: number | null, hit: 0 | 1, unit: SummaryCheck['unit'], judged = 10): SummaryCheck => ({
  id, label, tier, kind: 'set', hit, judged, value, unit,
});

function pushup(o: Partial<ExerciseSummary> & { depth?: number; line?: number; fatigue?: [number, 0 | 1] } = {}): ExerciseSummary {
  const { depth = 1, line = 0, fatigue = [1.1, 0], ...rest } = o;
  return {
    exercise: 'pushup', label: '푸시업', date: '12/10', weightKg: null, repsPerSet: [10, 10], heldSec: null,
    checks: [
      per('depth', '덜 내려감', 'judge', depth, 20),
      per('bodyLine', '몸 일직선', 'guide', line, 20),
      set('fatigue', '반복 속도 저하', 'info', fatigue[0], fatigue[1], '배'),
    ],
    unjudged: { count: 0, total: 20 },
    ...rest,
  };
}

function curl(o: Partial<ExerciseSummary> & { ext?: number } = {}): ExerciseSummary {
  const { ext = 2, ...rest } = o;
  return {
    exercise: 'dumbbellCurl', label: '덤벨 컬', date: '12/10', weightKg: 10, repsPerSet: [19, 18, 16],
    sides: { left: [10, 9, 8], right: [9, 9, 8] }, heldSec: null,
    checks: [per('bottomExtension', '아래에서 덜 폄', 'judge', ext, 53), per('topFlexion', '위에서 덜 굽힘', 'guide', 0, 53)],
    unjudged: null,
    ...rest,
  };
}

function plank(o: Partial<ExerciseSummary> & { hip?: number } = {}): ExerciseSummary {
  const { hip = 0, ...rest } = o;
  return {
    exercise: 'plank', label: '플랭크', date: '12/10', weightKg: null, repsPerSet: [1, 1, 1], heldSec: 35, checks: [
      per('hipShift', '엉덩이 처짐·들림', 'guide', hip, 3),
      set('holdTime', '버틴 시간', 'info', 12, 0, '초', 3),
    ],
    unjudged: null,
    ...rest,
  };
}

function squat(o: Partial<ExerciseSummary> & { depth?: number; heel?: number; descent?: [number, 0 | 1] } = {}): ExerciseSummary {
  const { depth = 1, heel = 0, descent = [2.3, 0], ...rest } = o;
  return {
    exercise: 'squat', label: '바벨 스쿼트', date: '12/10', weightKg: 60, repsPerSet: [10, 10, 10], heldSec: null,
    checks: [
      per('depth', '덜 앉음', 'judge', depth, 30),
      per('heel', '뒤꿈치 들림', 'judge', heel, 30),
      set('descent', '빠른 내림', 'guide', descent[0], descent[1], '초', 30),
      set('trunkTibia', '스쿼트 유형', 'info', 8, 0, '도', 30),
    ],
    unjudged: { count: 0, total: 30 },
    ...rest,
  };
}

const last = <T extends ExerciseSummary>(s: T): T => ({ ...s, date: '12/03' });

// ---- kind 10개 ----

describe('buildCoachFacts(판정 항목) — kind 10개', () => {
  test('camera: 스쿼트 판정 못 한 반복 60%', () => {
    const f = buildCoachFacts(squat({ unjudged: { count: 18, total: 30 } }), last(squat()));
    expect(f.kind).toBe('camera');
    expect(f.결론).toContain('18회');
    expect(f.mustTerms).toEqual(['화면']);
  });
  test('first: 푸시업 첫 기록', () => {
    // T2(A8): 20회 중 5회(25%)면 고칠 항목이다
    const f = buildCoachFacts(pushup({ depth: 5 }), null);
    expect(f.kind).toBe('first');
    expect(f.결론.startsWith('첫 기록입니다')).toBe(true);
    expect(f.결론).toContain('덜 내려감 반복이 오늘 20회 중 5회 나왔습니다');
    expect(f.결론).toContain('가슴을 더 깊이 내리는 데');
    expect(f.mustTerms).toEqual(['첫']);
  });
  test('weightUpWorse: 스쿼트 무게 올리고 덜 앉음 늘어남', () => {
    const f = buildCoachFacts(squat({ weightKg: 60, depth: 9 }), last(squat({ weightKg: 55, depth: 1 })));
    expect(f.kind).toBe('weightUpWorse');
    expect(f.결론).toContain('55kg');
    expect(f.결론).toContain('더 깊이 앉는 데');
    expect(f.mustTerms).toEqual(['55kg']);
    expect(f.forbidden).toEqual(['60kg을 유지', '무게를 더 올려 보', '무게를 더 올리시']);
    // T2(A15): 같은 일을 두 문장으로 말하지 않고 무게 사실을 합친다
    expect(f['나빠진 점']).toEqual(['무게를 55kg에서 60kg으로 올린 뒤 덜 앉음 반복이 1회에서 9회로 늘었습니다']);
  });
  test('weightUpOk: 컬 무게 올리고 판정 그대로', () => {
    const f = buildCoachFacts(curl({ weightKg: 12, ext: 0 }), last(curl({ weightKg: 10, ext: 0 })));
    expect(f.kind).toBe('weightUpOk');
    expect(f.결론).toContain('12kg');
    expect(f.mustTerms).toEqual(['12kg']);
    expect(f['좋아진 점'][0]).toBe('무게를 10kg에서 12kg으로 올렸습니다');
  });
  test('weightDownBetter: 스쿼트 무게 내리고 덜 앉음 줄어듦', () => {
    const f = buildCoachFacts(squat({ weightKg: 50, depth: 0 }), last(squat({ weightKg: 60, depth: 8 })));
    expect(f.kind).toBe('weightDownBetter');
    expect(f['좋아진 점']).toEqual(['덜 앉음 반복이 8회에서 0회로 줄었습니다']);
  });
  test('judgeWorse: 푸시업 덜 내려감 늘어남, 결론에 label', () => {
    const f = buildCoachFacts(pushup({ depth: 8 }), last(pushup({ depth: 1 })));
    expect(f.kind).toBe('judgeWorse');
    expect(f.결론).toContain('가슴을 더 깊이 내리는 데');
    expect(f.mustTerms).toContain('깊이');
    expect(f['나빠진 점']).toEqual(['덜 내려감 반복이 1회에서 8회로 늘었습니다']);
  });
  test('guideWorse: 플랭크 엉덩이 처짐 늘어남', () => {
    const f = buildCoachFacts(plank({ hip: 2 }), last(plank({ hip: 0 })));
    expect(f.kind).toBe('guideWorse');
    expect(f.결론).toContain('엉덩이 높이를 그대로 유지하는 데');
    expect(f.mustTerms).toContain('엉덩이 높이');
  });
  test('fatigue: 푸시업 반복 속도 저하 걸림', () => {
    const f = buildCoachFacts(pushup({ depth: 0, fatigue: [1.6, 1] }), last(pushup({ depth: 0 })));
    expect(f.kind).toBe('fatigue');
    expect(f.결론).toContain('피로');
    expect(f.mustTerms).toEqual(['피로']);
    // info 항목은 좋아짐·나빠짐에 넣지 않는다
    expect(f['나빠진 점']).toEqual([]);
  });
  test('allBetter: 컬 아래에서 덜 폄 줄어듦', () => {
    const f = buildCoachFacts(curl({ ext: 0 }), last(curl({ ext: 12 })));
    expect(f.kind).toBe('allBetter');
    expect(f.mustTerms).toEqual(['좋아']);
    expect(f['좋아진 점']).toEqual(['아래에서 덜 폄 반복이 12회에서 0회로 줄었습니다']);
  });
  test('keepGoing: 플랭크 그대로', () => {
    const f = buildCoachFacts(plank(), last(plank()));
    expect(f.kind).toBe('keepGoing');
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
  });
});

// ---- 경계와 Review Focus ----

describe('buildCoachFacts(판정 항목) — 경계', () => {
  test('Review Focus 1: 판정 항목 0개, 영상 없음 → first 또는 keepGoing', () => {
    const none = (s: ExerciseSummary): ExerciseSummary => ({ ...s, checks: [], unjudged: null });
    for (const make of [() => pushup(), () => curl(), () => plank(), () => squat()]) {
      expect(buildCoachFacts(none(make()), null).kind).toBe('first');
      expect(buildCoachFacts(none(make()), last(none(make()))).kind).toBe('keepGoing');
      // 무게가 바뀌어도 비교할 자세 항목이 없으면 적응했다고 말하지 않는다
      const up = none({ ...make(), weightKg: 20 });
      expect(buildCoachFacts(up, last(none({ ...make(), weightKg: 10 }))).kind).toBe('keepGoing');
      // 빈 세트·버티기 없음도 예외 없이
      const empty = none({ ...make(), repsPerSet: [], sides: undefined, heldSec: null });
      expect(['first', 'keepGoing']).toContain(buildCoachFacts(empty, null).kind);
      expect(['first', 'keepGoing']).toContain(buildCoachFacts(empty, last(empty)).kind);
    }
  });
  test('판정 못 한 반복 60%면 camera, 정확히 50%면 아님', () => {
    expect(buildCoachFacts(pushup({ unjudged: { count: 12, total: 20 } }), null).kind).toBe('camera');
    expect(buildCoachFacts(pushup({ unjudged: { count: 10, total: 20 } }), null).kind).toBe('first');
  });
  test('Review Focus 2: 지난번에만 있는 항목은 비교하지 않는다', () => {
    const today = squat({ depth: 0 });
    today.checks = today.checks.filter((c) => c.id !== 'heel');
    const f = buildCoachFacts(today, last(squat({ depth: 0, heel: 20 })));
    expect(f.kind).toBe('keepGoing');
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
    expect(f.지난번?.['뒤꿈치 들림']).toBe('30회 중 20회');
    expect(f.오늘['뒤꿈치 들림']).toBeUndefined();
  });
  test('오늘에만 있는 항목도 비교하지 않는다', () => {
    const prev = last(squat({ depth: 0 }));
    prev.checks = prev.checks.filter((c) => c.id !== 'heel');
    // 비교는 안 하지만(좋아짐·나빠짐 없음) 오늘 걸렸으므로 stillHit로 그 항목을 고치라고 한다.
    const f = buildCoachFacts(squat({ depth: 0, heel: 20 }), prev);
    expect(f['나빠진 점']).toEqual([]);
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('뒤꿈치 들림');
    expect(buildCoachFacts(squat({ depth: 0 }), prev).kind).toBe('keepGoing');
  });
  test('judged 0인 항목은 기록에도 비교에도 없다', () => {
    const today = pushup({ depth: 0 });
    today.checks[0] = per('depth', '덜 내려감', 'judge', 0, 0);
    const f = buildCoachFacts(today, last(pushup({ depth: 15 })));
    expect(f.오늘['덜 내려감']).toBeUndefined();
    expect(f.kind).toBe('keepGoing');
  });
  test('걸림 비율 변화가 10%p 미만이면 같음', () => {
    // T2(A11): 걸린 횟수가 2회 이상 달라야 하므로 3→4(5%p)는 같음, 3→5(10%p)는 나빠짐
    const same = buildCoachFacts(pushup({ depth: 4 }), last(pushup({ depth: 3 }))); // 5%p
    expect(same['나빠진 점']).toEqual([]);
    expect(same.kind).toBe('stillHit'); // 나빠지지 않았지만 오늘도 20% 걸렸다
    expect(buildCoachFacts(pushup({ depth: 5 }), last(pushup({ depth: 3 }))).kind).toBe('judgeWorse'); // 10%p
  });
  test('set 항목은 걸림 여부가 바뀔 때만 본다', () => {
    const worse = buildCoachFacts(squat({ depth: 0, descent: [1.8, 1] }), last(squat({ depth: 0, descent: [2.3, 0] })));
    expect(worse.kind).toBe('guideWorse');
    expect(worse['나빠진 점']).toEqual(['평균 반복 시간이 2.3초에서 1.8초로 바뀌어 기준에 걸렸습니다']);
    const better = buildCoachFacts(squat({ depth: 0, descent: [2.3, 0] }), last(squat({ depth: 0, descent: [1.8, 1] })));
    expect(better.kind).toBe('allBetter');
    expect(better['좋아진 점']).toEqual(['평균 반복 시간이 1.8초에서 2.3초로 바뀌어 기준 안으로 들어왔습니다']);
    // 값만 바뀌고 걸림 여부가 같으면 같음
    expect(buildCoachFacts(squat({ depth: 0, descent: [2.0, 0] }), last(squat({ depth: 0, descent: [2.9, 0] }))).kind).toBe('keepGoing');
  });
  test('info 항목 값이 바뀌어도 좋아짐·나빠짐이 아니다', () => {
    const t = squat({ depth: 0 });
    t.checks[3] = set('trunkTibia', '스쿼트 유형', 'info', 25, 1, '도', 30);
    const f = buildCoachFacts(t, last(squat({ depth: 0 })));
    expect(f.kind).toBe('keepGoing');
  });
  test('judge가 guide보다 먼저', () => {
    const f = buildCoachFacts(pushup({ depth: 8, line: 10 }), last(pushup({ depth: 1, line: 0 })));
    expect(f.kind).toBe('judgeWorse');
    expect(f['나빠진 점']).toHaveLength(2);
  });
  test('무게 0.5kg 미만 차이는 같음', () => {
    expect(buildCoachFacts(squat({ weightKg: 60.4, depth: 0 }), last(squat({ weightKg: 60, depth: 0 }))).kind).toBe('keepGoing');
  });
  test('무게 내림이고 judge 좋아짐이 없으면 weightDownBetter가 아니다', () => {
    expect(buildCoachFacts(squat({ weightKg: 50, depth: 0 }), last(squat({ weightKg: 60, depth: 0 }))).kind).toBe('keepGoing');
  });
});

describe('buildCoachFacts(판정 항목) — 오늘·지난번 기록', () => {
  test('푸시업: 세트, 판정 항목, info, 판정 못 한 반복', () => {
    const f = buildCoachFacts(pushup({ depth: 3, fatigue: [1.55, 1], unjudged: { count: 2, total: 20 } }), null);
    expect(f.운동).toBe('푸시업');
    expect(f.오늘).toEqual({
      날짜: '12/10',
      세트: '2세트 10·10회',
      '덜 내려감': '20회 중 3회',
      '몸 일직선 무너짐': '20회 중 0회',
      '반복 속도 저하': '1.6배',
      '판정 못 한 반복': '20회 중 2회',
    });
  });
  test('한쪽 운동: 세트 문구가 "왼 …, 오 …"', () => {
    const f = buildCoachFacts(curl(), null);
    expect(f.오늘['세트']).toBe('3세트 왼 10·9·8회, 오 9·9·8회');
    expect(f.오늘['무게']).toBe('10kg');
  });
  test('버티기: "3세트 버틴 시간 합 35초"와 info 값', () => {
    const f = buildCoachFacts(plank(), null);
    // T2(A14): 세트 수와 '합'을 밝힌다
    expect(f.오늘['세트']).toBe('3세트 버틴 시간 합 35초');
    // 버티기는 세트 문구에 버틴 시간이 있으므로 info '버틴 시간' 항목은 뺀다(R5)
    expect(f.오늘['버틴 시간']).toBeUndefined();
    // T2(B1): 0세트를 세지 않는다. 이름은 코치 이름
    expect(f.오늘['엉덩이 높이 흐트러짐']).toBe('3세트 모두 나오지 않음');
  });
  test('스쿼트: set 항목 값과 각도', () => {
    const f = buildCoachFacts(squat({ weightKg: 62.5 }), null);
    expect(f.오늘['무게']).toBe('62.5kg');
    expect(f.오늘['평균 반복 시간']).toBe('2.3초');
    // Ruling 10: info 항목은 단위가 '초'·'배'인 것만 기록에 넣는다(스쿼트 유형은 각도라 뺀다)
    expect(f.오늘['스쿼트 유형']).toBeUndefined();
    expect(f.오늘['판정 못 한 반복']).toBeUndefined();
  });
});

// ---- 판정 결과 → 요약 항목 ----

function res(o: Partial<CheckResult> & { id: string }): CheckResult {
  return { tier: 'guide', value: null, hit: false, hitIndexes: [], judged: 0, total: 10, skipped: null, ...o };
}
const specOf = (checks: CheckSpec[], id: string) => checks.find((c) => c.id === id)!;

describe('toSummaryCheck', () => {
  test('angle 항목은 perRep, hit는 걸린 반복 수, 단위 도', () => {
    const c = toSummaryCheck(specOf(PUSHUP_SPEC.checks, 'depth'), res({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [1, 4], judged: 9 }));
    expect(c).toEqual({ id: 'depth', label: '덜 내려감', tier: 'judge', kind: 'perRep', hit: 2, judged: 9, value: null, unit: '도' });
  });
  test('contact 항목은 perRep', () => {
    expect(toSummaryCheck(specOf(PUSHUP_SPEC.checks, 'chestFloor'), res({ id: 'chestFloor', judged: 5 })).kind).toBe('perRep');
  });
  test('tempo perRep은 단위 초', () => {
    const c = toSummaryCheck(specOf(PUSHUP_SPEC.checks, 'descent'), res({ id: 'descent', hitIndexes: [2], hit: true, judged: 8 }));
    expect(c.kind).toBe('perRep');
    expect(c.unit).toBe('초');
    expect(c.hit).toBe(1);
  });
  test('스쿼트 빠른 반복(setMean, ms)은 set, 초로 바꿈', () => {
    const c = toSummaryCheck(specOf(SQUAT_SPEC.checks, 'descent'), res({ id: 'descent', value: 1834, hit: true, judged: 30 }));
    expect(c).toEqual({ id: 'descent', label: '빠른 반복', tier: 'guide', kind: 'set', hit: 1, judged: 30, value: 1.8, unit: '초' });
  });
  test('fatigue는 info여도 문턱을 넘으면 걸림(엔진 hit는 info라 false)', () => {
    const c = toSummaryCheck(specOf(PUSHUP_SPEC.checks, 'fatigue'), res({ id: 'fatigue', tier: 'info', value: 1.5, hit: false, judged: 10 }));
    expect(c).toMatchObject({ kind: 'set', unit: '배', hit: 1, value: 1.5 });
    const ok = toSummaryCheck(specOf(PUSHUP_SPEC.checks, 'fatigue'), res({ id: 'fatigue', tier: 'info', value: 1.2, judged: 10 }));
    expect(ok.hit).toBe(0);
  });
  test('label의 단위 괄호는 빼고 unit으로', () => {
    expect(toSummaryCheck(specOf(PLANK_SPEC.checks, 'holdTime'), res({ id: 'holdTime', tier: 'info', value: 35, judged: 1 })))
      .toMatchObject({ label: '버틴 시간', unit: '초', kind: 'set', value: 35 });
    expect(toSummaryCheck(specOf(LUNGE_SPEC.checks, 'torsoLean'), res({ id: 'torsoLean', tier: 'info', value: 12.4, judged: 8 })))
      .toMatchObject({ label: '몸통 기울기', unit: '도' });
    expect(toSummaryCheck(specOf(SQUAT_SPEC.checks, 'trunkTibia'), res({ id: 'trunkTibia', tier: 'info', value: 7, judged: 8 })).unit).toBe('도');
  });
  test('custom perRep(컬 위팔 움직임)은 perRep', () => {
    expect(toSummaryCheck(specOf(DUMBBELL_CURL_SPEC.checks, 'upperArmDrift'), res({ id: 'upperArmDrift', judged: 4 })).kind).toBe('perRep');
  });
});

// ---- 검토 반영(R3·R4·R5, 조사, 핵심어) ----

/** 데드리프트: 실제 설정처럼 judge 항목이 없고 guide·info만 있다. */
function deadlift(o: Partial<ExerciseSummary> & { bar?: number; hips?: number } = {}): ExerciseSummary {
  const { bar = 1, hips = 0, ...rest } = o;
  return {
    exercise: 'deadlift', label: '바벨 데드리프트', date: '12/10', weightKg: 100, repsPerSet: [5, 5, 5], heldSec: null,
    checks: [
      per('hipsFirst', '엉덩이 먼저 솟음', 'guide', hips, 15),
      per('barDistance', '바가 몸에서 멂', 'guide', bar, 15),
      set('fatigue', '반복 속도 저하', 'info', 1.1, 0, '배', 15),
    ],
    unjudged: null,
    ...rest,
  };
}

describe('검토 반영 — judge 없는 운동은 무게 결론에 guide를 쓴다(R3)', () => {
  test('데드리프트 무게 올림 + guide 나빠짐 → weightUpWorse', () => {
    const f = buildCoachFacts(deadlift({ weightKg: 110, bar: 8 }), last(deadlift({ weightKg: 100, bar: 1 })));
    expect(f.kind).toBe('weightUpWorse');
    // T2(A15): 비교 대상이 안내 항목뿐이면 무게를 되돌리라고 하지 않고 오늘 무게로 고칠 일을 말한다
    expect(f.결론).toContain('110kg');
    expect(f.결론).toContain('다리에 붙여');
  });
  test('데드리프트 무게 내림 + guide 좋아짐(나빠짐 없음) → weightDownBetter', () => {
    const f = buildCoachFacts(deadlift({ weightKg: 90, bar: 0 }), last(deadlift({ weightKg: 100, bar: 8 })));
    expect(f.kind).toBe('weightDownBetter');
  });
  test('데드리프트 무게 내림 + 하나 좋아지고 하나 나빠짐 → guideWorse', () => {
    const f = buildCoachFacts(deadlift({ weightKg: 90, bar: 0, hips: 8 }), last(deadlift({ weightKg: 100, bar: 8, hips: 0 })));
    expect(f.kind).toBe('guideWorse');
  });
  test('judge가 있는 운동은 guide 좋아짐만으로 weightDownBetter가 아니다', () => {
    expect(buildCoachFacts(squat({ weightKg: 50, depth: 0, descent: [2.3, 0] }), last(squat({ weightKg: 60, depth: 0, descent: [1.8, 1] }))).kind).toBe('keepGoing');
  });
});

describe('검토 반영 — weightDownBetter·weightUpOk 조건', () => {
  test('스쿼트 무게 내림, 덜 앉음 좋아짐, 뒤꿈치 나빠짐 → judgeWorse', () => {
    const f = buildCoachFacts(squat({ weightKg: 50, depth: 0, heel: 9 }), last(squat({ weightKg: 60, depth: 8, heel: 0 })));
    expect(f.kind).toBe('judgeWorse');
    expect(f.결론).toContain('뒤꿈치를 바닥에 붙이는 데');
  });
  test('R4: 무게 올림, judge 그대로, guide 나빠짐 → guideWorse', () => {
    const f = buildCoachFacts(squat({ weightKg: 65, descent: [1.8, 1] }), last(squat({ weightKg: 60, descent: [2.3, 0] })));
    expect(f.kind).toBe('guideWorse');
  });
  test('R4: 무게 내림 + (judge 있는 운동) guide만 좋아짐 → allBetter가 아니라 keepGoing', () => {
    const f = buildCoachFacts(pushup({ weightKg: 10, depth: 0, line: 0 }), last(pushup({ weightKg: 20, depth: 0, line: 8 })));
    expect(f.kind).toBe('keepGoing');
    expect(f.결론).not.toContain('무게를 더하');
  });
});

describe('검토 반영 — 조사와 핵심어', () => {
  test('ro: 숫자 끝자리 받침(0·3·6은 으로, 1·7·8과 그 밖은 로)', () => {
    expect(['0', '3', '6', '1.3', '10'].map(ro)).toEqual(['으로', '으로', '으로', '으로', '으로']);
    expect(['1', '2', '4', '5', '7', '8', '9', '0.5'].map(ro)).toEqual(['로', '로', '로', '로', '로', '로', '로', '로']);
    expect(ro('초')).toBe('로');
    expect(ro('도')).toBe('로');
  });
  test('단위 없는 set 항목 문장의 조사', () => {
    const t = pushup();
    t.checks.push(set('ratio', '흔들림 비율', 'guide', 0.3, 1, ''));
    const l = last(pushup());
    l.checks.push(set('ratio', '흔들림 비율', 'guide', 0.5, 0, ''));
    expect(buildCoachFacts(t, l)['나빠진 점']).toEqual(['흔들림 비율이 0.5에서 0.3으로 바뀌어 기준에 걸렸습니다']);
  });
  test("keyTerms: '·'로 붙은 label은 낱말마다 활용형을 만든다", () => {
    expect(keyTerms('엉덩이 처짐·들림')).toEqual(['엉덩이 처짐·들림', '엉덩이', '처지', '처짐', '처진', '들리', '들림', '들린']);
  });
  test('keyTerms: 2글자 미만 어간이 없다', () => {
    expect(keyTerms('덜 앉음')).toEqual(['덜 앉음', '앉으', '앉는', '앉은']);
    expect(keyTerms('빠른 내림')).toEqual(['빠른 내림', '빠른', '내리', '내림', '내린']);
    expect(keyTerms('아래에서 덜 폄')).toEqual(['아래에서 덜 폄', '아래에서']);
    for (const l of ['덜 앉음', '뒤꿈치 들림', '빠른 내림', '바닥에서 덜 폄', '덜 내려감', '엉덩이 처짐·들림']) {
      for (const t of keyTerms(l)) expect(t.length, `${l}: ${t}`).toBeGreaterThanOrEqual(2);
    }
  });
  test('상관없는 말("들어오게"·"내려가십시오")만 있는 답은 missingMust', () => {
    const answer = '뒤에서 보면 몸이 화면에 들어오게 섰습니다. 천천히 내려가십시오. 오늘 운동을 잘 마쳤습니다. 다음에도 같은 위치에서 운동하십시오.';
    const heel = buildCoachFacts(squat({ heel: 9 }), last(squat({ heel: 0 })));
    expect(heel.kind).toBe('judgeWorse');
    expect(checkAnswer(heel, answer).reasons).toContain('missingMust');
    // T2: 빠른 내림 결론의 핵심어는 '천천히'라 "천천히 내려가십시오"는 결론을 전한 답이다. '천천히' 없이 '내려가'만 있는 답을 본다
    const fast = buildCoachFacts(squat({ descent: [1.8, 1] }), last(squat({ descent: [2.3, 0] })));
    expect(fast.kind).toBe('guideWorse');
    expect(checkAnswer(fast, answer.replace('천천히 ', '')).reasons).toContain('missingMust');
  });
});

describe('Ruling 9: 버티기는 버틴 시간을 비교한다(10% 이상 = 좋아짐·나빠짐, guide 단계)', () => {
  test('79초 → 64초면 allBetter가 아니고 나빠진 점에 버틴 시간이 있다(guideWorse)', () => {
    const f = buildCoachFacts(plank({ heldSec: 64, hip: 0 }), last(plank({ heldSec: 79, hip: 2 })));
    expect(f.kind).not.toBe('allBetter');
    expect(f.kind).toBe('guideWorse');
    expect(f['나빠진 점']).toContain('버틴 시간 합이 79초에서 64초로 줄었습니다');
    expect(f['좋아진 점'].some((x) => x.includes('엉덩이'))).toBe(true);
    expect(f.결론).toBe('다음 운동은 지난번처럼 버틴 시간 합 79초를 채워 보시길 바랍니다');
    expect(f.mustTerms).toEqual(['버틴 시간', '버틴', '버티', '버텨']);
  });
  test('버틴 시간 mustTerms는 "시간" 단독을 넣지 않는다("쉬는 시간"만 있는 답은 missingMust)', () => {
    const f = buildCoachFacts(plank({ heldSec: 64 }), last(plank({ heldSec: 79 })));
    expect(f.mustTerms).not.toContain('시간');
    const ans = '지난번에는 79초였고 오늘은 64초였습니다. 쉬는 시간을 충분히 가지십시오. 다음 운동도 같은 자세를 유지하십시오. '
      + '엉덩이가 처지지 않도록 몸을 곧게 펴는 것이 중요합니다. 꾸준히 기록을 쌓으면 자세가 어떻게 바뀌는지 더 잘 볼 수 있습니다.';
    expect(checkAnswer(f, ans).reasons).toContain('missingMust');
  });
  test('무게를 올린 뒤 버틴 시간이 줄면 weightUpWorse 문장이 자연스럽다', () => {
    const f = buildCoachFacts(plank({ heldSec: 50, weightKg: 10 }), last(plank({ heldSec: 70, weightKg: 5 })));
    expect(f.kind).toBe('weightUpWorse');
    expect(f.결론).toBe('아직 무게를 올릴 때가 아닙니다. 다음 운동은 5kg으로 먼저 지난번처럼 버틴 시간 합 70초를 채우는 데 집중하시길 바랍니다');
    expect(f['나빠진 점']).toContain('무게를 5kg에서 10kg으로 올린 뒤 버틴 시간 합이 70초에서 50초로 줄었습니다');
    const text = renderTemplate(f);
    expect(checkAnswer(f, text).reasons).toEqual([]);
    expect(text.length).toBeGreaterThanOrEqual(120);
    expect(text.length).toBeLessThanOrEqual(600);
  });
  test('60초 → 70초면 좋아진 점에 버틴 시간이 있다', () => {
    const f = buildCoachFacts(plank({ heldSec: 70 }), last(plank({ heldSec: 60 })));
    expect(f['좋아진 점']).toContain('버틴 시간 합이 60초에서 70초로 늘었습니다');
    expect(f.kind).toBe('allBetter');
  });
  test('10% 미만 차이는 같음', () => {
    const f = buildCoachFacts(plank({ heldSec: 65 }), last(plank({ heldSec: 60 })));
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
    expect(f.kind).toBe('keepGoing');
  });
  test('답 검사: 버틴 시간 결론의 대체 문단이 통과하고 120~600자다(플랭크·매달리기·사이드 플랭크, 소수 초)', () => {
    const LABEL = { plank: '플랭크', deadHang: '매달리기', sidePlank: '사이드 플랭크' } as const;
    for (const [t, l] of [[64, 79], [70, 60], [42.5, 55.5], [20, 120]] as const) {
      for (const ex of ['plank', 'deadHang', 'sidePlank'] as const) {
        const mk = (h: number) => ({ ...plank({ heldSec: h }), exercise: ex, label: LABEL[ex] });
        const f = buildCoachFacts(mk(t), last(mk(l)));
        const text = renderTemplate(f);
        expect(checkAnswer(f, text).reasons, `${ex} ${t} ${l}: ${text}`).toEqual([]);
        expect(text.length).toBeGreaterThanOrEqual(120);
        expect(text.length).toBeLessThanOrEqual(600);
      }
    }
  });
});

describe('Ruling 10: 기록에는 info 중 초·배 단위만', () => {
  test('각도·단위 없는 info는 빠지고 배(피로)는 남는다', () => {
    // T2(B4): 반복 속도 저하는 걸렸을 때만 싣는다
    expect(buildCoachFacts(pushup({ fatigue: [1.2, 0] }), null).오늘['반복 속도 저하']).toBeUndefined();
    const t = pushup({ fatigue: [1.6, 1] });
    t.checks.push(set('knees', '무릎 대고 함', 'info', 166.2, 0, '', 20), set('torsoLean', '몸통 기울기', 'info', 12, 0, '도', 20));
    const f = buildCoachFacts(t, last(t));
    expect(f.오늘['무릎 대고 함']).toBeUndefined();
    expect(f.오늘['몸통 기울기']).toBeUndefined();
    expect(f.오늘['반복 속도 저하']).toBe('1.6배');
  });
});

describe('stillHit: 지난번과 같아도 오늘 기준에 걸린 항목이 있으면 그 항목을 고치라고 한다', () => {
  /** 맨몸 스쿼트(무게 없음). 폰에서 본 사례: 빠른 내림 0.8초(기준 2초)가 지난번과 같았다. */
  const bwSquat = (o: Parameters<typeof squat>[0] = {}) => squat({ label: '맨몸 스쿼트', weightKg: null, depth: 0, ...o });
  const expectTemplatePasses = (f: ReturnType<typeof buildCoachFacts>) => {
    const text = renderTemplate(f);
    expect(checkAnswer(f, text).reasons, text).toEqual([]);
  };

  test('맨몸 스쿼트 빠른 내림(set) 오늘 걸림, 지난번과 같음 → stillHit', () => {
    const f = buildCoachFacts(bwSquat({ descent: [0.8, 1] }), last(bwSquat({ descent: [0.8, 1] })));
    expect(f.kind).toBe('stillHit');
    // T2(A9): 빈말("지난번과 비슷하게") 대신 오늘 걸린 사실을 결론에 넣는다
    expect(f.결론).toBe('평균 반복 시간이 오늘 0.8초로 기준에 걸렸습니다. 다음 운동은 반복을 더 천천히 하는 데 집중하시길 바랍니다');
    expect(f.결론).not.toContain('같은 자세와 속도');
    expect(f.mustTerms).toEqual(['천천히']);
    expect(f['좋아진 점']).toEqual([]);
    expect(f['나빠진 점']).toEqual([]);
    // 근거는 그 항목(빠른 내림)에서 나온다.
    expect(f.근거).toEqual(evidenceFor('stillHit', 'squat', ['descent']));
    expectTemplatePasses(f);
  });

  test('푸시업 몸 일직선(perRep) 5회 중 5회가 지난번과 같음 → stillHit', () => {
    const t = pushup({ depth: 0, line: 5, repsPerSet: [5], unjudged: { count: 0, total: 5 } });
    t.checks = [per('depth', '덜 내려감', 'judge', 0, 5), per('bodyLine', '몸 일직선', 'guide', 5, 5)];
    const f = buildCoachFacts(t, last(t));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toBe('몸 일직선 무너짐 반복이 오늘 5회 중 5회 나왔습니다. 다음 운동은 머리부터 발끝까지 몸을 곧게 유지하는 데 집중하시길 바랍니다');
    expect(f.mustTerms).toEqual(['곧게', '일직선']);
    expectTemplatePasses(f);
  });

  test('judge를 guide보다 먼저, 같은 단계는 걸림 비율 큰 것, 같으면 오늘 항목 순서', () => {
    const f = buildCoachFacts(bwSquat({ heel: 7, descent: [0.8, 1] }), last(bwSquat({ heel: 7, descent: [0.8, 1] })));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('뒤꿈치를 바닥에 붙이는 데');
    const g = buildCoachFacts(bwSquat({ depth: 7, heel: 7 }), last(bwSquat({ depth: 7, heel: 7 })));
    expect(g.결론).toContain('더 깊이 앉는 데');
    const h = buildCoachFacts(bwSquat({ depth: 7, heel: 9 }), last(bwSquat({ depth: 7, heel: 9 })));
    expect(h.결론).toContain('뒤꿈치를 바닥에 붙이는 데');
    // T2(A8): 문턱(2회·20%) 아래로 걸린 judge 항목은 고르지 않는다
    const k = buildCoachFacts(bwSquat({ heel: 3, descent: [0.8, 1] }), last(bwSquat({ heel: 3, descent: [0.8, 1] })));
    expect(k.결론).toContain('반복을 더 천천히 하는 데');
  });

  test('좋아진 항목이 있고 나빠진 항목이 없어도 결론은 오늘 걸린 사실로 시작한다', () => {
    const f = buildCoachFacts(bwSquat({ descent: [0.8, 1] }), last(bwSquat({ depth: 9, descent: [0.8, 1] })));
    expect(f.kind).toBe('stillHit');
    expect(f['좋아진 점']).toEqual(['덜 앉음 반복이 9회에서 0회로 줄었습니다']);
    expect(f.결론).toBe('평균 반복 시간이 오늘 0.8초로 기준에 걸렸습니다. 다음 운동은 반복을 더 천천히 하는 데 집중하시길 바랍니다');
    expectTemplatePasses(f);
  });

  test('나빠진 항목이 있으면 그대로 judgeWorse·guideWorse가 먼저다', () => {
    expect(buildCoachFacts(bwSquat({ depth: 9, descent: [0.8, 1] }), last(bwSquat({ descent: [0.8, 1] }))).kind).toBe('judgeWorse');
    expect(buildCoachFacts(bwSquat({ descent: [0.8, 1] }), last(bwSquat({ descent: [2.3, 0] }))).kind).toBe('guideWorse');
  });

  test('걸린 항목이 없고 비슷하면 그대로 keepGoing', () => {
    const f = buildCoachFacts(bwSquat(), last(bwSquat()));
    expect(f.kind).toBe('keepGoing');
    expect(f.결론).toBe('지난번과 비슷하게 운동했습니다. 다음 운동도 지금 자세를 그대로 이어 가시길 바랍니다');
  });

  test('맨몸 allBetter에는 무게라는 말이 없고 횟수를 말한다(무게 있으면 그대로)', () => {
    const f = buildCoachFacts(bwSquat({ descent: [2.3, 0] }), last(bwSquat({ descent: [0.8, 1] })));
    expect(f.kind).toBe('allBetter');
    expect(f.결론).toBe('나빠진 항목 없이 좋아졌습니다. 다음 운동은 횟수를 늘리거나 실패 가까이까지 반복해 보시길 바랍니다');
    expect(f.결론).not.toContain('무게');
    expectTemplatePasses(f);
    const p = buildCoachFacts(pushup({ depth: 0 }), last(pushup({ depth: 8 })));
    expect(p.kind).toBe('allBetter');
    // T2(C1): 맨몸 운동에는 "가벼운 무게로도" 근거도 붙이지 않는다
    expect(p.결론).not.toContain('무게');
    expect(p.근거.join(' ')).not.toContain('무게');
    expectTemplatePasses(p);
    const w = buildCoachFacts(squat({ depth: 0 }), last(squat({ depth: 8 })));
    expect(w.kind).toBe('allBetter');
    expect(w.결론).toContain('무게를 더하거나');
    // 버티기 문장은 그대로
    const h = buildCoachFacts(plank({ heldSec: 50 }), last(plank({ heldSec: 35 })));
    expect(h.kind).toBe('allBetter');
    expect(h.결론).toContain('조금 더 오래 버텨 보시길 바랍니다');
  });

  test('버틴 시간·피로만 있으면 전과 같다(stillHit가 아니다)', () => {
    expect(buildCoachFacts(plank({ heldSec: 35 }), last(plank({ heldSec: 35 }))).kind).toBe('keepGoing');
    expect(buildCoachFacts(plank({ heldSec: 25 }), last(plank({ heldSec: 35 }))).kind).toBe('guideWorse');
    // 플랭크 버틴 시간 info(holdTime)가 걸림이어도 info라 넣지 않는다.
    const p = plank();
    p.checks[1] = set('holdTime', '버틴 시간', 'info', 12, 1, '초', 3);
    expect(buildCoachFacts(p, last(p)).kind).toBe('keepGoing');
    const f = buildCoachFacts(pushup({ depth: 0, fatigue: [1.6, 1] }), last(pushup({ depth: 0 })));
    expect(f.kind).toBe('fatigue');
    // 오늘 걸린 항목과 피로가 함께 있으면 걸린 항목을 먼저 말한다.
    expect(buildCoachFacts(pushup({ depth: 4, fatigue: [1.6, 1] }), last(pushup({ depth: 4 }))).kind).toBe('stillHit');
    // 문턱 아래(20회 중 1회)는 피로 결론이 그대로 나온다
    expect(buildCoachFacts(pushup({ depth: 1, fatigue: [1.6, 1] }), last(pushup({ depth: 1 }))).kind).toBe('fatigue');
  });

  test('버티기 운동의 perRep 항목은 세트 단위로 말한다', () => {
    const f = buildCoachFacts(plank({ hip: 1 }), last(plank({ hip: 1 })));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toBe('엉덩이 높이 흐트러짐이 나온 세트가 오늘 3세트 중 1세트입니다. 다음 운동은 엉덩이 높이를 그대로 유지하는 데 집중하시길 바랍니다');
    expectTemplatePasses(f);
  });
});

describe('수정 1회차: set 행동 구절과 무게 올림 뒤 stillHit', () => {
  const bwSquat = (o: Parameters<typeof squat>[0] = {}) => squat({ label: '맨몸 스쿼트', weightKg: null, depth: 0, ...o });
  const expectTemplatePasses = (f: ReturnType<typeof buildCoachFacts>) => {
    const text = renderTemplate(f);
    expect(checkAnswer(f, text).reasons, text).toEqual([]);
  };

  // T2: SET_ACTIONS는 items.ts ITEM_ACTIONS로 옮겼다. 할 일 구절 꼴 검사는 buildFactsT2.test.ts에 있다.

  test('빠른 내림 결론은 "더 천천히 내려가"를 말하고 "기준을 지키"를 쓰지 않는다', () => {
    const f = buildCoachFacts(bwSquat({ descent: [0.8, 1] }), last(bwSquat({ descent: [0.8, 1] })));
    expect(f.결론).toContain('반복을 더 천천히 하는 데 집중하시길 바랍니다');
    expect(f.결론).not.toContain('기준을 지키');
    // 항목 이름 없이 할 일만 말한 답도 핵심어 검사를 통과한다
    expect(f.mustTerms).toContain('천천히');
    expectTemplatePasses(f);
  });

  test('무게 올림 뒤 빠른 내림이 걸리면 weightUpWorse 결론도 행동 구절로 말한다', () => {
    // 무게 결론은 judge 항목을 먼저 보므로, judge 항목을 뺀 요약으로 set 항목 길을 본다(지금 설정에서는 닿지 않는 길).
    const noJudge = <T extends ExerciseSummary>(x: T): T => ({ ...x, checks: x.checks.filter((c) => c.tier !== 'judge') });
    const f = buildCoachFacts(noJudge(squat({ weightKg: 65, descent: [0.8, 1] })), last(noJudge(squat({ weightKg: 60, descent: [1.5, 0] }))));
    expect(f.kind).toBe('weightUpWorse');
    // T2(A15): 비교 대상이 안내 항목뿐이면 무게를 되돌리라고 하지 않는다
    expect(f.결론).toBe('다음 운동도 65kg으로 하되 반복을 더 천천히 하는 데 집중하시길 바랍니다');
    expectTemplatePasses(f);
  });

  test('무게 내림 결론의 고칠 항목도 행동 구절', () => {
    const f = buildCoachFacts(squat({ weightKg: 50, depth: 0, descent: [0.8, 1] }), last(squat({ weightKg: 60, depth: 8, descent: [1.5, 0] })));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toBe('무게를 60kg에서 50kg으로 내렸습니다. 다음 운동은 50kg으로 반복을 더 천천히 하는 데 집중하고, 이 항목이 나아지면 무게를 다시 올려 보시길 바랍니다');
  });

  test('무게를 올렸고 나빠진 항목이 없어도 오늘 걸린 항목이 있으면 stillHit', () => {
    const f = buildCoachFacts(curl({ weightKg: 12, ext: 12 }), last(curl({ weightKg: 10, ext: 12 })));
    expect(f.kind).toBe('stillHit');
    // T2(A19): 걸린 횟수와 오늘 무게를 넣는다
    expect(f.결론).toBe('무게를 올린 뒤에도 나빠진 항목은 없습니다. 아래에서 덜 폄 반복이 오늘 53회 중 12회 나왔습니다. 다음 운동은 12kg으로 아래에서 팔꿈치를 끝까지 펴는 데 집중하시길 바랍니다');
    expect(f['좋아진 점'][0]).toBe('무게를 10kg에서 12kg으로 올렸습니다');
    expect(f.forbidden).toEqual(['같은 자세', '지금 자세를 지키', '잘 적응', '무게를 더하', '무게를 올려 보', '무게를 더 올려 보', '무게를 더 올리시']);
    expect(f.근거).toEqual(evidenceFor('stillHit', 'dumbbellCurl', ['bottomExtension'], undefined, undefined));
    expectTemplatePasses(f);
    // 걸린 항목이 없으면 그대로 weightUpOk
    expect(buildCoachFacts(curl({ weightKg: 12, ext: 0 }), last(curl({ weightKg: 10, ext: 0 }))).kind).toBe('weightUpOk');
  });

  test('weightDownBetter는 오늘 걸린 항목이 있어도 그대로', () => {
    const f = buildCoachFacts(squat({ weightKg: 50, depth: 1 }), last(squat({ weightKg: 60, depth: 8 })));
    expect(f.kind).toBe('weightDownBetter');
  });
});

describe('최종 검토 반영: 모르는 운동 id 블록', () => {
  test('지난번 기록이 있어도 TypeError 없이 결과를 낸다', () => {
    const x = (): ExerciseSummary => pushup({ exercise: 'mysteryLift' as ExerciseSummary['exercise'], label: '모르는 운동' });
    expect(() => buildCoachFacts(x(), null)).not.toThrow();
    const f = buildCoachFacts(x(), last(x()));
    expect(f.kind).toBeDefined();
  });
});
