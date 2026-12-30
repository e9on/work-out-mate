import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { renderTemplate } from '../../src/coach/template';
import type { ExerciseSummary, FailedSet, SummaryCheck } from '../../src/coach/types';
import { templateReasons } from './templateCheck';

// ---- 요약 만들기 도우미 ----

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});
const setc = (id: string, label: string, tier: SummaryCheck['tier'], value: number, hit: 0 | 1, unit: SummaryCheck['unit']): SummaryCheck => ({
  id, label, tier, kind: 'set', hit, judged: 10, value, unit,
});

/** 실패 세트 하나. 기본은 목표 10회 중 9회, 자세 지킴, 쉬는 시간 보통. */
const fs = (o: Partial<FailedSet> = {}): FailedSet => ({ setNo: 1, targetReps: 10, done: 9, posture: 'kept', restShort: false, ...o });
const late = (id: string, label: string, collapse: 'lengthened' | 'shortened' | 'alignment', k = 2, w = 3) =>
  ({ posture: 'late' as const, postureCheck: { id, label, collapse, hitInWindow: k, window: w } });
const early = (id: string, label: string, collapse: 'lengthened' | 'shortened' | 'alignment', k = 2, w = 3) =>
  ({ posture: 'early' as const, postureCheck: { id, label, collapse, hitInWindow: k, window: w } });

type Over = Partial<ExerciseSummary>;
function curl(o: Over = {}): ExerciseSummary {
  return {
    exercise: 'dumbbellCurl', label: '덤벨 컬', date: '12/30', weightKg: 10, equipment: 'dumbbell', repsPerSet: [9], heldSec: null,
    checks: [per('bottomExtension', '아래에서 덜 폄', 'judge', 0, 9), per('upperArmDrift', '위팔 움직임', 'guide', 0, 9)],
    unjudged: { count: 0, total: 9 }, failedSets: [fs()], setsMetTarget: [false], ...o,
  };
}
function pushup(o: Over = {}): ExerciseSummary {
  return {
    exercise: 'pushup', label: '푸시업', date: '12/30', weightKg: null, equipment: 'bodyweight', repsPerSet: [9], heldSec: null,
    checks: [
      per('depth', '덜 내려감', 'judge', 0, 9), per('lockout', '덜 폄', 'guide', 0, 9), per('bodyLine', '몸 일직선', 'guide', 0, 9),
      setc('fatigue', '반복 속도 저하', 'info', 1.1, 0, '배'),
    ],
    unjudged: { count: 0, total: 9 }, failedSets: [fs()], setsMetTarget: [false], ...o,
  };
}
/** 스쿼트(기본 고블릿 = 덤벨, 위험 운동 아님) */
function squat(o: Over = {}): ExerciseSummary {
  return {
    exercise: 'squat', label: '고블릿 스쿼트', date: '12/30', weightKg: 20, equipment: 'dumbbell', repsPerSet: [9], heldSec: null,
    checks: [per('depth', '덜 앉음', 'judge', 0, 9), per('heel', '뒤꿈치 들림', 'judge', 0, 9)],
    unjudged: { count: 0, total: 9 }, failedSets: [fs()], setsMetTarget: [false], ...o,
  };
}
function bench(o: Over = {}): ExerciseSummary {
  return {
    exercise: 'dumbbellBench', label: '바벨 벤치프레스', date: '12/30', weightKg: 60, equipment: 'barbell', repsPerSet: [10, 10, 9], heldSec: null,
    checks: [per('depth', '덜 내림', 'judge', 0, 29)],
    unjudged: { count: 0, total: 29 }, failedSets: [fs({ setNo: 3 })], setsMetTarget: [true, true, false], ...o,
  };
}
const before = (s: ExerciseSummary, o: Over = {}): ExerciseSummary => {
  const { failedSets: _f, setsMetTarget: _m, ...rest } = s;
  return { ...rest, date: '12/27', ...o };
};

