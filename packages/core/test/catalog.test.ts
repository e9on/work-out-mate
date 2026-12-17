import { describe, expect, expectTypeOf, test } from 'vitest';
import { CATALOG, EXERCISES, isExerciseId } from '../src/exercises/catalog';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';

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
});
