import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { COACH_NAMES, ITEM_ACTIONS, coachName, itemWords } from '../../src/coach/items';
import { renderTemplate } from '../../src/coach/template';
import { EVIDENCE } from '../../src/coach/evidence';
import { equipmentsOf } from '../../src/exercises/equipment';
import { variantsOf } from '../../src/exercises/variant';
import type { ExerciseId } from '../../src/exercises/definitions';
import { listSpecs, specFor } from '../../src/form/spec';
import { registerBuiltinSpecs } from '../../src/form/specs';
import type { CoachFacts, ExerciseSummary, SummaryCheck } from '../../src/coach/types';
import { templateReasons } from './templateCheck';

registerBuiltinSpecs();

// T2(2026-12-16): 결론 규칙 고침. 항목 번호는 .superpowers/sdd/coach-v4/fable-rules-review.md의 문제 번호다.

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});
const setc = (id: string, label: string, tier: SummaryCheck['tier'], value: number | null, hit: 0 | 1, unit: SummaryCheck['unit'], judged = 10): SummaryCheck => ({
  id, label, tier, kind: 'set', hit, judged, value, unit,
});

function S(exercise: ExerciseId, label: string, checks: SummaryCheck[], o: Partial<ExerciseSummary> = {}): ExerciseSummary {
  const reps = o.repsPerSet ?? [10, 10, 10];
  return {
    exercise, label, date: '12/10', weightKg: null, repsPerSet: reps, heldSec: null, checks,
    unjudged: { count: 0, total: reps.reduce((a, b) => a + b, 0) }, ...o,
  };
}
const prev = (s: ExerciseSummary, o: Partial<ExerciseSummary> = {}): ExerciseSummary => ({ ...s, date: '12/03', ...o });

/** 판정한 반복 수 = 세트 반복 합(T3: 시험 입력의 반복 수와 판정 수를 맞춘다). */
const total = (reps: number[]) => reps.reduce((a, b) => a + b, 0);

const squat = (depth: number, heel: number, descent: [number, 0 | 1] = [2.5, 0], o: Partial<ExerciseSummary> = {}) => {
  const n = total(o.repsPerSet ?? [10, 10, 10]);
  return S('squat', '바벨 스쿼트', [
    per('depth', '덜 앉음', 'judge', depth, n),
    per('heel', '뒤꿈치 들림', 'judge', heel, n),
    setc('descent', '빠른 내림', 'guide', descent[0], descent[1], '초', n),
  ], { weightKg: 60, equipment: 'barbell', ...o });
};

const pushup = (depth: number, line: number, o: Partial<ExerciseSummary> = {}) => {
  const n = total(o.repsPerSet ?? [10, 10]);
  return S('pushup', '푸시업', [
    per('depth', '덜 내려감', 'judge', depth, n),
    per('bodyLine', '몸 일직선', 'guide', line, n),
  ], { repsPerSet: [10, 10], equipment: 'bodyweight', ...o });
};

const plank = (hip: number, held: number, o: Partial<ExerciseSummary> = {}) => S('plank', '플랭크', [
  per('hipShift', '엉덩이 처짐·들림', 'guide', hip, 3),
  per('elbowUnder', '팔꿈치 위치', 'guide', 0, 3),
], { repsPerSet: [1, 1, 1], heldSec: held, equipment: 'bodyweight', unjudged: null, ...o });

/** 대체 문단이 자기 검사를 통과하는가. */
const selfOk = (f: CoachFacts) => expect(templateReasons(f), renderTemplate(f)).toEqual([]);

const SAME_POSTURE = ['같은 자세', '지금 자세를 지키', '자세를 지키고 있습니다'];
const noSamePosture = (s: string) => { for (const w of SAME_POSTURE) expect(s, w).not.toContain(w); };

