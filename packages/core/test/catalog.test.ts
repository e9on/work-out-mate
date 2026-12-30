import { describe, expect, expectTypeOf, test } from 'vitest';
import { BODY_PARTS, BODY_PART_LABELS, CATALOG, EXERCISES, isExerciseId, type ExerciseEntry, type ExerciseId } from '../src/exercises/catalog';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { equipmentsOf, resolveEquipment, safetyNote, isUnilateral, weightFieldLabel } from '../src/exercises/equipment';
import { variantsOf } from '../src/exercises/variant';
import { skipsFailureAdvice } from '../src/coach/buildFacts';
import { EVIDENCE_BY_CHECK, EVIDENCE_BY_CHECK_SOURCES, EVIDENCE_NO_CHECK } from '../src/coach/evidence';
import { EXERCISE_NAME_KEYS } from '../src/coach/vocab';
import { ITEM_ACTIONS } from '../src/coach/items';

registerBuiltinSpecs();

/** 근거가 없는 판정 항목(info 제외) 24개. 순서는 CATALOG·스펙 항목 순서다 */
const NO_EVIDENCE = [
  'squat.descent',
  'pushup.descent',
  'dumbbellBench.lockout',
  'dumbbellBench.symmetry',
  'pullup.lowering',
  'pullup.symmetry',
  'deadHang.sway',
  'dumbbellFly.symmetry',
  'lateralRaise.symmetry',
  'dumbbellCurl.topFlexion',
  'dumbbellCurl.torsoSwing',
  'dumbbellCurl.descent',
  'hammerCurl.topFlexion',
  'hammerCurl.upperArmDrift',
  'hammerCurl.torsoSwing',
  'hammerCurl.descent',
  'ropePushdown.torsoSwing',
  'latPulldown.torsoSwing',
  'tbarRow.pullHeight',
  'romanianDeadlift.lockout',
  'deadlift.lockout',
  'overheadPress.descent',
  'inclineDumbbellPress.descent',
  'oneArmLatPulldown.torsoSwing',
];

