import { describe, expect, test } from 'vitest';
import { buildCoachFacts, toSummaryCheck } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { renderTemplate } from '../../src/coach/template';
import type { ExerciseSummary } from '../../src/coach/types';
import { EXERCISES, type ExerciseId } from '../../src/exercises/definitions';
import { exerciseLabel, isUnilateral } from '../../src/exercises/equipment';
import type { CheckResult } from '../../src/form/engine';
import type { Equipment, ExerciseSpec } from '../../src/form/spec';
import { specFor } from '../../src/form/spec';
import type { Variant } from '../../src/exercises/variant';
import {
  DEAD_HANG_SPEC, DEADLIFT_SPEC, DUMBBELL_BENCH_SPEC, DUMBBELL_CURL_SPEC, DUMBBELL_FLY_SPEC, HAMMER_CURL_SPEC,
  LAT_PULLDOWN_SPEC, LATERAL_RAISE_SPEC, LUNGE_SPEC, NEGATIVE_SPEC, PLANK_SPEC, PULLUP_SPEC, PUSHUP_SPEC,
  ROMANIAN_DEADLIFT_SPEC, ROPE_PUSHDOWN_SPEC, SQUAT_SPEC, TBAR_ROW_SPEC,
  SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC,
  ONE_ARM_ROW_SPEC, BULGARIAN_SPLIT_SQUAT_SPEC, HIP_THRUST_SPEC, registerBuiltinSpecs,
  INVERTED_ROW_SPEC, INCLINE_DUMBBELL_PRESS_SPEC, PREACHER_CURL_SPEC,
  HANGING_KNEE_RAISE_SPEC, SIDE_PLANK_SPEC, CALF_RAISE_SPEC, NORDIC_CURL_SPEC, GLUTE_BRIDGE_SPEC, ONE_ARM_LAT_PULLDOWN_SPEC,
} from '../../src/form/specs';

registerBuiltinSpecs();

/** 앱 화면 이름(apps/app/src/domain/validate.ts EXERCISE_NAMES와 같다. 스쿼트는 무게에 따라 바벨·맨몸). */
const NAMES: Record<ExerciseId, string> = {
  squat: '스쿼트', pushup: '푸시업', dumbbellBench: '덤벨 벤치프레스', pullup: '턱걸이', negative: '네거티브',
  deadHang: '매달리기', plank: '플랭크', lunge: '런지', dumbbellFly: '덤벨 플라이', lateralRaise: '사이드 레터럴 레이즈',
  dumbbellCurl: '덤벨 컬', hammerCurl: '해머 컬', ropePushdown: '로프 트라이셉스 푸시다운', latPulldown: '랫풀다운',
  tbarRow: '티바로우', romanianDeadlift: '바벨 루마니안 데드리프트', deadlift: '바벨 데드리프트',
  shoulderPress: '덤벨 숄더 프레스', overheadPress: '바벨 오버헤드 프레스', overheadTricepsExtension: '덤벨 오버헤드 트라이셉스 익스텐션',
  oneArmRow: '원암 덤벨 로우', bulgarianSplitSquat: '불가리안 스플릿 스쿼트', hipThrust: '바벨 힙 쓰러스트',
  invertedRow: '인버티드 로우', inclineDumbbellPress: '인클라인 덤벨 프레스', preacherCurl: '덤벨 프리처 컬',
  hangingKneeRaise: '행잉 니 레이즈', sidePlank: '사이드 플랭크', calfRaise: '카프 레이즈', nordicCurl: '노르딕 햄스트링 컬', gluteBridge: '글루트 브리지',
  oneArmLatPulldown: '원암 랫풀다운',
};
const SPECS: ExerciseSpec[] = [
  SQUAT_SPEC, PUSHUP_SPEC, DUMBBELL_BENCH_SPEC, PULLUP_SPEC, NEGATIVE_SPEC, DEAD_HANG_SPEC, PLANK_SPEC, LUNGE_SPEC,
  DUMBBELL_FLY_SPEC, LATERAL_RAISE_SPEC, DUMBBELL_CURL_SPEC, HAMMER_CURL_SPEC, ROPE_PUSHDOWN_SPEC, LAT_PULLDOWN_SPEC,
  TBAR_ROW_SPEC, ROMANIAN_DEADLIFT_SPEC, DEADLIFT_SPEC,
  SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC,
  ONE_ARM_ROW_SPEC, BULGARIAN_SPLIT_SQUAT_SPEC, HIP_THRUST_SPEC,
  INVERTED_ROW_SPEC, INCLINE_DUMBBELL_PRESS_SPEC, PREACHER_CURL_SPEC,
  HANGING_KNEE_RAISE_SPEC, SIDE_PLANK_SPEC, CALF_RAISE_SPEC, NORDIC_CURL_SPEC, GLUTE_BRIDGE_SPEC, ONE_ARM_LAT_PULLDOWN_SPEC,
];
/** 버티기 운동(운동 정의의 kind로 고른다: 매달리기·플랭크·사이드 플랭크) */
const HOLD = new Set((Object.keys(EXERCISES) as ExerciseId[]).filter((id) => EXERCISES[id].kind === 'hold'));
const SIDES = new Set(['lunge', 'dumbbellCurl', 'hammerCurl', 'oneArmRow', 'bulgarianSplitSquat', 'preacherCurl', 'sidePlank']);
const TOTAL = 20;