describe('1. 걸린 항목이 있는데 "같은 자세를 지키라"고 하지 않는다', () => {
  test('A2 첫 기록: 안내 단계 항목(런지 보폭 짧음 38회 중 14회)이 걸리면 그 항목을 고치라고 한다', () => {
    const t = S('lunge', '런지', [per('depth', '덜 내려감', 'guide', 0, 38), per('shortStep', '보폭 짧음', 'guide', 14, 38), per('backKnee', '뒷무릎 높이', 'guide', 1, 38)], { equipment: 'bodyweight' });
    const f = buildCoachFacts(t, null);
    expect(f.kind).toBe('first');
    expect(f.결론).toContain('38회 중 14회');
    expect(f.결론).toContain('보폭을 더 넓히는 데 집중하시길 바랍니다');
    noSamePosture(f.결론);
    expect(f.근거.length).toBeGreaterThan(0);
    selfOk(f);
  });

  test('A2 첫 기록: 세트 평균 항목(맨몸 스쿼트 평균 반복 시간 0.8초 걸림)도 본다', () => {
    const f = buildCoachFacts(squat(0, 0, [0.8, 1], { weightKg: null, equipment: 'bodyweight', label: '맨몸 스쿼트' }), null);
    expect(f.결론).toContain('반복을 더 천천히 하는 데 집중');
    noSamePosture(f.결론);
    selfOk(f);
  });

  test('A2 첫 기록: 판정한 자세 항목이 없으면(카프 레이즈) "같은 자세"를 쓰지 않는다', () => {
    const f = buildCoachFacts(S('calfRaise', '카프 레이즈', [], { equipment: 'bodyweight', unjudged: null }), null);
    expect(f.결론).toBe('첫 기록입니다. 다음 운동에서도 기록을 이어 가시길 바랍니다');
    selfOk(f);
  });

  test('A3 무게 내림: 덜 앉음이 30회 중 6회 남으면 "자세를 지키고 있습니다"가 아니라 그 항목을 고친다', () => {
    const f = buildCoachFacts(squat(6, 0, [2.5, 0], { weightKg: 50 }), prev(squat(10, 0)));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toContain('30회 중 6회');
    expect(f.결론).toContain('50kg으로 더 깊이 앉는 데 집중하고');
    expect(f.결론).toContain('무게를 다시 올려 보시길 바랍니다');
    noSamePosture(f.결론);
    expect(f.mustTerms).toEqual(expect.arrayContaining(['50kg', '다시 올']));
    expect(f.forbidden).toContain('무게를 더 내리');
    selfOk(f);
  });

  test('A3 무게 내림: 오늘 걸린 항목이 없으면 오늘 무게로 자세를 지키고 있다고 말한다', () => {
    const f = buildCoachFacts(squat(0, 0, [2.5, 0], { weightKg: 50 }), prev(squat(10, 0)));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toBe('무게를 60kg에서 50kg으로 내린 뒤 나빠진 항목 없이 자세를 지키고 있습니다. 같은 자세를 두 번 더 지킨 뒤 무게를 다시 올려 보시길 바랍니다');
    expect(f.결론).not.toContain('이 무게에서');
    selfOk(f);
  });

  test('A4 안내 항목 나빠짐: 빠른 내림이 새로 걸리면 "반복을 더 천천히 하는 데 집중"(지금 자세를 지키라고 하지 않는다)', () => {
    const t = squat(0, 0, [0.8, 1], { weightKg: null, equipment: 'bodyweight', label: '맨몸 스쿼트' });
    const f = buildCoachFacts(t, prev(squat(0, 0, [2.4, 0], { weightKg: null, equipment: 'bodyweight', label: '맨몸 스쿼트' })));
    expect(f.kind).toBe('guideWorse');
    expect(f.결론).toBe('다음 운동은 반복을 더 천천히 하는 데 집중하시길 바랍니다');
    expect(f.mustTerms).toContain('천천히');
    selfOk(f);
  });

  test('A4 반복별 안내 항목 나빠짐(푸시업 몸 일직선)도 할 일 구절로 말한다', () => {
    const f = buildCoachFacts(pushup(0, 12), prev(pushup(0, 2)));
    expect(f.kind).toBe('guideWorse');
    expect(f.결론).toBe('다음 운동은 머리부터 발끝까지 몸을 곧게 유지하는 데 집중하시길 바랍니다');
    selfOk(f);
  });

  test('A5 판정 단계 항목이 많이 걸려 있으면 안내 항목 하나가 나빠져도 판정 항목을 고치라고 한다(guideWorse 대신 stillHit)', () => {
    const f = buildCoachFacts(squat(14, 0, [1.2, 1], { repsPerSet: [10, 10] }), prev(squat(14, 0, [2.4, 0], { repsPerSet: [10, 10] })));
    // 덜 앉음 20회 중 14회(지난번과 같음) + 빠른 내림 새로 걸림
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('더 깊이 앉는 데 집중');
    expect(f['나빠진 점'].join(' ')).toContain('평균 반복 시간');
  });

  test('A17 stillHit·judgeWorse·guideWorse는 "같은 자세"·"잘 적응"·"무게를 더하"를 금지어로 둔다', () => {
    const still = buildCoachFacts(pushup(0, 5), prev(pushup(0, 5)));
    const judge = buildCoachFacts(pushup(10, 0), prev(pushup(0, 0)));
    const guide = buildCoachFacts(pushup(0, 12), prev(pushup(0, 2)));
    for (const f of [still, judge, guide]) expect(f.forbidden, f.kind).toEqual(expect.arrayContaining(['같은 자세', '지금 자세를 지키', '잘 적응', '무게를 더하']));
  });
});