const F1 = '목표 10회 중 9회를 하고 10번째 시도에서 실패했습니다';
const F7 = '목표 10회 중 7회를 하고 8번째 시도에서 실패했습니다';
const KEPT = '마지막까지 자세를 지켰습니다. 실패 근처까지 간 세트라 근육에 주는 자극은 충분합니다';
const BENCH_U = '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다';
const RISKY_TAIL = '안전 바를 쓸 수 없는 날에는 마지막 세트도 실패 직전에 멈추시길 바랍니다';

/** 결론과, 문장 틀 글이 답 검사를 통과하는지 함께 본다. */
function conclude(today: ExerciseSummary, last: ExerciseSummary | null = null) {
  const f = buildCoachFacts(today, last);
  expect(templateReasons(f), renderTemplate(f)).toEqual([]);
  return f;
}

describe('실패 결론 ③ 자세 지킴', () => {
  test('덤벨 컬 10kg 목표 10회 중 9회', () => {
    const f = conclude(curl());
    expect(f.kind).toBe('failure');
    expect(f.결론).toBe(`${F1}. ${KEPT}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`);
  });
  test('지난번 기록이 있어도 같은 결론', () => {
    expect(conclude(curl(), before(curl())).결론).toBe(`${F1}. ${KEPT}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`);
  });
  test('3회 이상 모자라면 무게를 한 단계 내린다', () => {
    const f = conclude(curl({ repsPerSet: [7], failedSets: [fs({ done: 7 })] }));
    expect(f.결론).toBe(`${F7}. ${KEPT}. 무게가 무거웠던 것으로 보입니다. 다음 운동은 무게를 한 단계 내려 목표 횟수를 채워 보시길 바랍니다`);
  });
  test('맨몸(푸시업) 1회 모자람·3회 모자람', () => {
    expect(conclude(pushup()).결론).toBe(`${F1}. ${KEPT}. 다음 운동도 목표 횟수를 채워 보시길 바랍니다`);
    expect(conclude(pushup({ repsPerSet: [7], failedSets: [fs({ done: 7 })] })).결론).toBe(`${F7}. ${KEPT}. 다음 운동은 목표 횟수를 줄여 보시길 바랍니다`);
  });
});

describe('실패 결론 근거', () => {
  test('자세를 지킨 무게 운동은 "실패 가까이" 근거, 맨몸·위험 운동은 붙이지 않는다', () => {
    expect(conclude(curl()).근거).toContain('실패 가까이까지 하면 가벼운 무게로도 근육이 커졌습니다');
    expect(conclude(pushup()).근거.join(' ')).not.toContain('무게');
    expect(conclude(bench()).근거.join(' ')).not.toContain('실패 가까이');
  });
  test('무너진 항목이 있으면 그 항목의 근거', () => {
    const f = conclude(squat({ failedSets: [fs(late('depth', '덜 앉음', 'lengthened'))] }));
    expect(f.근거[0]).toContain('깊게 앉을수록');
  });
});

describe('실패 결론 문장 틀', () => {
  test('근거는 권유 앞에 두고, 권유 뒤 덧붙임 두 문장은 떨어뜨리지 않는다', () => {
    const today = curl({ repsPerSet: [10, 9, 8], failedSets: [fs({ setNo: 2 }), fs({ setNo: 3, done: 8 })], setsMetTarget: [true, false, false] });
    const f = conclude(today, before(today));
    expect(renderTemplate(f)).toBe('3세트에서 목표 10회 중 8회를 하고 9번째 시도에서 실패했습니다. 마지막까지 자세를 지켰습니다. 실패 근처까지 간 세트라 근육에 주는 자극은 충분합니다. '
      + '실패 가까이까지 하면 가벼운 무게로도 근육이 커졌습니다. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다. '
      + '2세트부터 3세트까지 연달아 실패했습니다. 횟수가 준 것은 쌓인 피로 때문으로 보입니다.');
  });
});

