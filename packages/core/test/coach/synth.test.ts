import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { COACH_EXERCISE_NAMES, coachExerciseLabel } from '../../src/coach/names';
import { equipmentsOf, resolveEquipment, weightFieldLabel } from '../../src/exercises/equipment';
import { coachUserMessage } from '../../src/coach/prompt';
import {
  KINDS, WEIGHT_RANGES, factsKey, synthWeightRange, weightRange, feasibleKinds, makeInputRows, makeInputs, mulberry32, parseReview, pickEvalCases,
  synthPair, synthSummaries, toEvalCase, type ExerciseDist,
} from '../../src/coach/train/synth';
import { renderTemplate } from '../../src/coach/template';
import type { ExerciseSummary } from '../../src/coach/types';
import type { ExerciseId } from '../../src/exercises/definitions';
import type { ExerciseSpec } from '../../src/form/spec';
import { listSpecs } from '../../src/form/spec';
import { registerBuiltinSpecs } from '../../src/form/specs';

registerBuiltinSpecs();
const SPECS: ExerciseSpec[] = listSpecs();
const spec = (id: string) => SPECS.find((s) => s.id === id)!;

/** 데이터셋 검토 결과 모양(review-*.json)의 작은 예. */
const PUSHUP_REVIEW = {
  exercise: 'pushup', nClips: 10, nUsed: 8, nReps: 40,
  checks: [
    { id: 'depth', label: '덜 내려감', judgedRate: 1, hitRate: 0.3, values: { p10: 60, p50: 90, p90: 120 } },
    { id: 'descent', label: '빠른 내림', judgedRate: 0.99, hitRate: 0.5, values: { p10: 260, p50: 530, p90: 1060 } },
    { id: 'knees', label: '무릎 대고 함', judgedRate: 1, hitRate: 0, values: { p10: 158, p50: 166, p90: 174 } },
    { id: 'fatigue', label: '반복 속도 저하', judgedRate: 0.6, hitRate: 0, values: { p10: 0.93, p50: 1.22, p90: 1.85 } },
  ],
};
const DISTS: Record<string, ExerciseDist[]> = { pushup: [parseReview(PUSHUP_REVIEW)!] };

describe('names', () => {
  test('스쿼트는 무게로 바벨·맨몸, 나머지는 이름 표', () => {
    expect(coachExerciseLabel('squat', resolveEquipment('squat', undefined, 60))).toBe('바벨 스쿼트');
    expect(coachExerciseLabel('squat', resolveEquipment('squat', undefined, undefined))).toBe('맨몸 스쿼트');
    expect(coachExerciseLabel('lunge', resolveEquipment('lunge', undefined, 10))).toBe(COACH_EXERCISE_NAMES.lunge);
    expect(Object.keys(COACH_EXERCISE_NAMES)).toHaveLength(32);
  });
  test('도구 칸 없는 옛 기록의 label은 옛 규칙(스쿼트만 무게로 바벨·맨몸, 나머지는 이름 표)과 같다', () => {
    for (const ex of Object.keys(COACH_EXERCISE_NAMES) as ExerciseId[]) {
      for (const w of [undefined, 20]) {
        const old = ex === 'squat' ? (w !== undefined ? '바벨 스쿼트' : '맨몸 스쿼트') : COACH_EXERCISE_NAMES[ex];
        expect(coachExerciseLabel(ex, resolveEquipment(ex, undefined, w))).toBe(old);
      }
    }
  });
  test('도구를 주면 도구 붙은 이름', () => {
    expect(coachExerciseLabel('romanianDeadlift', 'dumbbell')).toBe('덤벨 루마니안 데드리프트');
    expect(coachExerciseLabel('squat', 'dumbbell')).toBe('고블릿 스쿼트');
  });
});