/** 실제 설정 항목으로 만든 요약. target 항목만 걸린 반복이 hits회(세트 항목은 hits>0이면 걸림), 나머지는 안 걸림. */
function summary(
  spec: ExerciseSpec, target: string, hits: number, weightKg: number | null, date: string, equipment?: Equipment, variant?: Variant,
): ExerciseSummary {
  const ex = spec.id as ExerciseId;
  const checks = spec.checks.map((c) => {
    const n = c.id === target ? hits : 0;
    const r: CheckResult = {
      id: c.id, tier: c.tier, value: c.kind === 'fatigue' ? 1.1 : 12, hit: n > 0,
      hitIndexes: Array.from({ length: n }, (_, i) => i), judged: TOTAL, total: TOTAL, skipped: null,
    };
    return toSummaryCheck(c, r);
  });
  const label = equipment ? exerciseLabel(ex, equipment, variant) : ex === 'squat' ? (weightKg !== null ? '바벨 스쿼트' : '맨몸 스쿼트') : NAMES[ex];
  const sides = equipment ? isUnilateral(ex, equipment, variant) : SIDES.has(ex);
  return {
    exercise: ex, label, date, weightKg, ...(equipment ? { equipment } : {}), ...(variant ? { variant } : {}),
    repsPerSet: HOLD.has(ex) ? [1, 1] : [10, 10],
    sides: sides ? { left: [10, 10], right: [10, 10] } : undefined,
    heldSec: HOLD.has(ex) ? 42 : null,
    checks, unjudged: { count: 0, total: TOTAL },
  };
}

/** 설정 항목마다 나빠짐·첫 기록·좋아짐(무게 있으면 무게 올림 둘)을 템플릿으로 만들어 checkAnswer에 넣는다. */
function checkAllScenarios(spec: ExerciseSpec, w: number | null, eq?: Equipment, variant?: Variant) {
  const graded = spec.checks.filter((c) => c.tier !== 'info');
  for (const c of graded) {
    const s = (hits: number, kg: number | null, date: string) => summary(spec, c.id, hits, kg, date, eq, variant);
    const scenarios: [string, ExerciseSummary, ExerciseSummary | null][] = [
      ['나빠짐', s(8, w, '12/10'), s(1, w, '12/03')],
      ['첫 기록', s(3, w, '12/10'), null],
      ['좋아짐', s(0, w, '12/10'), s(8, w, '12/03')],
    ];
    if (w !== null) {
      scenarios.push(['무게 올림 나빠짐', s(8, 25, '12/10'), s(1, 20, '12/03')]);
      scenarios.push(['무게 올림 같음', s(1, 25, '12/10'), s(1, 20, '12/03')]);
    }
    for (const [name, t, l] of scenarios) {
      const f = buildCoachFacts(t, l);
      const text = renderTemplate(f);
      const r = checkAnswer(f, text);
      expect({ reasons: r.reasons, text }, `${spec.id} ${eq ?? ''} ${variant ?? ''} ${c.id} ${name} ${f.kind}`).toEqual({ reasons: [], text });
    }
  }
}