describe('실패 결론 ② 마지막에 무너짐', () => {
  test('②-가 스쿼트 깊이(늘어나는 구간)', () => {
    const p = late('depth', '덜 앉음', 'lengthened');
    const P = '충분히 앉지 못한 반복이 마지막 3회 중 2회 나와 그 반복부터 실패 지점으로 봅니다';
    expect(conclude(squat({ failedSets: [fs(p)] })).결론).toBe(`${F1}. ${P}. 다음에는 그 자세가 나오기 시작하면 세트를 끝내시길 바랍니다`);
    expect(conclude(squat({ failedSets: [fs({ ...p, done: 7 })] })).결론)
      .toBe(`${F7}. ${P}. 다음 운동은 무게를 한 단계 내려 자세를 지킨 채 목표 횟수를 채워 보시길 바랍니다`);
  });
  test('②-나 푸시업 위에서 덜 폄(짧아지는 구간)', () => {
    const p = late('lockout', '덜 폄', 'shortened');
    const P = '위에서 팔을 끝까지 펴지 못한 반복이 마지막 3회 중 2회 나왔지만 근육이 늘어나는 구간은 지켰습니다';
    expect(conclude(pushup({ failedSets: [fs(p)] })).결론).toBe(`${F1}. ${P}. 다음 운동도 목표 횟수를 채워 보시길 바랍니다`);
    expect(conclude(pushup({ failedSets: [fs({ ...p, done: 7 })] })).결론).toBe(`${F7}. ${P}. 다음 운동은 목표 횟수를 줄여 보시길 바랍니다`);
  });
  test('②-다 푸시업 몸 일직선(정렬)', () => {
    const p = late('bodyLine', '몸 일직선', 'alignment', 3);
    const P = '몸이 일직선을 벗어난 반복이 마지막 3회 중 3회 나왔습니다. 지친 끝에 흔히 나오는 변화입니다';
    expect(conclude(pushup({ failedSets: [fs(p)] })).결론).toBe(`${F1}. ${P}. 다음에는 그 자세가 나오기 시작하면 세트를 끝내시길 바랍니다`);
    expect(conclude(pushup({ failedSets: [fs({ ...p, done: 7 })] })).결론).toBe(`${F7}. ${P}. 다음 운동은 목표 횟수를 줄여 끝까지 같은 자세로 하시길 바랍니다`);
  });
  test('주어가 "횟수"로 끝나지 않으면 "{주어}가 나온 반복"', () => {
    const f = conclude(curl({ checks: [per('torsoSwing', '몸통 반동', 'guide', 2, 9)], failedSets: [fs(late('torsoSwing', '몸통 반동', 'alignment'))] }));
    expect(f.결론).toContain('몸통 반동 사용이 나온 반복이 마지막 3회 중 2회 나왔습니다');
  });
});

describe('실패 결론 ④ 앞부터 무너짐·⑤ 자세 기록 없음', () => {
  test('④ 무게 있음', () => {
    const f = conclude(curl({ failedSets: [fs(early('upperArmDrift', '위팔 움직임', 'alignment', 3))] }));
    expect(f.결론).toBe(`${F1}. 앞 반복부터 위팔이 움직인 반복이 나왔습니다. 실패 지점보다 자세를 먼저 맞추는 것이 중요합니다. 다음 운동은 무게를 한 단계 내려 자세를 지키시길 바랍니다`);
  });
  test('④ 맨몸', () => {
    const f = conclude(pushup({ failedSets: [fs(early('depth', '덜 내려감', 'lengthened'))] }));
    expect(f.결론).toBe(`${F1}. 앞 반복부터 충분히 내려가지 못한 반복이 나왔습니다. 실패 지점보다 자세를 먼저 맞추는 것이 중요합니다. 다음 운동은 쉬운 방식으로 바꿔 자세를 지키시길 바랍니다`);
  });
  test('④ 3회만 하고 실패(창이 곧 전부)', () => {
    const f = conclude(pushup({ repsPerSet: [3], failedSets: [fs({ done: 3, ...early('depth', '덜 내려감', 'lengthened', 2, 3) })] }));
    expect(f.결론).toContain('목표 10회 중 3회를 하고 4번째 시도에서 실패했습니다. 앞 반복부터');
  });
  test('하나도 못 하고 실패하면 "첫 시도에서 실패"', () => {
    expect(conclude(curl({ repsPerSet: [0], failedSets: [fs({ done: 0, posture: 'none' })] })).결론.startsWith('목표 10회 중 첫 시도에서 실패했습니다. ')).toBe(true);
    const two = conclude(curl({ repsPerSet: [10, 0, 8], failedSets: [fs({ setNo: 2, done: 0, posture: 'none' }), fs({ setNo: 3, done: 8 })], setsMetTarget: [true, false, false] }));
    expect(two.결론.startsWith('2세트에서 목표 10회 중 첫 시도에서 실패했습니다. ')).toBe(true);
  });
  test('⑤ 자세 기록 없음', () => {
    const f = conclude(curl({ checks: [], unjudged: null, failedSets: [fs({ posture: 'none' })] }));
    expect(f.결론).toBe(`${F1}. 실패 근처까지 간 세트라 근육에 주는 자극은 충분합니다. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`);
  });
});

