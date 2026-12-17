import { describe, expect, expectTypeOf, test } from 'vitest';
import type { ExerciseId } from '../src/exercises/catalog';
import { CATALOG, EXERCISES, isExerciseId, type ExerciseEntry } from '../src/exercises/catalog';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { equipmentsOf, resolveEquipment, safetyNote, isUnilateral, weightFieldLabel } from '../src/exercises/equipment';
import { variantsOf } from '../src/exercises/variant';

registerBuiltinSpecs();

/** 순서 B: EXERCISES 키 순서(고정 사진 catalog-core.json의 exercisesKeys와 같다) */
const ORDER_B = [
  'squat', 'pushup', 'dumbbellBench', 'pullup', 'negative', 'deadHang', 'plank', 'lunge',
  'dumbbellFly', 'lateralRaise', 'dumbbellCurl', 'hammerCurl', 'romanianDeadlift', 'deadlift',
  'ropePushdown', 'latPulldown', 'tbarRow', 'shoulderPress', 'overheadPress', 'overheadTricepsExtension',
  'oneArmRow', 'bulgarianSplitSquat', 'hipThrust', 'invertedRow', 'inclineDumbbellPress', 'preacherCurl',
  'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge',
];

describe('운동 카탈로그', () => {
  test('CATALOG는 순서 A(listSpecs 순서)다', () => {
    expect(CATALOG.map((e) => e.id)).toEqual(listSpecs().map((s) => s.id));
  });

  test('EXERCISES 키는 순서 B다', () => {
    expect(Object.keys(EXERCISES)).toEqual(ORDER_B);
  });

  test('두 목록은 집합으로 같다', () => {
    expect([...CATALOG.map((e) => e.id)].sort()).toEqual([...Object.keys(EXERCISES)].sort());
  });

  test('id가 겹치지 않는다', () => {
    const ids = CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('tracker의 id는 항목 id·EXERCISES 키와 같다', () => {
    expect(CATALOG.every((e) => e.tracker.id === e.id)).toBe(true);
    for (const [k, def] of Object.entries(EXERCISES)) expect(def.id).toBe(k);
  });

  test('반복 운동 tracker에는 버티기 id가 없다(타입 검사, typecheck에서 확인)', () => {
    type Tracker = (typeof EXERCISES)[keyof typeof EXERCISES];
    type RepIds = Extract<Tracker, { kind: 'reps' }>['id'];
    type HoldIds = Extract<Tracker, { kind: 'hold' }>['id'];
    expectTypeOf<Extract<RepIds, 'deadHang' | 'plank' | 'sidePlank'>>().toBeNever();
    expectTypeOf<HoldIds>().toEqualTypeOf<'deadHang' | 'plank' | 'sidePlank'>();
  });

  test('객체 기본 속성 이름과 모르는 id는 운동 id가 아니다', () => {
    expect(isExerciseId('toString')).toBe(false);
    expect(isExerciseId('constructor')).toBe(false);
    expect(isExerciseId('x')).toBe(false);
  });

  test('판정 스펙 id와 항목 id가 같다', () => {
    for (const e of CATALOG) expect(e.spec.id).toBe(e.id);
  });

  test('스펙의 한쪽 운동 여부는 항목의 unilateralWith 유무와 같다', () => {
    for (const e of CATALOG) {
      expect(e.spec.unilateral).toBe((e as ExerciseEntry).unilateralWith !== undefined);
    }
  });

  test('스쿼트의 기본 도구는 바벨이고, 옛 기록은 무게로 해석한다', () => {
    expect(equipmentsOf('squat')[0]).toBe('barbell');
    expect(resolveEquipment('squat', undefined, undefined)).toBe('bodyweight');
    expect(resolveEquipment('squat', undefined, 60)).toBe('barbell');
  });

  test('방식이 있는 운동의 첫 방식이 기본이다', () => {
    expect(variantsOf('pushup')[0]).toBe('standard');
    expect(variantsOf('pullup')[0]).toBe('overhand');
  });

  test('모르는 운동 id도 옛 표처럼 던지지 않고 값을 낸다', () => {
    const x = 'unknownExercise' as ExerciseId;
    expect(equipmentsOf(x)).toBeUndefined();
    expect(safetyNote(x, 'barbell')).toBeNull();
    expect(isUnilateral(x, 'dumbbell')).toBe(false);
    expect(weightFieldLabel(x, 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel(x, 'bodyweight')).toBeNull();
  });
});