describe('WEIGHT_RANGES — 운동·도구별 무게 범위(덤벨은 두 손 합)', () => {
  /** 2026-12-11 전 범위(한 손 기준으로 보이던 값). 운동 하나에 범위 하나였다. */
  const OLD: Partial<Record<ExerciseId, { min: number; max: number; step: number; optional?: number }>> = {
    squat: { min: 20, max: 140, step: 2.5, optional: 0.6 },
    lunge: { min: 4, max: 24, step: 2, optional: 0.4 },
    dumbbellBench: { min: 6, max: 40, step: 2 },
    dumbbellFly: { min: 4, max: 20, step: 2 },
    lateralRaise: { min: 2, max: 14, step: 1 },
    dumbbellCurl: { min: 4, max: 22, step: 2 },
    hammerCurl: { min: 4, max: 22, step: 2 },
    ropePushdown: { min: 10, max: 45, step: 2.5 },
    latPulldown: { min: 20, max: 90, step: 5 },
    tbarRow: { min: 10, max: 80, step: 5 },
    romanianDeadlift: { min: 30, max: 140, step: 5 },
    deadlift: { min: 40, max: 200, step: 5 },
  };
  /** T4 수정 1회차: 덤벨 두 개 합이 지나치게 무거운 운동의 최대(2배 범위에서 줄임). */
  const REALISTIC_MAX: Partial<Record<ExerciseId, { max: number }>> = {
    dumbbellFly: { max: 32 }, lateralRaise: { max: 20 }, dumbbellCurl: { max: 32 }, hammerCurl: { max: 36 },
    shoulderPress: { max: 44 }, overheadTricepsExtension: { max: 30 }, // 덤벨 숄더 프레스(두 개 합)·오버헤드 익스텐션(하나)
  };

  test('무거운 덤벨 운동의 학습 생성기 최대는 REALISTIC_MAX다(T4 수정 1회차)', () => {
    for (const [ex, { max }] of Object.entries(REALISTIC_MAX) as [ExerciseId, { max: number }][]) {
      expect(WEIGHT_RANGES[ex]?.dumbbell?.max, ex).toBe(max);
    }
  });
  const ALL = Object.keys(COACH_EXERCISE_NAMES) as ExerciseId[];

  test('학습 생성기는 기본 도구의 범위를 쓴다. 덤벨 두 개 운동은 옛 범위의 2배(min·max·step 모두, 무거운 넷은 최대를 줄임), 나머지는 그대로', () => {
    for (const ex of Object.keys(OLD) as ExerciseId[]) {
      const old = OLD[ex]!;
      const eq = equipmentsOf(ex)[0]!;
      // 런지의 기본 도구는 맨몸이지만, 도구 칸 없는 옛 기록의 무게는 덤벨 두 개 합으로 본다
      const twoDumbbells = (eq === 'dumbbell' && weightFieldLabel(ex, eq) === '덤벨 합계(kg)') || ex === 'lunge';
      const k = twoDumbbells ? 2 : 1;
      const want = { ...old, min: old.min * k, max: old.max * k, step: old.step * k, ...REALISTIC_MAX[ex] };
      expect(synthWeightRange(ex), ex).toEqual(want);
    }
  });

  test('무게가 없는 운동(맨몸 기본 운동)은 학습 생성기 범위가 없다', () => {
    for (const ex of ['pushup', 'pullup', 'negative', 'deadHang', 'plank'] as const) expect(synthWeightRange(ex)).toBeUndefined();
  });

  test('무게 칸이 있는 모든 운동·도구에 범위가 있고, 맨몸 도구(런지의 옛 기록 말고)에는 없다', () => {
    for (const ex of ALL) {
      for (const eq of equipmentsOf(ex)) {
        const r = weightRange(ex, eq);
        if (weightFieldLabel(ex, eq) === null && ex !== 'lunge') expect(r, `${ex} ${eq}`).toBeUndefined();
        if (weightFieldLabel(ex, eq) !== null) {
          expect(r, `${ex} ${eq}`).toBeDefined();
          expect(r!.min, `${ex} ${eq}`).toBeGreaterThan(0);
          expect(r!.max, `${ex} ${eq}`).toBeGreaterThan(r!.min + 4 * r!.step);
        }
      }
    }
    expect(WEIGHT_RANGES.hipThrust?.barbell).toBeDefined();
  });

  test('맨몸 작업 새 운동의 무게 범위: 인클라인 덤벨 프레스(두 개 합)·프리처 컬(하나)·카프 레이즈 덤벨(두 개 합)만 있다', () => {
    expect(WEIGHT_RANGES.inclineDumbbellPress).toEqual({ dumbbell: { min: 12, max: 72, step: 4 } });
    expect(WEIGHT_RANGES.preacherCurl).toEqual({ dumbbell: { min: 4, max: 20, step: 2 } });
    expect(WEIGHT_RANGES.calfRaise).toEqual({ dumbbell: { min: 8, max: 48, step: 4 } });
    for (const ex of ['invertedRow', 'hangingKneeRaise', 'sidePlank', 'nordicCurl', 'gluteBridge'] as const) expect(WEIGHT_RANGES[ex], ex).toBeUndefined();
  });

  test('덤벨 하나 운동(고블릿·오버헤드 트라이셉스·원암 로우·덤벨 힙 쓰러스트)은 두 개 운동보다 범위가 좁다', () => {
    for (const [ex, eq] of [['squat', 'dumbbell'], ['overheadTricepsExtension', 'dumbbell'], ['oneArmRow', 'dumbbell'], ['hipThrust', 'dumbbell']] as const) {
      expect(weightFieldLabel(ex, eq), ex).toBe('덤벨 무게(kg)');
      expect(weightRange(ex, eq)!.max, ex).toBeLessThanOrEqual(50);
    }
  });
});

