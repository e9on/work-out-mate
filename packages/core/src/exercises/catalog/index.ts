import type { Variant } from '../variant';
import type { ExerciseDef, ExerciseEntry } from './types';
import { SQUAT } from './squat';
import { PUSHUP } from './pushup';
import { DUMBBELL_BENCH } from './dumbbellBench';
import { PULLUP } from './pullup';
import { NEGATIVE } from './negative';
import { DEAD_HANG } from './deadHang';
import { PLANK } from './plank';
import { LUNGE } from './lunge';
import { DUMBBELL_FLY } from './dumbbellFly';
import { LATERAL_RAISE } from './lateralRaise';
import { DUMBBELL_CURL } from './dumbbellCurl';
import { HAMMER_CURL } from './hammerCurl';
import { ROPE_PUSHDOWN } from './ropePushdown';
import { LAT_PULLDOWN } from './latPulldown';
import { TBAR_ROW } from './tbarRow';
import { ROMANIAN_DEADLIFT } from './romanianDeadlift';
import { DEADLIFT } from './deadlift';
import { SHOULDER_PRESS } from './shoulderPress';
import { OVERHEAD_PRESS } from './overheadPress';
import { OVERHEAD_TRICEPS_EXTENSION } from './overheadTricepsExtension';
import { ONE_ARM_ROW } from './oneArmRow';
import { BULGARIAN_SPLIT_SQUAT } from './bulgarianSplitSquat';
import { HIP_THRUST } from './hipThrust';
import { INVERTED_ROW } from './invertedRow';
import { INCLINE_DUMBBELL_PRESS } from './inclineDumbbellPress';
import { PREACHER_CURL } from './preacherCurl';
import { HANGING_KNEE_RAISE } from './hangingKneeRaise';
import { SIDE_PLANK } from './sidePlank';
import { CALF_RAISE } from './calfRaise';
import { NORDIC_CURL } from './nordicCurl';
import { GLUTE_BRIDGE } from './gluteBridge';
import { ONE_ARM_LAT_PULLDOWN } from './oneArmLatPulldown';

export { defineExercise, BODY_PARTS, BODY_PART_LABELS } from './types';
export type { BodyPart } from './types';
export type { ExerciseEntry, ExerciseDef, StartMode, RepExerciseDef, FixedRepExerciseDef, AdaptiveRepExerciseDef, HoldExerciseDef, VariantTracker, WeightRange } from './types';

/** 모든 운동 항목. 순서 A(listSpecs()·vocab.json·앱 EXERCISE_IDS와 같은 순서) */
export const CATALOG = [
  SQUAT,
  PUSHUP,
  DUMBBELL_BENCH,
  PULLUP,
  NEGATIVE,
  DEAD_HANG,
  PLANK,
  LUNGE,
  DUMBBELL_FLY,
  LATERAL_RAISE,
  DUMBBELL_CURL,
  HAMMER_CURL,
  ROPE_PUSHDOWN,
  LAT_PULLDOWN,
  TBAR_ROW,
  ROMANIAN_DEADLIFT,
  DEADLIFT,
  SHOULDER_PRESS,
  OVERHEAD_PRESS,
  OVERHEAD_TRICEPS_EXTENSION,
  ONE_ARM_ROW,
  BULGARIAN_SPLIT_SQUAT,
  HIP_THRUST,
  INVERTED_ROW,
  INCLINE_DUMBBELL_PRESS,
  PREACHER_CURL,
  HANGING_KNEE_RAISE,
  SIDE_PLANK,
  CALF_RAISE,
  NORDIC_CURL,
  GLUTE_BRIDGE,
  ONE_ARM_LAT_PULLDOWN,
] as const;

export type ExerciseId = (typeof CATALOG)[number]['id'];

/** 운동별 반복 세기 정의. 키 순서는 순서 B(coachTargets()·spike 목록이 쓴다)라 CATALOG와 다르다. 손으로 적는다. */
export const EXERCISES = {
  squat: SQUAT.tracker,
  pushup: PUSHUP.tracker,
  dumbbellBench: DUMBBELL_BENCH.tracker,
  pullup: PULLUP.tracker,
  negative: NEGATIVE.tracker,
  deadHang: DEAD_HANG.tracker,
  plank: PLANK.tracker,
  lunge: LUNGE.tracker,
  dumbbellFly: DUMBBELL_FLY.tracker,
  lateralRaise: LATERAL_RAISE.tracker,
  dumbbellCurl: DUMBBELL_CURL.tracker,
  hammerCurl: HAMMER_CURL.tracker,
  romanianDeadlift: ROMANIAN_DEADLIFT.tracker,
  deadlift: DEADLIFT.tracker,
  ropePushdown: ROPE_PUSHDOWN.tracker,
  latPulldown: LAT_PULLDOWN.tracker,
  tbarRow: TBAR_ROW.tracker,
  shoulderPress: SHOULDER_PRESS.tracker,
  overheadPress: OVERHEAD_PRESS.tracker,
  overheadTricepsExtension: OVERHEAD_TRICEPS_EXTENSION.tracker,
  oneArmRow: ONE_ARM_ROW.tracker,
  bulgarianSplitSquat: BULGARIAN_SPLIT_SQUAT.tracker,
  hipThrust: HIP_THRUST.tracker,
  invertedRow: INVERTED_ROW.tracker,
  inclineDumbbellPress: INCLINE_DUMBBELL_PRESS.tracker,
  preacherCurl: PREACHER_CURL.tracker,
  hangingKneeRaise: HANGING_KNEE_RAISE.tracker,
  sidePlank: SIDE_PLANK.tracker,
  calfRaise: CALF_RAISE.tracker,
  nordicCurl: NORDIC_CURL.tracker,
  gluteBridge: GLUTE_BRIDGE.tracker,
  oneArmLatPulldown: ONE_ARM_LAT_PULLDOWN.tracker,
} satisfies Record<ExerciseId, ExerciseDef>;
/** 문자열이 운동 id인가. 객체 기본 속성 이름(toString 등)은 거짓이다. */
export function isExerciseId(x: string): x is ExerciseId {
  return Object.prototype.hasOwnProperty.call(EXERCISES, x);
}

/** 운동 id → 카탈로그 항목 */
export const ENTRY_BY_ID: ReadonlyMap<string, ExerciseEntry> = new Map(CATALOG.map((e) => [e.id, e]));

/** 운동 정의에 방식별 덮어쓰기(항목의 variantTrackers)를 얹은 것. 덮어쓰기가 없으면 EXERCISES[ex] 그 객체를 낸다. */
export function exerciseDefFor(ex: ExerciseId, variant?: Variant): ExerciseDef {
  const base: ExerciseDef = EXERCISES[ex];
  const over = variant ? ENTRY_BY_ID.get(ex)?.variantTrackers?.[variant] : undefined;
  if (!over) return base;
  return { ...base, ...over } as ExerciseDef;
}