describe('2. stillHit: 오늘 몇 회 나왔는지를 사실로 넣고, 가장 많이 걸린 항목을 고른다', () => {
  test('결론 앞 문장이 오늘 걸린 횟수다("좋아진 점이 있습니다" 같은 빈말을 쓰지 않는다)', () => {
    // 수정 1회차(Minor 4): 1세트 5회면 판정도 5회다
    const p5 = () => S('pushup', '푸시업', [per('depth', '덜 내려감', 'judge', 0, 5), per('bodyLine', '몸 일직선', 'guide', 2, 5)], { repsPerSet: [5], equipment: 'bodyweight' });
    const f = buildCoachFacts(p5(), prev(p5()));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toBe('몸이 일직선을 벗어난 횟수가 오늘 5회 중 2회 나왔습니다. 다음 운동은 머리부터 발끝까지 몸을 곧게 유지하는 데 집중하시길 바랍니다');
    expect(f.결론).not.toContain('좋아진 점이 있습니다');
    expect(f.결론).not.toContain('지난번과 비슷하게');
    selfOk(f);
  });

  test('좋아진 점이 있어도 결론 앞 문장은 걸린 사실이다', () => {
    const f = buildCoachFacts(pushup(0, 6), prev(pushup(5, 6)));
    expect(f.kind).toBe('stillHit');
    expect(f['좋아진 점'].length).toBe(1);
    expect(f.결론.startsWith('몸이 일직선을 벗어난 횟수가 오늘 20회 중 6회 나왔습니다.')).toBe(true);
  });

  test('A8 같은 단계에서는 오늘 걸린 비율이 가장 큰 항목을 고른다(뒤꿈치 25회 > 덜 앉음 3회)', () => {
    const f = buildCoachFacts(squat(3, 25), prev(squat(3, 25)));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('30회 중 25회');
    expect(f.결론).toContain('뒤꿈치를 바닥에 붙이는 데 집중');
  });

  test('A8 방금 크게 좋아진 항목보다 그대로 걸린 항목을 고른다(랫풀다운: 위에서 덜 폄 20→3회, 몸통 반동 13회 그대로)', () => {
    const lat = (top: number, swing: number) => S('latPulldown', '랫풀다운', [
      per('topExtension', '위에서 덜 폄', 'guide', top, 42), per('behindNeck', '목 뒤로 당김', 'guide', 0, 42), per('torsoSwing', '몸통 반동', 'guide', swing, 42),
    ], { weightKg: 50, equipment: 'cable', repsPerSet: [14, 14, 14] });
    const f = buildCoachFacts(lat(9, 13), prev(lat(20, 13)));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('몸통 반동 없이 당기는 데 집중');
    expect(f.결론).toContain('42회 중 13회');
  });

  test('A8 좋아진 항목만 남아 있으면 "줄었지만 오늘도"로 그 항목을 짚는다', () => {
    const f = buildCoachFacts(squat(10, 0), prev(squat(20, 0)));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('충분히 앉지 못한 횟수가 줄었지만 오늘도 30회 중 10회 나왔습니다');
  });

  test('A8 문턱: 30회 중 1회만 걸린 항목은 결론을 바꾸지 않는다(2회 이상이면서 20% 이상)', () => {
    expect(buildCoachFacts(squat(1, 0), prev(squat(1, 0))).kind).toBe('keepGoing');
    expect(buildCoachFacts(squat(5, 0), prev(squat(5, 0))).kind).toBe('keepGoing'); // 17%
    expect(buildCoachFacts(squat(6, 0), prev(squat(6, 0))).kind).toBe('stillHit'); // 20%
  });

  test('버티기는 세트 단위로 센다("…세트가 오늘 3세트 중 2세트였습니다")', () => {
    const f = buildCoachFacts(plank(2, 90), prev(plank(2, 90)));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toBe('엉덩이 높이가 흐트러진 세트가 오늘 3세트 중 2세트였습니다. 다음 운동은 엉덩이 높이를 그대로 유지하는 데 집중하시길 바랍니다');
    selfOk(f);
  });

  test('A19 무게 올림 뒤 stillHit 결론에 오늘 무게가 있다', () => {
    const f = buildCoachFacts(squat(8, 0, [2.5, 0], { weightKg: 65 }), prev(squat(8, 0)));
    expect(f.kind).toBe('stillHit');
    expect(f.결론).toContain('무게를 올린 뒤에도 나빠진 항목은 없습니다.');
    expect(f.결론).toContain('다음 운동은 65kg으로 더 깊이 앉는 데 집중하시길 바랍니다');
    expect(f.mustTerms).toContain('65kg');
  });
});

