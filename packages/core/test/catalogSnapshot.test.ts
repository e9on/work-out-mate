import { describe, expect, test } from 'vitest';
import { BAR_EXERCISES, LOW_CAMERA } from '../src/coach/buildFacts';
import { EVIDENCE, EVIDENCE_BY_CHECK, EVIDENCE_BY_CHECK_EQUIPMENT, EVIDENCE_BY_CHECK_SOURCES, EVIDENCE_BY_VARIANT, EVIDENCE_BY_VARIANT_SOURCES, EVIDENCE_NO_CHECK, EVIDENCE_NO_CHECK_SOURCES, EVIDENCE_SOURCES } from '../src/coach/evidence';
import { COACH_NAMES, ITEM_ACTIONS } from '../src/coach/items';
import { COACH_EXERCISE_NAMES } from '../src/coach/names';
import { REPS, WEIGHT_RANGES, coachTargets } from '../src/coach/train/synth';
import { EXTRA_EVIDENCE } from '../src/coach/template';
import { EXERCISE_NAME_KEYS, EXERCISE_VOCAB } from '../src/coach/vocab';
import { EXERCISES, exerciseDefFor, type ExerciseId } from '../src/exercises/definitions';
import { equipmentsOf, resolveEquipment } from '../src/exercises/equipment';
import { isAlternatingTracker, variantsOf } from '../src/exercises/variant';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { FORM_GUIDES } from '../src/guide/data';
import { GUIDE_GAPS } from '../src/guide/gaps';
import { EXERCISE_MUSCLES, MUSCLE_GAPS } from '../src/guide/muscles';

/**
 * 리팩터링 2단계 고정 사진 시험(core). 운동 표를 카탈로그로 옮기기 전의 결과를 JSON으로 찍어 두고,
 * 뒤 작업이 같은 결과를 내는지 본다. 파일(test/fixtures/refactor/catalog-core.json)은 Task 1 뒤로 고치지 않는다.
 *
 * 객체 키는 모든 깊이에서 정렬해 찍는다. 순서가 뜻을 갖는 세 곳(EXERCISES 맨 위, EXERCISE_VOCAB 맨 위,
 * EVIDENCE_BY_CHECK[운동] 안)만 키 순서를 그대로 찍는다. 배열은 언제나 순서 그대로, Set은 넣은 순서의 배열이다.
 */
registerBuiltinSpecs();

type KeepOrder = (path: string[]) => boolean;

/** 함수는 '[fn]', Set은 배열, 객체는 키 정렬(keep이 참인 자리만 원래 순서)로 바꾼 값 */
function norm(v: unknown, keep: KeepOrder, path: string[] = []): unknown {
  if (typeof v === 'function') return '[fn]';
  if (v instanceof Set) return [...v].map((x) => norm(x, keep, path));
  if (Array.isArray(v)) return v.map((x) => norm(x, keep, path));
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (!keep(path)) keys.sort();
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = norm((v as Record<string, unknown>)[k], keep, [...path, k]);
    return out;
  }
  return v;
}

const sorted: KeepOrder = () => false;
const topOrder: KeepOrder = (p) => p.length === 0;
const evidenceOrder: KeepOrder = (p) => p.length === 1;

const IDS = Object.keys(EXERCISES) as ExerciseId[];

describe('2단계 정리 전 결과 고정(core)', () => {
  test('catalog-core.json', async () => {
    const variantsAll = (id: ExerciseId) => {
      const set = new Set<string | undefined>([undefined]);
      for (const eq of equipmentsOf(id)) for (const v of variantsOf(id, eq)) set.add(v);
      return [...set] as (ReturnType<typeof variantsOf>[number] | undefined)[];
    };
    const defs: Record<string, unknown> = {};
    const alternating: Record<string, unknown> = {};
    for (const id of IDS) {
      const d: Record<string, unknown> = {};
      const a: Record<string, unknown> = {};
      for (const v of variantsAll(id)) {
        d[v ?? '(없음)'] = exerciseDefFor(id, v);
        a[v ?? '(없음)'] = isAlternatingTracker(id, v);
      }
      defs[id] = d;
      alternating[id] = a;
    }
    const resolved: Record<string, unknown> = {};
    for (const id of IDS) resolved[id] = resolveEquipment(id, undefined, undefined);

    const out = {
      // 반복 세기 쪽
      EXERCISES: norm(EXERCISES, topOrder),
      exercisesKeys: Object.keys(EXERCISES),
      listSpecsIds: listSpecs().map((s) => s.id),
      exerciseDefFor: norm(defs, sorted),
      isAlternatingTracker: norm(alternating, sorted),
      resolveEquipment: norm(resolved, sorted),
      // 안내 쪽
      FORM_GUIDES: norm(FORM_GUIDES, sorted),
      EXERCISE_MUSCLES: norm(EXERCISE_MUSCLES, sorted),
      MUSCLE_GAPS: norm(MUSCLE_GAPS, sorted),
      GUIDE_GAPS: norm(GUIDE_GAPS, sorted),
      // 코치 쪽
      COACH_EXERCISE_NAMES: norm(COACH_EXERCISE_NAMES, sorted),
      EXERCISE_VOCAB: norm(EXERCISE_VOCAB, topOrder),
      EXERCISE_NAME_KEYS: norm(EXERCISE_NAME_KEYS, sorted),
      EVIDENCE: norm(EVIDENCE, sorted),
      EVIDENCE_SOURCES: norm(EVIDENCE_SOURCES, sorted),
      EVIDENCE_BY_CHECK: norm(EVIDENCE_BY_CHECK, evidenceOrder),
      EVIDENCE_BY_CHECK_SOURCES: norm(EVIDENCE_BY_CHECK_SOURCES, sorted),
      EVIDENCE_NO_CHECK: norm(EVIDENCE_NO_CHECK, sorted),
      EVIDENCE_NO_CHECK_SOURCES: norm(EVIDENCE_NO_CHECK_SOURCES, sorted),
      EVIDENCE_BY_VARIANT: norm(EVIDENCE_BY_VARIANT, sorted),
      EVIDENCE_BY_VARIANT_SOURCES: norm(EVIDENCE_BY_VARIANT_SOURCES, sorted),
      EVIDENCE_BY_CHECK_EQUIPMENT: norm(EVIDENCE_BY_CHECK_EQUIPMENT, sorted),
      ITEM_ACTIONS: norm(ITEM_ACTIONS, sorted),
      COACH_NAMES: norm(COACH_NAMES, sorted),
      WEIGHT_RANGES: norm(WEIGHT_RANGES, sorted),
      REPS: norm(REPS, sorted),
      EXTRA_EVIDENCE: norm(EXTRA_EVIDENCE, sorted),
      BAR_EXERCISES: norm(BAR_EXERCISES, sorted),
      LOW_CAMERA: norm(LOW_CAMERA, sorted),
      coachTargetsAll: coachTargets('all'),
    };
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./fixtures/refactor/catalog-core.json');
  });
});