describe('parseReview', () => {
  test('판정한 항목만 남기고, 쓴 클립이 없으면 null', () => {
    const d = parseReview(PUSHUP_REVIEW)!;
    expect(d.exercise).toBe('pushup');
    expect(Object.keys(d.checks).sort()).toEqual(['depth', 'descent', 'fatigue', 'knees']);
    expect(parseReview({ ...PUSHUP_REVIEW, nUsed: 0, checks: [] })).toBeNull();
    const noJudged = parseReview({ ...PUSHUP_REVIEW, checks: [{ id: 'fatigue', label: 'x', judgedRate: 0, hitRate: null, values: { p10: null, p50: null, p90: null } }] });
    expect(noJudged).toBeNull();
  });
});

describe('synthPair / synthSummaries', () => {
  test('가능한 kind마다 그 kind가 나오는 쌍을 만든다(등록된 운동 모두)', () => {
    for (const s of SPECS) {
      const rng = mulberry32(3);
      for (const kind of feasibleKinds(s)) {
        const p = synthPair(s, DISTS[s.id] ?? null, rng, kind);
        expect(p, `${s.id} ${kind}`).not.toBeNull();
        expect(buildCoachFacts(p!.today, p!.last).kind, `${s.id} ${kind}`).toBe(kind);
      }
    }
  });

  test('judge 항목이 없는 운동은 judgeWorse가 없고, 무게 없는 운동은 무게 결론이 없다', () => {
    expect(feasibleKinds(spec('deadlift'))).not.toContain('judgeWorse');
    expect(feasibleKinds(spec('squat'))).toContain('judgeWorse');
    expect(feasibleKinds(spec('pushup'))).not.toContain('weightUpOk');
    expect(feasibleKinds(spec('plank'))).not.toContain('fatigue');
    expect(feasibleKinds(spec('deadlift'))).toContain('weightUpWorse');
  });

  test('synthSummaries는 가능한 kind마다 쌍 하나, 같은 시드면 같다', () => {
    const a = synthSummaries(spec('dumbbellCurl'), null, mulberry32(9));
    const b = synthSummaries(spec('dumbbellCurl'), null, mulberry32(9));
    expect(a).toEqual(b);
    expect(a.map((p) => buildCoachFacts(p.today, p.last).kind).sort()).toEqual([...feasibleKinds(spec('dumbbellCurl'))].sort());
  });

  test('한쪽 운동은 sides가 있고 repsPerSet = 왼+오, 버티기는 heldSec과 무게 없음', () => {
    const rng = mulberry32(5);
    const curl = synthPair(spec('hammerCurl'), null, rng, 'keepGoing')!;
    const t = curl.today;
    expect(t.sides).toBeDefined();
    expect(t.repsPerSet).toEqual(t.sides!.left.map((l, i) => l + t.sides!.right[i]!));
    const plank = synthPair(spec('plank'), null, rng, 'allBetter')!;
    expect(plank.today.heldSec).not.toBeNull();
    expect(plank.today.weightKg).toBeNull();
    expect(plank.last!.weightKg).toBeNull();
  });

  test('지난번 세트는 오늘 근처(세트 수 ±1, 반복 ±2 안팎)', () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 30; i++) {
      const p = synthPair(spec('pushup'), null, rng, 'keepGoing')!;
      expect(Math.abs(p.today.repsPerSet.length - p.last!.repsPerSet.length)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.today.repsPerSet[0]! - p.last!.repsPerSet[0]!)).toBeLessThanOrEqual(2);
    }
  });
});