describe('3. 항목 이름과 할 일 구절', () => {
  const graded = listSpecs().flatMap((s) => equipmentsOf(s.id as ExerciseId).flatMap((eq) => variantsOf(s.id as ExerciseId, eq).flatMap((v) =>
    (specFor(s.id, eq, v)?.checks ?? []).filter((c) => c.tier !== 'info').map((c) => ({ ex: s.id, id: c.id, label: c.label })))));

  test('모든 운동 설정의 판정·안내 항목에 할 일 구절이 있다', () => {
    const missing = graded.filter((c) => !itemWords(c.ex, c.id)).map((c) => `${c.ex}.${c.id}`);
    expect(missing).toEqual([]);
  });

  test('할 일 구절은 "-는"이 바로 붙는 줄기다(받침 ㄹ로 끝나지 않는다)이고 핵심어가 구절 안에 있다', () => {
    for (const [k, w] of Object.entries(ITEM_ACTIONS)) {
      const last = w.action.charCodeAt(w.action.length - 1) - 0xac00;
      expect(last >= 0 && last < 11172, k).toBe(true);
      expect(last % 28, `${k} 받침 ㄹ`).not.toBe(8);
      expect(w.terms.some((t) => w.action.includes(t)), k).toBe(true);
      for (const t of w.terms) expect([...t].length, `${k} ${t}`).toBeGreaterThanOrEqual(1);
    }
  });

  test('결론에 "X 반복을 줄이는"·"X 기준을 지키" 꼴이 나오지 않는다(몸 일직선·팔꿈치 위치·정강이 기울기 등)', () => {
    for (const c of graded) {
      const name = coachName(c.ex, c);
      const t = S(c.ex as ExerciseId, c.ex, [per(c.id, c.label, 'guide', 6, 10)], { repsPerSet: [10] });
      const f = buildCoachFacts(t, prev(t));
      // 덤벨로 하는 설정('덤벨이 몸에서 멂')은 '바를' 대신 '덤벨을'이라고 말한다
      const own = itemWords(c.ex, c.id)!.action;
      const action = c.id === 'barDistance' && c.label.includes('덤벨') ? own.replace('바를', '덤벨을') : own;
      expect(f.결론, `${c.ex}.${c.id}`).not.toContain('반복을 줄이');
      expect(f.결론, `${c.ex}.${c.id}`).not.toContain('기준을 지키');
      expect(f.결론, `${c.ex}.${c.id}`).toContain(action);
      void name;
    }
  });

  test('B1·B2 거꾸로 읽히는 이름은 코치 입력에서만 바꾼다(기록 칸과 문장)', () => {
    const f = buildCoachFacts(pushup(0, 2), prev(pushup(0, 12)));
    expect(Object.keys(f.오늘)).toContain('몸 일직선 무너짐');
    expect(f['좋아진 점']).toEqual(['몸이 일직선을 벗어난 횟수가 12회에서 2회로 줄었습니다']);
    expect(COACH_NAMES['바닥에서 덜 폄']).toBe('매달린 자세에서 덜 폄');
    expect(coachName('squat', { id: 'descent', label: '빠른 내림' })).toBe('평균 반복 시간');
    // 다른 운동의 빠른 내림(반복별 걸린 수)은 그대로
    expect(coachName('pushup', { id: 'descent', label: '빠른 내림' })).toBe('빠른 내림');
  });

  test('플랭크 팔꿈치 위치: "팔꿈치를 어깨 바로 아래에 두는 데 집중"', () => {
    const t = S('plank', '플랭크', [per('hipShift', '엉덩이 처짐·들림', 'guide', 0, 3), per('elbowUnder', '팔꿈치 위치', 'guide', 2, 3)], { repsPerSet: [1, 1, 1], heldSec: 90, equipment: 'bodyweight', unjudged: null });
    const f = buildCoachFacts(t, prev(t));
    expect(f.결론).toContain('팔꿈치를 어깨 바로 아래에 두는 데 집중');
    expect(f.mustTerms).toEqual(['어깨 바로 아래', '어깨 아래']);
  });
});

