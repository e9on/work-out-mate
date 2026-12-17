import { describe, expect, test } from 'vitest';
import { coachTargets, makeInputRows, parseReview, targetKey, type ExerciseDist } from '../src/coach/synth';
import { renderTemplate } from '../src/coach/template';
import { EXERCISES, type ExerciseId } from '../src/exercises/definitions';
import {
  coachUsesLlm, equipmentsOf, exerciseLabel, inV2CoachScope, isUnilateral, resolveEquipment, safetyNote, weightFieldLabel,
} from '../src/exercises/equipment';
import { resolveVariant, variantsOf } from '../src/exercises/variant';
import { listSpecs, specFor } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { formGuideFor, guideViews } from '../src/guide/guide';

/**
 * 리팩터링 1단계 고정 사진 시험. 정리 전 코드의 결과를 JSON으로 찍어 두고, 뒤 작업이 같은 결과를 내는지 본다.
 * 파일(test/fixtures/refactor/*.json)은 Task 1 뒤로 고치지 않는다.
 */
registerBuiltinSpecs();

const dir = (name: string) => `./fixtures/refactor/${name}.json`;
const toJson = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === 'function' ? '[fn]' : x), 1);

const IDS = Object.keys(EXERCISES) as ExerciseId[];
const combos: { ex: ExerciseId; eq: ReturnType<typeof equipmentsOf>[number]; variant: ReturnType<typeof variantsOf>[number] }[] = [];
for (const ex of IDS) for (const eq of equipmentsOf(ex)) for (const variant of variantsOf(ex, eq)) combos.push({ ex, eq, variant });
const key = (c: (typeof combos)[number]) => `${c.ex}/${c.eq}/${c.variant}`;

/** 손으로 정한 검토 결과: 스펙의 판정·안내 항목마다 기준값 근처의 고정 분위수. 난수·시각 없음. */
function fixedDists(): Record<string, ExerciseDist[]> {
  const out: Record<string, ExerciseDist[]> = {};
  for (const s of listSpecs()) {
    const checks = s.checks
      .filter((c) => c.tier !== 'info')
      .map((c, i) => {
        const raw = 'threshold' in c ? c.threshold : 'thresholdMs' in c ? c.thresholdMs : null;
        const base = typeof raw === 'number' && raw !== 0 ? raw : 100;
        const q = [base * 0.7, base, base * 1.4].sort((a, b) => a - b);
        return {
          id: c.id, label: c.label, judgedRate: 0.9, hitRate: [0, 0.2, 0.5][i % 3],
          values: { p10: q[0], p50: q[1], p90: q[2] },
        };
      });
    const d = parseReview({ exercise: s.id, nClips: 10, nUsed: 8, nReps: 40, checks });
    if (d) out[s.id] = [d];
  }
  return out;
}

describe('정리 전 결과 고정', () => {
  test('specs.json', async () => {
    const specs = listSpecs();
    const byCombo: Record<string, unknown> = {};
    for (const c of combos) byCombo[key(c)] = specFor(c.ex, c.eq, c.variant);
    await expect(toJson({ list: specs, byCombo })).toMatchFileSnapshot(dir('specs'));
  });

  test('guides.json', async () => {
    const out: Record<string, unknown> = {};
    for (const c of combos) out[key(c)] = { formGuide: formGuideFor(c.ex, c.eq, c.variant), views: guideViews(c.ex, c.eq, c.variant) };
    await expect(toJson(out)).toMatchFileSnapshot(dir('guides'));
  });

  test('labels.json', async () => {
    const out: Record<string, unknown> = {};
    for (const c of combos) {
      out[key(c)] = {
        exerciseLabel: exerciseLabel(c.ex, c.eq, c.variant),
        weightFieldLabel: weightFieldLabel(c.ex, c.eq),
        safetyNote: safetyNote(c.ex, c.eq),
        isUnilateral: isUnilateral(c.ex, c.eq, c.variant),
        inV2CoachScope: inV2CoachScope(c.ex, c.eq, c.variant),
        coachUsesLlm: coachUsesLlm(c.ex, c.eq, c.variant),
        resolveVariant: resolveVariant(c.ex, undefined, c.eq),
      };
    }
    const resolved: Record<string, unknown> = {};
    for (const ex of IDS) resolved[ex] = { w0: resolveEquipment(ex, undefined, 0), w60: resolveEquipment(ex, undefined, 60) };
    await expect(toJson({ combos: out, resolveEquipment: resolved })).toMatchFileSnapshot(dir('labels'));
  });

  test('coach-rows.json', async () => {
    const dists = fixedDists();
    const rows = makeInputRows({ specs: listSpecs(), dists, seed: 20261217, split: 'eval', perExercise: 6 });
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.exercise] = (counts[r.exercise] ?? 0) + 1;
    // 학습 길(inV2CoachScope)에 드는 운동은 모두 줄이 있어야 한다.
    for (const s of listSpecs()) {
      const inScope = equipmentsOf(s.id as ExerciseId).some((eq) => inV2CoachScope(s.id as ExerciseId, eq));
      if (inScope) expect(counts[s.id] ?? 0, `${s.id} 줄 수`).toBeGreaterThan(0);
    }
    const out = rows.map(({ pair, ...r }) => ({ ...r, pair, template: renderTemplate(r.facts) }));
    await expect(toJson({ counts, rows: out })).toMatchFileSnapshot(dir('coach-rows'));
  });
  test('coach-rows-targets.json', async () => {
    const targets = coachTargets('all');
    const rows = makeInputRows({ dists: fixedDists(), seed: 20261217, split: 'eval', targets: targets.map((target) => ({ target, n: 4 })) });
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.target!] = (counts[r.target!] ?? 0) + 1;
    for (const t of targets) expect(counts[targetKey(t)] ?? 0, `${targetKey(t)} 줄 수`).toBeGreaterThan(0);
    const out = rows.map(({ pair, ...r }) => ({ ...r, pair, template: renderTemplate(r.facts) }));
    await expect(toJson({ counts, rows: out })).toMatchFileSnapshot(dir('coach-rows-targets'));
  });
});