describe('makeInputs', () => {
  const train = makeInputs({ specs: SPECS, dists: DISTS, seed: 7, total: 700, split: 'train' });
  const evalRows = makeInputs({
    specs: SPECS, dists: DISTS, seed: 8, perExercise: 10, split: 'eval', exclude: new Set(train.map((r) => factsKey(r.facts))),
  });

  test('같은 시드면 같은 결과', () => {
    const again = makeInputs({ specs: SPECS, dists: DISTS, seed: 7, total: 700, split: 'train' });
    expect(again).toEqual(train);
  });

  test('줄 형식: user = coachUserMessage(facts), source는 dataset|synthetic', () => {
    for (const r of train.slice(0, 50)) {
      expect(r.user).toBe(coachUserMessage(r.facts));
      expect(r.kind).toBe(r.facts.kind);
      expect(r.mustTerms).toEqual(r.facts.mustTerms);
      expect(r.forbidden).toEqual(r.facts.forbidden);
      expect(['dataset', 'synthetic']).toContain(r.source);
    }
    expect(train.some((r) => r.exercise === 'pushup' && r.source === 'dataset')).toBe(true);
    expect(train.filter((r) => r.exercise !== 'pushup').every((r) => r.source === 'synthetic')).toBe(true);
  });

  test('개수와 운동별 비율 상한 9%, kind 10개 모두', () => {
    expect(train.length).toBeGreaterThanOrEqual(690);
    const byEx = new Map<string, number>();
    for (const r of train) byEx.set(r.exercise, (byEx.get(r.exercise) ?? 0) + 1);
    expect(byEx.size).toBe(17);
    for (const n of byEx.values()) expect(n / train.length).toBeLessThanOrEqual(0.09);
    expect(new Set(train.map((r) => r.kind))).toEqual(new Set(KINDS));
  });

  test('kind가 고르다(가장 많은 kind ≤ 가장 적은 kind × 1.5)', () => {
    const byKind = new Map<string, number>();
    for (const r of train) byKind.set(r.kind, (byKind.get(r.kind) ?? 0) + 1);
    const ns = [...byKind.values()];
    expect(Math.max(...ns)).toBeLessThanOrEqual(Math.min(...ns) * 1.5);
  });

  test('운동 안에서도 한 kind가 몰리지 않는다(그 운동 평균의 2배 이하)', () => {
    for (const s of SPECS) {
      const rows = train.filter((r) => r.exercise === s.id);
      const avg = rows.length / feasibleKinds(s).length;
      for (const k of KINDS) {
        expect(rows.filter((r) => r.kind === k).length, `${s.id} ${k}`).toBeLessThanOrEqual(Math.ceil(avg * 2));
      }
    }
  });

  test('좋아지는 방향이 반대인 항목(빠른 내림·버틴 시간)도 들어간다', () => {
    // T2: 스쿼트 빠른 내림은 코치 입력에서 '평균 내려가는 시간', 버티기 세트 칸은 'N세트 버틴 시간 …'
    expect(train.some((r) => r.facts['나빠진 점'].some((s) => s.includes('평균 내려가는 시간')))).toBe(true);
    expect(train.some((r) => r.facts.오늘['세트']?.includes('버틴 시간'))).toBe(true);
  });

  test('평가는 운동당 10개이고, 날짜를 뺀 오늘·지난번이 학습과 같은 평가 입력이 없다(학습 안에서도 중복 없음)', () => {
    expect(evalRows).toHaveLength(170);
    const tr = new Set(train.map((r) => factsKey(r.facts)));
    for (const r of evalRows) expect(tr.has(factsKey(r.facts))).toBe(false);
    expect(new Set(evalRows.map((r) => r.id)).size).toBe(170);
    expect(tr.size).toBe(train.length);
  });

  test('factsKey는 날짜만 다른 입력을 같다고 본다', () => {
    const f = train[0]!.facts;
    const moved = { ...f, 오늘: { ...f.오늘, 날짜: '01/01' }, 지난번: f.지난번 ? { ...f.지난번, 날짜: '01/01' } : null };
    expect(factsKey(moved)).toBe(factsKey(f));
  });

  test('모든 출력의 renderTemplate이 checkAnswer를 통과한다', () => {
    for (const r of [...train, ...evalRows]) {
      const text = renderTemplate(r.facts);
      const res = checkAnswer(r.facts, text);
      expect({ id: r.id, reasons: res.reasons, text }).toEqual({ id: r.id, reasons: [], text });
    }
  });

  test('평가 세트 20개: kind 10개 모두, 운동 다양, run_eval 필드(id·input·must·forbidden)', () => {
    const cases = pickEvalCases(evalRows, 20).map(toEvalCase);
    expect(cases).toHaveLength(20);
    expect(new Set(cases.map((c) => c.kind))).toEqual(new Set(KINDS));
    expect(new Set(cases.map((c) => c.exercise)).size).toBeGreaterThanOrEqual(15);
    for (const c of cases) {
      expect(Object.keys(c.input)).toEqual(['운동', '오늘', '지난번', '좋아진 점', '나빠진 점', '결론', '근거']);
      expect(Array.isArray(c.must) && Array.isArray(c.forbidden)).toBe(true);
    }
  });
});