describe('4. 운동·도구에 맞는 권고', () => {
  const cam = (ex: ExerciseId, label: string, eq: ExerciseSummary['equipment'], checks: SummaryCheck[], hold = false) =>
    buildCoachFacts(S(ex, label, checks, { equipment: eq, unjudged: { count: 5, total: 6 }, repsPerSet: hold ? [1] : [6], heldSec: hold ? 30 : null }), null);

  test('A6 정면 운동(턱걸이·매달리기·사이드 플랭크·레터럴)에는 "몸 바로 옆 허리 높이"가 없다', () => {
    const pull = cam('pullup', '턱걸이', 'bodyweight', [per('hangExtension', '바닥에서 덜 폄', 'judge', 0, 1)]);
    expect(pull.kind).toBe('camera');
    expect(pull.결론).toBe('이번에는 5회를 판정하지 못했습니다. 다음 운동은 철봉과 몸 전체가 화면에 들어오도록 폰을 몸 정면에 두시길 바랍니다');
    for (const f of [
      pull,
      cam('deadHang', '매달리기', 'bodyweight', [per('bentElbow', '팔 굽힘', 'guide', 0, 1)], true),
      cam('sidePlank', '사이드 플랭크', 'bodyweight', [per('hipLine', '엉덩이 처짐·들림', 'guide', 0, 1)], true),
      cam('lateralRaise', '사이드 레터럴 레이즈', 'dumbbell', [per('height', '덜 올림', 'judge', 0, 1)]),
    ]) {
      expect(f.결론, f.운동).not.toContain('몸 바로 옆');
      expect(f.결론, f.운동).toContain('정면');
    }
  });

  test('A6 측면 운동은 몸 바로 옆, 발 쪽 운동(플라이)은 발 쪽', () => {
    expect(cam('squat', '바벨 스쿼트', 'barbell', [per('depth', '덜 앉음', 'judge', 0, 1)]).결론).toContain('폰을 몸 바로 옆 허리 높이에 두시길');
    expect(cam('dumbbellFly', '덤벨 플라이', 'dumbbell', [per('depth', '덜 내림', 'guide', 0, 1)]).결론).toContain('폰을 발 쪽 벤치 높이에 두시길');
  });

  test('C3 촬영 권고의 근거는 연구 문장이 아니라 앱 사실 한 줄이다', () => {
    const f = cam('pullup', '턱걸이', 'bodyweight', [per('hangExtension', '바닥에서 덜 폄', 'judge', 0, 1)]);
    expect(f.근거).toEqual(['몸 전체가 화면에 보여야 자세를 판정할 수 있습니다']);
    selfOk(f);
    expect(renderTemplate(f)).not.toContain('같은 위치에서 촬영');
  });

  const benchBetter = (eq: 'barbell' | 'dumbbell') => {
    const b = (d: number) => S('dumbbellBench', eq === 'barbell' ? '바벨 벤치프레스' : '덤벨 벤치프레스', [per('depth', '덜 내림', 'judge', d, 30)], { weightKg: 60, equipment: eq });
    return buildCoachFacts(b(0), prev(b(5)));
  };

  test('A7 "실패 지점까지 하지 않아야 합니다" 안내가 있는 운동(바벨 벤치·오버헤드 트라이셉스)에는 실패 가까이를 권하지 않는다', () => {
    const bar = benchBetter('barbell');
    expect(bar.kind).toBe('allBetter');
    expect(bar.결론).toBe('나빠진 항목 없이 좋아졌습니다. 다음 운동은 무게를 조금 올리거나 횟수를 한두 번 늘려 보시길 바랍니다');
    expect(bar.근거.join(' ')).not.toContain('실패');
    selfOk(bar);
    expect(renderTemplate(bar)).not.toContain('실패');
    const ot = (s: number) => S('overheadTricepsExtension', '덤벨 오버헤드 트라이셉스 익스텐션', [per('stretch', '덜 굽힘', 'guide', s, 30)], { weightKg: 12, equipment: 'dumbbell' });
    const f = buildCoachFacts(ot(0), prev(ot(8)));
    expect(f.결론 + f.근거.join(' ')).not.toContain('실패');
    // 덤벨 벤치는 안내가 없어 그대로 실패 가까이 근거를 쓴다
    expect(benchBetter('dumbbell').근거).toContain(EVIDENCE.failure);
  });

  test('C1 맨몸·버티기 운동에는 "가벼운 무게로도" 근거와 "무게를 더하거나"를 쓰지 않는다', () => {
    const pu = buildCoachFacts(pushup(0, 0), prev(pushup(5, 0)));
    expect(pu.kind).toBe('allBetter');
    expect(pu.결론).not.toContain('무게');
    expect(pu.근거.join(' ')).not.toContain('가벼운 무게');
    expect(renderTemplate(pu)).not.toContain('가벼운 무게');
    const pl = buildCoachFacts(plank(0, 120), prev(plank(0, 90)));
    expect(pl.kind).toBe('allBetter');
    expect(pl.근거.join(' ') + renderTemplate(pl)).not.toContain('가벼운 무게');
  });

  test('A13 버티기에는 "같은 자세와 속도"를 쓰지 않는다', () => {
    const f = buildCoachFacts(plank(0, 90), prev(plank(0, 92)));
    expect(f.kind).toBe('keepGoing');
    expect(f.결론).not.toContain('속도');
    expect(f.결론).toContain('버텨 보시길 바랍니다');
    selfOk(f);
  });

  test('A13 자세 판정 항목이 없는 운동(카프 레이즈)에는 "같은 자세"를 쓰지 않는다', () => {
    const c = S('calfRaise', '카프 레이즈', [], { equipment: 'bodyweight', unjudged: null });
    const f = buildCoachFacts(c, prev(c));
    expect(f.kind).toBe('keepGoing');
    expect(f.결론).toBe('지난번과 비슷하게 운동했습니다. 다음 운동도 기록을 이어 가시길 바랍니다');
    selfOk(f);
  });

  test('A9 무게를 내렸는데 "지난번과 비슷하게"를 붙이지 않는다', () => {
    const f = buildCoachFacts(squat(0, 0, [2.5, 0], { weightKg: 50 }), prev(squat(0, 0)));
    expect(f.kind).toBe('keepGoing');
    expect(f.결론).not.toContain('비슷하게');
    expect(f.결론.startsWith('무게를 60kg에서 50kg으로 내렸습니다.')).toBe(true);
    selfOk(f);
  });

  test('A9 반복 수가 크게 다르면 "비슷하게" 대신 오늘 한 것을 말한다', () => {
    const t = S('pushup', '푸시업', [per('depth', '덜 내려감', 'judge', 0, 5), per('bodyLine', '몸 일직선', 'guide', 0, 5)], { repsPerSet: [5], equipment: 'bodyweight' });
    const f = buildCoachFacts(t, prev(pushup(0, 0, { repsPerSet: [15, 15, 15] })));
    expect(f.결론).not.toContain('비슷하게');
    expect(f.결론.startsWith('오늘은 1세트 5회를 했습니다.')).toBe(true);
  });

  test('버티기 기록에서 "0세트" 같은 0을 세는 말을 쓰지 않는다(사이드 플랭크)', () => {
    const sp = (hip: number) => S('sidePlank', '사이드 플랭크', [per('hipLine', '엉덩이 처짐·들림', 'guide', hip, 2)], {
      repsPerSet: [2], sides: { left: [1], right: [1] }, heldSec: 60, equipment: 'bodyweight', unjudged: null,
    });
    const f = buildCoachFacts(sp(0), prev(sp(1)));
    const all = JSON.stringify([f.오늘, f.지난번, f['좋아진 점'], f['나빠진 점'], f.결론]);
    expect(all).not.toMatch(/중 0세트|0세트로|0세트에서/);
    expect(f['좋아진 점']).toEqual(['엉덩이 높이가 흐트러진 세트가 지난번 1세트였고 오늘은 없었습니다']);
    selfOk(f);
  });

  test('A14 버티기 세트 칸은 세트 수와 합을 같이 쓴다', () => {
    const f = buildCoachFacts(plank(0, 60, { repsPerSet: [1, 1] }), prev(plank(0, 90)));
    expect(f.오늘['세트']).toBe('2세트 버틴 시간 합 60초');
    expect(f['나빠진 점']).toEqual(['버틴 시간 합이 90초에서 60초로 줄었습니다']);
    expect(f.결론).toBe('다음 운동은 지난번처럼 버틴 시간 합 90초를 채워 보시길 바랍니다');
    selfOk(f);
  });
});