/** 순서 B: EXERCISES 키 순서(고정 사진 catalog-core.json의 exercisesKeys와 같다) */
const ORDER_B = [
  'squat', 'pushup', 'dumbbellBench', 'pullup', 'negative', 'deadHang', 'plank', 'lunge',
  'dumbbellFly', 'lateralRaise', 'dumbbellCurl', 'hammerCurl', 'romanianDeadlift', 'deadlift',
  'ropePushdown', 'latPulldown', 'tbarRow', 'shoulderPress', 'overheadPress', 'overheadTricepsExtension',
  'oneArmRow', 'bulgarianSplitSquat', 'hipThrust', 'invertedRow', 'inclineDumbbellPress', 'preacherCurl',
  'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge', 'oneArmLatPulldown',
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

describe('운동 카탈로그 — 코치 표(Task 7)', () => {
  test('실패 지점 권유를 끄는 운동·도구는 nordicCurl·overheadTricepsExtension 전부와 dumbbellBench+barbell·squat+barbell뿐이다', () => {
    const skipped: string[] = [];
    for (const e of CATALOG) for (const eq of equipmentsOf(e.id)) if (skipsFailureAdvice(e.id, eq)) skipped.push(`${e.id}+${eq}`);
    const whole = CATALOG.map((e) => e.id).filter((id) => equipmentsOf(id).every((eq) => skipsFailureAdvice(id, eq)));
    expect(whole).toEqual(['overheadTricepsExtension', 'nordicCurl']);
    expect(skipped.filter((s) => !whole.some((id) => s.startsWith(`${id}+`)))).toEqual(['squat+barbell', 'dumbbellBench+barbell']);
    expect(skipsFailureAdvice('dumbbellBench', 'dumbbell')).toBe(false);
    expect(skipsFailureAdvice('squat', 'dumbbell')).toBe(false);
  });

  test('EXERCISE_NAME_KEYS에 모든 운동 id가 한 번 이상 나온다', () => {
    const named = new Set(EXERCISE_NAME_KEYS.map(([id]) => id));
    for (const e of CATALOG) expect(named.has(e.id), e.id).toBe(true);
    expect(EXERCISE_NAME_KEYS).toHaveLength(35);
  });

  test('EVIDENCE_BY_CHECK과 EVIDENCE_BY_CHECK_SOURCES의 키가 같다', () => {
    expect(Object.keys(EVIDENCE_BY_CHECK_SOURCES)).toEqual(Object.keys(EVIDENCE_BY_CHECK));
    for (const ex of Object.keys(EVIDENCE_BY_CHECK) as ExerciseId[]) {
      expect(Object.keys(EVIDENCE_BY_CHECK_SOURCES[ex]), ex).toEqual(Object.keys(EVIDENCE_BY_CHECK[ex]));
    }
  });
});

describe('운동 카탈로그 — 새 운동 빠뜨림 검사(Task 9)', () => {
  // 사진 파일·근육 지도 파일이 실제로 있는지는 apps/app/test/guideImages.test.ts가 이미 확인한다(이미 있음).
  test('모든 판정·안내 항목(info 제외) id에 코치 할 일 말(ITEM_ACTIONS)이 있다(운동 키 또는 공통 키)', () => {
    const missing: string[] = [];
    for (const e of CATALOG) {
      for (const c of e.spec.checks.filter((k) => k.tier !== 'info')) {
        if (!ITEM_ACTIONS[`${e.id}.${c.id}`] && !ITEM_ACTIONS[c.id]) missing.push(`${e.id}.${c.id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  // 근거는 항목마다 꼭 있어야 하지 않다(evidence.ts: 근거가 없는 항목은 비워 둔다). 그래서 운동마다 하나 이상 있는지와
  // 적어 둔 항목 id가 실제 판정 항목인지(오타)를 확인한다.
  test('운동마다 근거가 하나 이상 있고(항목이 0개면 noCheck), 근거의 항목 id는 실제 판정 항목이다', () => {
    const bad: string[] = [];
    for (const e of CATALOG) {
      const ids = new Set(e.spec.checks.map((c) => c.id));
      const keys = Object.keys(EVIDENCE_BY_CHECK[e.id as ExerciseId] ?? {});
      if (e.spec.checks.length === 0) {
        if (!EVIDENCE_NO_CHECK[e.id as ExerciseId]) bad.push(`${e.id}: 항목이 없는데 noCheck도 없다`);
      } else if (keys.length === 0) {
        bad.push(`${e.id}: 근거가 하나도 없다`);
      }
      for (const k of keys) if (!ids.has(k)) bad.push(`${e.id}: 근거 키 ${k}가 판정 항목이 아니다`);
    }
    expect(bad).toEqual([]);
  });

  test('guide 문장의 checks는 그 운동 판정 스펙의 항목 id 안에 있다', () => {
    const bad: string[] = [];
    for (const e of CATALOG) {
      const ids = new Set(e.spec.checks.map((c) => c.id));
      for (const sec of ['setup', 'movement', 'mistakes'] as const) {
        for (const line of e.guide[sec]) for (const id of line.checks) if (!ids.has(id)) bad.push(`${e.id}.${sec}: ${id}`);
      }
    }
    expect(bad).toEqual([]);
  });

  // 키 오타 검사: 이 칸들의 키는 그냥 글자라 타입이 막지 못하므로, 그 운동 판정 스펙의 항목 id 안에 있는지 본다.
  test('coach.itemActions·coach.itemNames·advice.byCheck·coach.evidence.byCheck의 키는 그 운동 판정 항목 id 안에 있다', () => {
    const bad: string[] = [];
    for (const e of CATALOG) {
      const ids = new Set(e.spec.checks.map((c) => c.id));
      const entry = e as ExerciseEntry;
      const cells: Record<string, object | undefined> = {
        'coach.itemActions': entry.coach.itemActions,
        'coach.itemNames': entry.coach.itemNames,
        'advice.byCheck': entry.advice?.byCheck,
        'coach.evidence.byCheck': entry.coach.evidence.byCheck,
      };
      for (const [cell, obj] of Object.entries(cells)) for (const k of Object.keys(obj ?? {})) if (!ids.has(k)) bad.push(`${e.id} ${cell}: ${k}`);
    }
    expect(bad).toEqual([]);
  });

  // 근거(coach.evidence.byCheck)가 없는 판정 항목(info 제외) 목록. 새 항목이 근거 없이 들어오면 여기에 올리지 않는 한 실패한다.
  test('근거가 없는 판정 항목(info 제외)은 아래 목록과 같다', () => {
    const noEvidence: string[] = [];
    for (const e of CATALOG) {
      const has = new Set(Object.keys((e as ExerciseEntry).coach.evidence.byCheck));
      for (const c of e.spec.checks.filter((k) => k.tier !== 'info')) if (!has.has(c.id)) noEvidence.push(`${e.id}.${c.id}`);
    }
    expect(noEvidence).toEqual(NO_EVIDENCE);
  });
});

describe('운동 부위 분류', () => {
  test('모든 운동이 부위 하나를 갖고, 부위마다 운동이 하나 이상 있다', () => {
    for (const e of CATALOG) expect(BODY_PARTS).toContain(e.category);
    for (const p of BODY_PARTS) expect(CATALOG.some((e) => e.category === p)).toBe(true);
  });
  test('부위 이름은 한국어다', () => {
    expect(BODY_PARTS.map((p) => BODY_PART_LABELS[p])).toEqual(['가슴', '등', '어깨', '팔', '하체', '코어']);
  });
  test('등 운동에 랫풀다운·턱걸이, 하체에 스쿼트가 있다', () => {
    const of = (id: string) => CATALOG.find((e) => e.id === id)!.category;
    expect([of('latPulldown'), of('pullup'), of('squat')]).toEqual(['back', 'back', 'legs']);
  });
});