// ---- 불변식(검토 반영): 생성한 모든 줄의 요약이 앞뒤가 맞는다 ----
const sumReps = (s: ExerciseSummary) => s.repsPerSet.reduce((a, b) => a + b, 0);

function checkSummary(s: ExerciseSummary, where: string) {
  const total = sumReps(s);
  const un = s.unjudged?.count ?? 0;
  expect(s.unjudged?.total, where).toBe(total);
  for (const c of s.checks) {
    expect(c.judged, `${where} ${c.id} judged ≤ 남은 반복`).toBeLessThanOrEqual(total - un);
    expect(c.judged, `${where} ${c.id}`).toBeGreaterThanOrEqual(0);
    if (c.kind === 'perRep') expect(c.hit, `${where} ${c.id} hit ≤ judged`).toBeLessThanOrEqual(c.judged);
    if (c.judged === 0) expect(c.value, `${where} ${c.id} 판정 0이면 값 없음`).toBeNull();
  }
  if (un === total) {
    for (const c of s.checks) {
      expect(c.judged, `${where} ${c.id} 다 못 판정`).toBe(0);
      expect(c.value, `${where} ${c.id} 다 못 판정`).toBeNull();
    }
  }
  const w = synthWeightRange(s.exercise as ExerciseId);
  if (s.weightKg !== null) expect(s.weightKg, `${where} 무게 상한`).toBeLessThanOrEqual(w!.max);
  if (s.weightKg !== null) expect(s.weightKg, `${where} 무게 하한`).toBeGreaterThanOrEqual(w!.min);
}