describe('5. 피로 결론', () => {
  const fat = (d: number, v: number, hit: 0 | 1) => S('pushup', '푸시업', [per('depth', '덜 내려감', 'judge', d, 8), setc('fatigue', '반복 속도 저하', 'info', v, hit, '배', 8)], { repsPerSet: [8], equipment: 'bodyweight' });

  test('A12 근거에 "실패 가까이"를 붙이지 않고(결론과 반대 방향), 멈추라고 하지 않는다', () => {
    const f = buildCoachFacts(fat(0, 1.6, 1), prev(fat(0, 1.1, 0)));
    expect(f.kind).toBe('fatigue');
    expect(f.근거.join(' ')).not.toContain('실패');
    expect(f.결론).not.toContain('멈추');
    expect(f.결론).not.toContain('마지막 세트');
    expect(f.mustTerms).toContain('피로');
    selfOk(f);
    expect(renderTemplate(f)).not.toContain('실패');
  });

  test('B4 반복 속도 저하는 걸렸을 때만 기록에 싣는다(0.7배를 "저하"로 옮기지 않게)', () => {
    const f = buildCoachFacts(fat(0, 0.7, 0), prev(fat(0, 1.1, 0)));
    expect(Object.keys(f.오늘)).not.toContain('반복 속도 저하');
  });
});

