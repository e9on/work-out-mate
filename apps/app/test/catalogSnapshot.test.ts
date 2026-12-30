import { describe, expect, test } from 'vitest';
import { equipmentsOf, registerBuiltinSpecs, variantsOf, type ExerciseId, type RoutineExercise } from '@wom/core';
import { CHECK_ADVICE, EQUIPMENT_ADVICE } from '../src/domain/checkAdvice';
import { limbOf, shootViews, sideFacing } from '../src/domain/phrases';
import { EXERCISE_IDS, EXERCISE_NAMES } from '../src/domain/validate';
import { HOLD_FIGURES, hasFigure } from '../src/figures/exerciseFigures';
import { EXTRA_EQUIPMENT, NO_MUSCLE_MAP, guideImagesFor } from '../src/guide/guideImages';
import { BENCH_MAP, EXTRA_CHECKS, LOW_CAMERA, barChecks, floorChecks, isBarExercise } from '../src/screens/Placement';
import { LYING, postureOf } from '../src/screens/PlacementMap';

/**
 * 리팩터링 2단계 고정 사진 시험(앱). 운동 표를 카탈로그로 옮기기 전의 결과를 JSON으로 찍어 두고,
 * 뒤 작업이 같은 결과를 내는지 본다. 파일(test/fixtures/refactor/catalog-app.json)은 Task 1 뒤로 고치지 않는다.
 *
 * 객체 키는 모든 깊이에서 정렬해 찍는다(순서 예외 없음). 배열은 순서 그대로, Set은 넣은 순서의 배열이다.
 * 목록 순서(EXERCISE_IDS)는 배열이라 그대로 남는다.
 */
registerBuiltinSpecs();

/** 함수는 '[fn]', Set은 배열, 객체는 키 정렬로 바꾼 값 */
function norm(v: unknown): unknown {
  if (typeof v === 'function') return '[fn]';
  if (v instanceof Set) return [...v].map(norm);
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) out[k] = norm((v as Record<string, unknown>)[k]);
    return out;
  }
  return v;
}

const IDS = EXERCISE_IDS;

/**
 * 사진 이름표는 2026-12-30에 동작대로 바꿨다(guideImages FRAME_LABELS, 시험은 guideImages.test). 고정 파일은 고치지 않으므로
 * 여기서는 두 장짜리 이름표를 예전 위치 이름(시작·끝)으로 돌려 찍는다. 사진 경로·장 수는 그대로 비교한다.
 */
function guideImagesSnap(...args: Parameters<typeof guideImagesFor>) {
  const g = guideImagesFor(...args);
  const old = ['시작 자세', '끝 자세'];
  return { ...g, frames: g.frames.map((f, i) => (g.frames.length === 2 ? { ...f, label: old[i]! } : f)) };
}

describe('2단계 정리 전 결과 고정(앱)', () => {
  test('catalog-app.json', async () => {
    const perExercise: Record<string, unknown> = {};
    for (const id of IDS as ExerciseId[]) {
      const bar = isBarExercise(id);
      const guideImages: Record<string, unknown> = { '(도구 없음)': guideImagesSnap(id) };
      const combos: Record<string, unknown> = {};
      for (const eq of equipmentsOf(id)) {
        guideImages[eq] = guideImagesSnap(id, eq);
        for (const variant of variantsOf(id, eq)) {
          const item: RoutineExercise = { exercise: id, equipment: eq, variant, sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 };
          combos[`${eq}/${variant}`] = {
            shootViews: shootViews(id, eq, variant),
            floorChecks: floorChecks(item),
            barChecks: barChecks(item),
          };
        }
      }
      perExercise[id] = {
        isBarExercise: bar,
        postureOf: { actual: postureOf(id, bar), bar: postureOf(id, true), notBar: postureOf(id, false) },
        limbOf: limbOf(id),
        hasFigure: hasFigure(id),
        sideFacing: { left: sideFacing(id, '왼쪽'), right: sideFacing(id, '오른쪽') },
        guideImagesFor: guideImages,
        checks: combos,
      };
    }
    const out = {
      EXERCISE_NAMES, EXERCISE_IDS, CHECK_ADVICE, EQUIPMENT_ADVICE, LOW_CAMERA, EXTRA_CHECKS, BENCH_MAP, LYING,
      EXTRA_EQUIPMENT, NO_MUSCLE_MAP, HOLD_FIGURES, perExercise,
    };
    const body = JSON.stringify(norm({ ...out, EXERCISE_IDS: undefined }), null, 1);
    // EXERCISE_IDS는 순서가 뜻을 가지므로 배열 그대로 따로 더한다.
    const full = JSON.stringify({ ...JSON.parse(body), EXERCISE_IDS: [...EXERCISE_IDS] }, null, 1);
    await expect(full).toMatchFileSnapshot('./fixtures/refactor/catalog-app.json');
  });
});