describe('불변식: 생성한 모든 줄', () => {
  const opts = { specs: SPECS, dists: DISTS };
  const rows = [
    ...makeInputRows({ ...opts, seed: 7, total: 700, split: 'train' }),
    ...makeInputRows({ ...opts, seed: 21, perExercise: 10, split: 'eval' }),
  ];

  test('판정 수 ≤ 세트 반복 합 − 판정 못 함, hit ≤ judged, 다 못 판정하면 항목 값 없음', () => {
    for (const r of rows) {
      checkSummary(r.pair.today, `${r.id} 오늘`);
      if (r.pair.last) checkSummary(r.pair.last, `${r.id} 지난번`);
    }
  });

  test('다 못 판정한 세트는 기록에 판정 항목·세트 값이 없다(0회 중 0회 없음)', () => {
    for (const r of rows) {
      for (const rec of [r.facts.오늘, r.facts.지난번]) {
        if (!rec) continue;
        for (const v of Object.values(rec)) expect(v, r.id).not.toMatch(/^0회 중/);
      }
    }
  });

  test('T2(E3): 반복 수가 크게 다른 keepGoing도 만들고, 그때는 "지난번과 비슷하게"라고 하지 않는다', () => {
    let differ = 0;
    for (const r of rows) {
      if (r.kind !== 'keepGoing' || r.pair.today.heldSec !== null) continue;
      const t = sumReps(r.pair.today);
      const l = sumReps(r.pair.last!);
      if (l > 0 && Math.abs(t - l) / l > 0.2 + 1e-9) {
        differ++;
        expect(r.facts.결론, r.id).not.toContain('지난번과 비슷하게');
      }
    }
    expect(differ).toBeGreaterThan(0);
  });

  test('T2(E2): 1세트 3~6회 기록도 들어간다', () => {
    expect(rows.some((r) => r.pair.today.heldSec === null && r.pair.today.repsPerSet.length === 1 && sumReps(r.pair.today) <= 12)).toBe(true);
  });

  test('weightUpOk·keepGoing·allBetter·fatigue는 오늘 문턱을 넘게 걸린 judge·guide 항목이 없다(넘으면 stillHit)', () => {
    const picked = rows.filter((r) => ['weightUpOk', 'keepGoing', 'allBetter', 'fatigue'].includes(r.kind));
    expect(picked.some((r) => r.kind === 'weightUpOk')).toBe(true);
    expect(picked.length).toBeGreaterThan(0);
    for (const r of picked) {
      const hold = r.pair.today.heldSec !== null;
      // T2(A8): 반복 운동의 반복별 항목은 1회까지 남아도 된다(문턱은 2회 이상·20% 이상)
      const hit = r.pair.today.checks.filter((c) => c.tier !== 'info' && c.hit > (c.kind === 'perRep' && !hold ? 1 : 0) && (c.kind === 'set' || c.judged > 0));
      expect(hit.map((c) => c.id), r.id).toEqual([]);
    }
    // 같은 결론이라도 지난번에는 걸린 항목이 있는 사례(좋아짐)는 남아 있다.
    expect(rows.some((r) => r.kind === 'allBetter' && r.pair.last!.checks.some((c) => c.tier !== 'info' && c.hit > 0))).toBe(true);
  });

  test('수정 1회차: 오늘 걸린 판정·안내 항목이 남은 줄은 결론에 자세 칭찬("같은 자세"·"지금 자세를"·"자세를 지키")이 없다', () => {
    let n = 0;
    for (const r of rows) {
      if (!r.pair.today.checks.some((c) => c.tier !== 'info' && c.judged > 0 && c.hit > 0)) continue;
      n++;
      for (const w of ['같은 자세', '지금 자세를', '자세를 지키']) expect(r.facts.결론, `${r.id} ${w}`).not.toContain(w);
    }
    expect(n).toBeGreaterThan(0);
  });

  test('버티기: allBetter·fatigue는 오늘 버틴 시간 ≥ 지난번이고, 버틴 시간이 줄어든 사례도 만든다', () => {
    const holds = rows.filter((r) => r.pair.today.heldSec !== null && r.pair.last);
    const noDrop = holds.filter((x) => x.kind === 'allBetter' || x.kind === 'fatigue');
    expect(noDrop.length).toBeGreaterThan(0);
    for (const r of noDrop) {
      expect(r.pair.today.heldSec!, r.id).toBeGreaterThanOrEqual(r.pair.last!.heldSec!);
    }
    expect(holds.some((r) => r.facts['나빠진 점'].some((x) => x.startsWith('버틴 시간')))).toBe(true);
    // 버틴 시간이 결론인 사례(지난번 버틴 시간을 목표로)가 학습에 충분히 있다(T2: 2세트 이상은 "버틴 시간 합 N초를 채워 보시길")
    expect(rows.filter((r) => /초를 (버텨|채워) 보시길|초를 채우는 데/.test(r.facts.결론)).length).toBeGreaterThanOrEqual(5);
    expect(holds.some((r) => r.facts['좋아진 점'].some((x) => x.startsWith('버틴 시간')))).toBe(true);
  });
});
