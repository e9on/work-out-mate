import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { COACH_EXERCISE_NAMES, coachExerciseLabel } from '../../src/coach/names';
import { coachUserMessage } from '../../src/coach/prompt';
import {
  KINDS, feasibleKinds, makeInputs, mulberry32, parseReview, pickEvalCases, synthPair, synthSummaries, toEvalCase,
  type ExerciseDist,
} from '../../src/coach/synth';
import { renderTemplate } from '../../src/coach/template';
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
    expect(coachExerciseLabel('squat', 60)).toBe('바벨 스쿼트');
    expect(coachExerciseLabel('squat', null)).toBe('맨몸 스쿼트');
    expect(coachExerciseLabel('lunge', 10)).toBe(COACH_EXERCISE_NAMES.lunge);
    expect(Object.keys(COACH_EXERCISE_NAMES)).toHaveLength(17);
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
  test('가능한 kind마다 그 kind가 나오는 쌍을 만든다(17개 운동)', () => {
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
    specs: SPECS, dists: DISTS, seed: 8, perExercise: 10, split: 'eval', exclude: new Set(train.map((r) => r.user)),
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
    expect(train.some((r) => r.facts['나빠진 점'].some((s) => s.includes('빠른 내림')))).toBe(true);
    expect(train.some((r) => r.facts.오늘['세트']?.startsWith('버틴 시간'))).toBe(true);
  });

  test('평가는 운동당 10개이고 학습과 겹치는 facts가 없다', () => {
    expect(evalRows).toHaveLength(170);
    const tr = new Set(train.map((r) => r.user));
    for (const r of evalRows) expect(tr.has(r.user)).toBe(false);
    expect(new Set(evalRows.map((r) => r.id)).size).toBe(170);
    expect(new Set(train.map((r) => r.user)).size).toBe(train.length);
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