describe('실패 결론 ① 위험 운동', () => {
  test('바벨 벤치 실패 + 판정 나빠짐 → 실패 결론, 안전 안내가 먼저', () => {
    const today = bench({ checks: [per('depth', '덜 내림', 'judge', 12, 29)] });
    const f = conclude(today, before(bench()));
    expect(f.kind).toBe('failure');
    expect(f.결론).toBe(`${BENCH_U}. ${F1}. ${KEPT}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다. ${RISKY_TAIL}. 앞 세트는 목표를 채우고 마지막 세트에서 실패했으니 계획대로 끝까지 한 운동입니다`);
  });
  test('바벨 스쿼트에도 안전 안내, 덤벨 스쿼트에는 없다', () => {
    const f = conclude(squat({ label: '바벨 스쿼트', equipment: 'barbell', weightKg: 60 }));
    expect(f.결론.startsWith(`${BENCH_U}. ${F1}.`)).toBe(true);
    expect(f.결론).toContain(RISKY_TAIL);
    const g = conclude(squat());
    expect(g.결론.startsWith(F1)).toBe(true);
    expect(g.결론).not.toContain('안전 바');
  });
  test('도구 칸 없는 옛 스쿼트 요약은 무게가 있으면 바벨로 본다', () => {
    const { equipment: _e, ...old } = squat({ weightKg: 60 });
    expect(conclude(old).결론.startsWith(BENCH_U)).toBe(true);
  });
  test('오버헤드 트라이셉스 익스텐션은 위험 운동이 아니다(안전 안내 없이 일반 실패 결론)', () => {
    const f = conclude(curl({ exercise: 'overheadTricepsExtension', label: '덤벨 오버헤드 트라이셉스 익스텐션', equipment: 'dumbbell', weightKg: 12, checks: [] }));
    expect(f.kind).toBe('failure');
    expect(f.결론.startsWith(F1)).toBe(true);
    expect(f.결론).not.toContain('실패 지점까지 하지');
    expect(f.결론).not.toContain('안전 바');
  });
  test('촬영 결론이 위험 운동 실패보다 먼저', () => {
    const f = buildCoachFacts(bench({ unjudged: { count: 20, total: 29 } }), before(bench()));
    expect(f.kind).toBe('camera');
  });
});

describe('실패보다 앞선 자세 결론', () => {
  test('판정 나빠짐 + 실패(위험 아님) → judgeWorse, 결론이 F로 시작', () => {
    const today = squat({ repsPerSet: [10, 10, 9], checks: [per('depth', '덜 앉음', 'judge', 12, 29)], unjudged: { count: 0, total: 29 }, failedSets: [fs({ setNo: 3 })], setsMetTarget: [true, true, false] });
    const last = before(squat({ repsPerSet: [10, 10, 10], checks: [per('depth', '덜 앉음', 'judge', 0, 30)], unjudged: { count: 0, total: 30 } }));
    const f = conclude(today, last);
    expect(f.kind).toBe('judgeWorse');
    expect(f.결론).toBe(`${F1}. 다음 운동은 더 깊이 앉는 데 집중하시길 바랍니다`);
  });
  test('오늘 걸린 자세 항목(stillHit)보다 실패가 먼저', () => {
    const today = squat({ checks: [per('depth', '덜 앉음', 'judge', 5, 9)] });
    const f = conclude(today, before(squat({ checks: [per('depth', '덜 앉음', 'judge', 5, 9)] })));
    expect(f.kind).toBe('failure');
  });
});