describe('renderTemplate → checkAnswer: 32개 운동 × 실제 설정 항목', () => {
  test('운동 설정은 32개다', () => expect(SPECS).toHaveLength(32));
  test('버티기 운동은 매달리기·플랭크·사이드 플랭크다', () => expect([...HOLD].sort()).toEqual(['deadHang', 'plank', 'sidePlank']));
  for (const spec of SPECS) {
    for (const w of [null, 20]) {
      test(`${spec.id} 무게 ${w ?? '없음'}`, () => checkAllScenarios(spec, w));
    }
  }
});

/** 학습 범위 밖이라 템플릿으로 말하는 경우: 새 운동 6개의 모든 도구와, 기존 운동의 기본이 아닌 도구. */
describe('renderTemplate → checkAnswer: 템플릿으로 말하는 운동·도구(도구 붙은 이름)', () => {
  const cases: [ExerciseId, Equipment][] = [
    ['dumbbellBench', 'barbell'], ['romanianDeadlift', 'dumbbell'], ['squat', 'dumbbell'], ['dumbbellCurl', 'barbell'],
    ['lunge', 'dumbbell'], ['lunge', 'barbell'],
    ['shoulderPress', 'dumbbell'], ['overheadPress', 'barbell'], ['overheadTricepsExtension', 'dumbbell'],
    ['oneArmRow', 'dumbbell'], ['bulgarianSplitSquat', 'bodyweight'], ['bulgarianSplitSquat', 'dumbbell'],
    ['bulgarianSplitSquat', 'barbell'], ['hipThrust', 'barbell'], ['hipThrust', 'dumbbell'],
    ['invertedRow', 'bodyweight'], ['inclineDumbbellPress', 'dumbbell'], ['preacherCurl', 'dumbbell'],
    ['hangingKneeRaise', 'bodyweight'], ['sidePlank', 'bodyweight'], ['calfRaise', 'bodyweight'], ['calfRaise', 'dumbbell'],
    ['nordicCurl', 'bodyweight'], ['gluteBridge', 'bodyweight'], ['oneArmLatPulldown', 'cable'],
  ];
  for (const [ex, eq] of cases) {
    test(`${ex} ${eq}(${exerciseLabel(ex, eq)})`, () => {
      const spec = specFor(ex, eq)!;
      expect(spec, ex).not.toBeNull();
      checkAllScenarios(spec, eq === 'bodyweight' ? null : 20, eq);
    });
  }
});

/** 기본이 아닌 방식(인클라인 푸시업·친업)도 학습 전에는 템플릿으로 말한다. 방식 이름(exerciseLabel)과 방식 근거로 만든다. */
describe('renderTemplate → checkAnswer: 방식(인클라인 푸시업·친업)', () => {
  const cases: [ExerciseId, Variant][] = [['pushup', 'incline'], ['pullup', 'chinup']];
  for (const [ex, variant] of cases) {
    test(`${ex} ${variant}(${exerciseLabel(ex, 'bodyweight', variant)})`, () => {
      const spec = specFor(ex, 'bodyweight', variant)!;
      expect(spec, ex).not.toBeNull();
      checkAllScenarios(spec, null, 'bodyweight', variant);
    });
  }

  test('친업 템플릿 답에 어깨 주의 근거가 들어간다', () => {
    const spec = specFor('pullup', 'bodyweight', 'chinup')!;
    const f = buildCoachFacts(summary(spec, 'hangExtension', 3, null, '12/10', 'bodyweight', 'chinup'), null);
    expect(f.운동).toBe('친업');
    expect(renderTemplate(f)).toContain('어깨에 편한 것은 아닙니다');
  });
});