describe('그 밖의 중간 문제', () => {
  test('A10 무게를 올렸는데 반복이 크게 줄면 "잘 적응"이라고 하지 않는다', () => {
    const f = buildCoachFacts(squat(0, 0, [2.5, 0], { weightKg: 65, repsPerSet: [4, 3] }), prev(squat(0, 0, [2.5, 0], { repsPerSet: [10, 10, 10] })));
    expect(f.kind).toBe('weightUpOk');
    expect(f.결론).not.toContain('잘 적응');
    expect(f.결론).toContain('65kg으로 횟수를 지난번만큼 채워 보시길 바랍니다');
    selfOk(f);
  });

  test('A11 판정한 반복이 5회 미만이거나 걸린 수 차이가 1회면 좋아짐·나빠짐으로 보지 않는다', () => {
    const one = (d: number) => S('pushup', '푸시업', [per('depth', '덜 내려감', 'judge', d, 5)], { repsPerSet: [5], equipment: 'bodyweight' });
    const f = buildCoachFacts(one(1), prev(one(0)));
    expect(f['나빠진 점']).toEqual([]);
    expect(f.kind).not.toBe('judgeWorse');
  });

  test('A15 무게 올림 뒤 나빠짐은 한 문장으로 합친다', () => {
    const f = buildCoachFacts(squat(5, 0, [2.5, 0], { weightKg: 65 }), prev(squat(0, 0)));
    expect(f.kind).toBe('weightUpWorse');
    expect(f['나빠진 점']).toEqual(['무게를 60kg에서 65kg으로 올린 뒤 충분히 앉지 못한 횟수가 0회에서 5회로 늘었습니다']);
    expect(f.결론).toBe('아직 무게를 올릴 때가 아닙니다. 다음 운동은 60kg으로 먼저 더 깊이 앉는 데 집중하시길 바랍니다');
    expect(f.forbidden).not.toContain('무게를 더 올리');
    expect(f.forbidden).toEqual(expect.arrayContaining(['무게를 더 올려 보', '무게를 더 올리시']));
    selfOk(f);
  });

  test('A15 비교 대상이 안내 항목뿐이면 무게를 되돌리라고 하지 않는다(로프 푸시다운 몸통 반동)', () => {
    const r = (sw: number, w: number) => S('ropePushdown', '로프 트라이셉스 푸시다운', [per('stretch', '덜 굽힘', 'guide', 0, 20), per('torsoSwing', '몸통 반동', 'guide', sw, 20)], { weightKg: w, equipment: 'cable', repsPerSet: [10, 10] });
    const f = buildCoachFacts(r(6, 25), prev(r(1, 20)));
    expect(f.kind).toBe('weightUpWorse');
    expect(f.결론).not.toContain('아직 무게를 올릴 때가 아닙니다');
    expect(f.결론).toBe('다음 운동도 25kg으로 하되 몸통 반동 없이 누르는 데 집중하시길 바랍니다');
    expect(f.근거.join(' ')).not.toContain('차이를 만들지 않았습니다');
    selfOk(f);
  });

  test('A16 세트 평균 값이 같은 글자로 찍히면 좋아짐·나빠짐 문장을 만들지 않는다', () => {
    const f = buildCoachFacts(squat(0, 0, [2.0, 0]), prev(squat(0, 0, [1.96, 1])));
    expect(f['좋아진 점']).toEqual([]);
  });

  test('A20 판정 항목이 여럿 나빠지면 가장 많이 늘어난 항목을 고른다', () => {
    const f = buildCoachFacts(squat(5, 20), prev(squat(0, 0)));
    expect(f.kind).toBe('judgeWorse');
    expect(f.결론).toContain('뒤꿈치를 바닥에 붙이는 데 집중');
  });

  test('C2 결론을 깎는 근거("…차이를 만들지 않았습니다"로 끝나는 문장)를 붙이지 않는다', () => {
    const c = (u: number, s: number) => S('dumbbellCurl', '덤벨 컬', [
      per('bottomExtension', '아래에서 덜 폄', 'judge', 0, 30), per('upperArmDrift', '위팔 움직임', 'guide', u, 30), per('torsoSwing', '몸통 반동', 'guide', s, 30),
    ], { weightKg: 20, equipment: 'dumbbell' });
    for (const f of [buildCoachFacts(c(12, 0), prev(c(0, 0))), buildCoachFacts(c(0, 12), prev(c(0, 0)))]) {
      for (const e of f.근거) expect(e, f.결론).not.toMatch(/차이를 만들지 않았습니다$/);
    }
  });
});

describe('대체 문단(template)의 문장 순서', () => {
  test('C5 stillHit: 걸린 사실 → 근거 → 권유 순서', () => {
    const f = buildCoachFacts(squat(8, 0), prev(squat(8, 0)));
    const t = renderTemplate(f);
    const iFact = t.indexOf('30회 중 8회');
    const iEv = t.indexOf(f.근거[0]!);
    const iAdvice = t.indexOf('집중하시길 바랍니다');
    expect(iFact).toBeGreaterThanOrEqual(0);
    expect(iFact).toBeLessThan(iEv);
    expect(iEv).toBeLessThan(iAdvice);
  });

  test('C5 camera: 판정하지 못했다는 사실이 근거보다 먼저 온다', () => {
    const f = buildCoachFacts(S('pullup', '턱걸이', [per('hangExtension', '바닥에서 덜 폄', 'judge', 0, 1)], { equipment: 'bodyweight', unjudged: { count: 5, total: 6 }, repsPerSet: [6] }), null);
    const t = renderTemplate(f);
    expect(t.indexOf('판정하지 못했습니다')).toBeLessThan(t.indexOf(f.근거[0]!));
  });
});

// ---- 수정 1회차(검토 판정 "고쳐야 함") ----