describe('덧붙임 ⑧ > ⑦ > ⑨', () => {
  const three = (failed: FailedSet[], met: boolean[], o: Over = {}) => curl({ repsPerSet: [10, 9, 8], failedSets: failed, setsMetTarget: met, ...o });
  test('⑧ 2·3세트 연달아 실패: 기준 세트는 가장 많이 모자란 세트', () => {
    const f = conclude(three([fs({ setNo: 2 }), fs({ setNo: 3, done: 8 })], [true, false, false]));
    expect(f.결론).toBe('3세트에서 목표 10회 중 8회를 하고 9번째 시도에서 실패했습니다. ' + `${KEPT}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다. `
      + '2세트부터 3세트까지 연달아 실패했습니다. 횟수가 준 것은 쌓인 피로 때문으로 보입니다');
  });
  test('모자란 횟수가 같으면 앞 세트가 기준', () => {
    const f = conclude(three([fs({ setNo: 2 }), fs({ setNo: 3 })], [true, false, false]));
    expect(f.결론.startsWith('2세트에서 목표 10회 중 9회')).toBe(true);
  });
  test('목표를 채우고 실패 지점에 도달한 세트: 사실 문장은 "모두 채우며", 권유는 같은 무게 그대로', () => {
    const f = conclude(curl({ repsPerSet: [10], failedSets: [fs({ done: 10 })], setsMetTarget: [true] }));
    expect(f.결론).toBe(`목표 10회를 모두 채우며 실패 지점까지 갔습니다. ${KEPT}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`);
  });
  test('목표를 채운 세트끼리 연달아 실패해도 "횟수가 준 것" 덧붙임은 하지 않는다', () => {
    const f = conclude(three([fs({ setNo: 1, done: 10 }), fs({ setNo: 2, done: 10 })], [true, true, true]));
    expect(f.결론.startsWith('1세트에서 목표 10회를 모두 채우며 실패 지점까지 갔습니다')).toBe(true);
    expect(f.결론).not.toContain('연달아');
  });
  test('⑦-1 첫 세트 실패 뒤에 세트가 더 있음', () => {
    const f = conclude(three([fs({ setNo: 1 })], [false, true, true]));
    expect(f.결론.endsWith('첫 세트부터 실패하면 같은 무게로 이어 갈 때 다음 세트 횟수가 더 줄어드는 것이 보통입니다')).toBe(true);
  });
  test('⑦-2 마지막 세트만 실패', () => {
    const f = conclude(three([fs({ setNo: 3 })], [true, true, false]));
    expect(f.결론.endsWith('앞 세트는 목표를 채우고 마지막 세트에서 실패했으니 계획대로 끝까지 한 운동입니다')).toBe(true);
  });
  test('⑦-2는 자세를 지킨 갈래에서만: 무너진 세트(②-가·②-다·④)는 다음 순위(⑨)를 본다', () => {
    for (const p of [late('depth', '덜 앉음', 'lengthened'), late('upperArmDrift', '위팔 움직임', 'alignment'), early('upperArmDrift', '위팔 움직임', 'alignment')]) {
      const f = conclude(three([fs({ setNo: 3, restShort: true, ...p })], [true, true, false]));
      expect(f.결론).not.toContain('계획대로');
      expect(f.결론.endsWith('다음에는 쉬는 시간을 넉넉히 두시길 바랍니다')).toBe(true);
    }
    const kept = conclude(three([fs({ setNo: 3, ...late('upperArmDrift', '위팔 움직임', 'shortened') })], [true, true, false]));
    expect(kept.결론).toContain('계획대로');
  });
  test('하나도 못 한 마지막 세트에는 ⑦-2를 붙이지 않고 다음 순위(⑨)를 본다', () => {
    const f = conclude(three([fs({ setNo: 3, done: 0, posture: 'none', restShort: true })], [true, true, false]));
    expect(f.결론).not.toContain('계획대로');
    expect(f.결론.endsWith('다음에는 쉬는 시간을 넉넉히 두시길 바랍니다')).toBe(true);
  });
  test('⑦-1 맨몸 운동은 무게 말 없이', () => {
    const f = conclude(pushup({ repsPerSet: [9, 10], failedSets: [fs()], setsMetTarget: [false, true] }));
    expect(f.결론.endsWith('첫 세트부터 실패하면 이어 가는 세트의 횟수가 더 줄어드는 것이 보통입니다')).toBe(true);
  });
  test('⑦-2는 앞 세트가 모두 목표를 채웠을 때만', () => {
    const f = conclude(three([fs({ setNo: 3 })], [true, false, false]));
    expect(f.결론).not.toContain('계획대로');
  });
  test('⑨ 기준 세트 앞 쉬는 시간이 짧음', () => {
    const f = conclude(three([fs({ setNo: 2, restShort: true })], [true, false, true]));
    expect(f.결론.endsWith('이 세트 앞의 쉬는 시간이 다른 세트보다 짧았습니다. 다음에는 쉬는 시간을 넉넉히 두시길 바랍니다')).toBe(true);
  });
  test('여럿 해당하면 ⑧이 먼저(1·2세트 연속 실패 + 쉬는 시간 짧음)', () => {
    const f = conclude(three([fs({ setNo: 1 }), fs({ setNo: 2, restShort: true })], [false, false, true]));
    expect(f.결론.endsWith('1세트부터 2세트까지 연달아 실패했습니다. 횟수가 준 것은 쌓인 피로 때문으로 보입니다')).toBe(true);
    expect(f.결론).not.toContain('첫 세트부터');
    expect(f.결론).not.toContain('쉬는 시간');
  });
  test('한쪽 운동: 세트 이름에 쪽을 붙이고, 연속 실패는 같은 쪽끼리 센다', () => {
    const lunge: ExerciseSummary = {
      exercise: 'lunge', label: '런지', date: '12/30', weightKg: null, equipment: 'bodyweight', repsPerSet: [20, 18, 16],
      sides: { left: [10, 9, 8], right: [10, 9, 8] }, heldSec: null, checks: [per('depth', '덜 내려감', 'guide', 0, 54)], unjudged: { count: 0, total: 54 },
      failedSets: [fs({ setNo: 2, side: 'left' }), fs({ setNo: 2, side: 'right' }), fs({ setNo: 3, side: 'left', done: 8 }), fs({ setNo: 3, side: 'right', done: 8 })],
      setsMetTarget: [true, false, false],
    };
    const f = conclude(lunge);
    expect(f.결론.startsWith('3세트 왼쪽에서 목표 10회 중 8회를 하고 9번째 시도에서 실패했습니다')).toBe(true);
    expect(f.결론.endsWith('왼쪽은 2세트부터 3세트까지 연달아 실패했습니다. 횟수가 준 것은 쌓인 피로 때문으로 보입니다')).toBe(true);
    const alt = conclude({ ...lunge, failedSets: [fs({ setNo: 2, side: 'left' }), fs({ setNo: 3, side: 'right' })] });
    expect(alt.결론).not.toContain('연달아');
  });
});

describe('실패가 없을 때', () => {
  test('failedSets가 비었으면 실패 결론이 아니다', () => {
    expect(buildCoachFacts(curl({ failedSets: [] }), null).kind).toBe('first');
    expect(buildCoachFacts(curl({ failedSets: undefined, setsMetTarget: undefined }), before(curl())).kind).toBe('keepGoing');
  });
  test('반복 속도 저하가 걸려도 피로 결론을 내지 않는다', () => {
    const tired = pushup({ failedSets: undefined, setsMetTarget: undefined, checks: [per('depth', '덜 내려감', 'judge', 0, 9), setc('fatigue', '반복 속도 저하', 'info', 1.6, 1, '배')] });
    const f = buildCoachFacts(tired, before(pushup()));
    expect(f.kind).not.toBe('fatigue');
    expect(f.결론).not.toContain('피로');
  });
});