describe('수정 1회차', () => {
  const NEUTRAL_BAN = ['같은 자세', '지금 자세를', '자세를 지키', '잘 적응'];
  const noPosturePraise = (s: string) => { for (const w of NEUTRAL_BAN) expect(s, w).not.toContain(w); };
  const pu30 = (depth: number, line: number) => S('pushup', '푸시업', [
    per('depth', '덜 내려감', 'judge', depth, 30), per('bodyLine', '몸 일직선', 'guide', line, 30),
  ], { equipment: 'bodyweight' });
  const pu = (judged: number, depth: number, line = 0) => S('pushup', '푸시업', [
    per('depth', '덜 내려감', 'judge', depth, judged), per('bodyLine', '몸 일직선', 'guide', line, judged),
  ], { repsPerSet: [judged], equipment: 'bodyweight' });

  test('Important 1: 좋아진 판정 항목 때문에 안내 항목 나빠짐을 건너뛰지 않는다', () => {
    const f = buildCoachFacts(pu30(8, 5), prev(pu30(20, 0)));
    expect(f.kind).toBe('guideWorse');
    expect(f.결론).toContain('머리부터 발끝까지 몸을 곧게 유지하는 데');
  });

  test('Important 2(a): 판정 6회 이하면 1회 걸림도 20% 이상이면 문턱을 넘는다', () => {
    const first = buildCoachFacts(pu(3, 1), null);
    expect(first.결론).toBe('첫 기록입니다. 충분히 내려가지 못한 횟수가 오늘 3회 중 1회 나왔습니다. 다음 운동은 가슴을 더 깊이 내리는 데 집중하시길 바랍니다');
    const four = buildCoachFacts(pu(4, 1), prev(pu(4, 1)));
    expect(four.kind).toBe('stillHit');
    expect(four.결론).toContain('4회 중 1회');
    // 판정 7회 이상이면 전처럼 2회 이상이어야 한다
    expect(buildCoachFacts(pu(7, 1), prev(pu(7, 1))).kind).toBe('keepGoing');
  });

  test('Important 2(b): 문턱 아래 걸림이 남으면 자세 칭찬 대신 중립 권유', () => {
    const sq = (w: number, d: number) => squat(d, 0, [2.5, 0], { weightKg: w });
    const first = buildCoachFacts(sq(60, 1), null);
    expect(first.결론).toBe('첫 기록입니다. 다음 운동에서도 같은 방식으로 기록을 이어 가시길 바랍니다');
    const keep = buildCoachFacts(sq(60, 1), prev(sq(60, 1)));
    expect(keep.kind).toBe('keepGoing');
    expect(keep.결론).toBe('지난번과 비슷하게 운동했습니다. 다음 운동도 같은 방식으로 기록을 이어 가시길 바랍니다');
    const up = buildCoachFacts(sq(65, 1), prev(sq(60, 1)));
    expect(up.kind).toBe('weightUpOk');
    expect(up.결론).toBe('무게를 올린 뒤에도 나빠진 항목은 없습니다. 다음 운동도 65kg으로 지금처럼 기록을 이어 가시길 바랍니다');
    const down = buildCoachFacts(sq(50, 1), prev(sq(60, 8)));
    expect(down.kind).toBe('weightDownBetter');
    expect(down.결론).toBe('무게를 60kg에서 50kg으로 내린 뒤 나빠진 항목은 없습니다. 이 무게로 두 번 더 기록한 뒤 무게를 다시 올려 보시길 바랍니다');
    const fat = buildCoachFacts(pushup(1, 0, { checks: [...pushup(1, 0).checks, setc('fatigue', '반복 속도 저하', 'info', 1.6, 1, '배', 20)] }), prev(pushup(1, 0)));
    expect(fat.kind).toBe('fatigue');
    for (const f of [first, keep, up, down, fat]) {
      noPosturePraise(f.결론);
      expect(f.forbidden, f.kind).toEqual(expect.arrayContaining(['같은 자세', '지금 자세를', '자세를 지키']));
      selfOk(f);
    }
    // 걸림이 하나도 없으면 전과 같다
    expect(buildCoachFacts(sq(60, 0), null).결론).toBe('첫 기록입니다. 다음 운동에서도 같은 자세로 기록을 이어 가시길 바랍니다');
  });

  test('Minor 2: 무게 내림에서 문턱을 넘게 걸린 판정 항목을 안내 항목보다 먼저 고른다', () => {
    const t = squat(3, 9, [1.2, 1], { weightKg: 50 });
    const f = buildCoachFacts(t, prev(squat(15, 9, [2.5, 0])));
    expect(f.kind).toBe('weightDownBetter');
    expect(f.결론).toBe('무게를 60kg에서 50kg으로 내렸습니다. 뒤꿈치가 들린 횟수가 오늘 30회 중 9회 나왔습니다. 다음 운동은 50kg으로 뒤꿈치를 바닥에 붙이는 데 집중하고, 뒤꿈치가 들린 횟수가 줄면 무게를 다시 올려 보시길 바랍니다');
  });

  test('Minor 1: 코치 이름은 조사가 붙은 절이 아니라 명사구다(모든 운동 설정의 판정·안내 항목)', () => {
    const bad: string[] = [];
    for (const s of listSpecs()) {
      for (const c of s.checks) {
        if (c.tier === 'info') continue;
        const n = coachName(s.id, c);
        for (const w of n.split(/[ ·]/)) if (/(가|을|를)$/.test(w) || ['가슴이', '뒷무릎이', '덤벨이', '정강이가'].includes(w)) bad.push(`${s.id}.${c.id}: ${n}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('Minor 1: 버티기 걸린 사실은 "{주어}가 …세트였습니다"', () => {
    const f = buildCoachFacts(plank(1, 60), prev(plank(1, 60)));
    expect(f.결론).toBe('엉덩이 높이가 흐트러진 세트가 오늘 3세트 중 1세트였습니다. 다음 운동은 엉덩이 높이를 그대로 유지하는 데 집중하시길 바랍니다');
    selfOk(f);
  });
});
