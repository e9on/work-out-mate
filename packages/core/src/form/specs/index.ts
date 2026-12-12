import { registerSpec, specFor } from '../spec';
import { HAMMER_CURL_SPEC, DUMBBELL_CURL_SPEC } from './curl';
import { DEAD_HANG_SPEC } from './deadHang';
import { DEADLIFT_SPEC, ROMANIAN_DEADLIFT_SPEC } from './deadlifts';
import { DUMBBELL_BENCH_SPEC } from './dumbbellBench';
import { DUMBBELL_FLY_SPEC } from './dumbbellFly';
import { BULGARIAN_SPLIT_SQUAT_SPEC } from './bulgarianSplitSquat';
import { CALF_RAISE_SPEC } from './calfRaise';
import { GLUTE_BRIDGE_SPEC } from './gluteBridge';
import { HANGING_KNEE_RAISE_SPEC } from './hangingKneeRaise';
import { HIP_THRUST_SPEC } from './hipThrust';
import { INCLINE_DUMBBELL_PRESS_SPEC } from './inclineDumbbellPress';
import { INVERTED_ROW_SPEC } from './invertedRow';
import { LAT_PULLDOWN_SPEC } from './latPulldown';
import { LATERAL_RAISE_SPEC } from './lateralRaise';
import { LUNGE_SPEC } from './lunge';
import { NORDIC_CURL_SPEC } from './nordicCurl';
import { NEGATIVE_SPEC } from './negative';
import { ONE_ARM_ROW_SPEC } from './oneArmRow';
import { OVERHEAD_PRESS_SPEC } from './overheadPress';
import { OVERHEAD_TRICEPS_EXTENSION_SPEC } from './overheadTricepsExtension';
import { PLANK_SPEC } from './plank';
import { PREACHER_CURL_SPEC } from './preacherCurl';
import { PULLUP_SPEC } from './pullup';
import { PUSHUP_SPEC } from './pushup';
import { ROPE_PUSHDOWN_SPEC } from './ropePushdown';
import { SIDE_PLANK_SPEC } from './sidePlank';
import { SHOULDER_PRESS_SPEC } from './shoulderPress';
import { SQUAT_SPEC } from './squat';
import { TBAR_ROW_SPEC } from './tbarRow';

/** 내장 운동 설정을 등록한다. 앱 시작 때 한 번 부르며, 여러 번 불러도 안전하다. */
export function registerBuiltinSpecs(): void {
  for (const spec of [
    SQUAT_SPEC,
    PUSHUP_SPEC,
    DUMBBELL_BENCH_SPEC,
    PULLUP_SPEC,
    NEGATIVE_SPEC,
    DEAD_HANG_SPEC,
    PLANK_SPEC,
    LUNGE_SPEC,
    DUMBBELL_FLY_SPEC,
    LATERAL_RAISE_SPEC,
    DUMBBELL_CURL_SPEC,
    HAMMER_CURL_SPEC,
    ROPE_PUSHDOWN_SPEC,
    LAT_PULLDOWN_SPEC,
    TBAR_ROW_SPEC,
    ROMANIAN_DEADLIFT_SPEC,
    DEADLIFT_SPEC,
    SHOULDER_PRESS_SPEC,
    OVERHEAD_PRESS_SPEC,
    OVERHEAD_TRICEPS_EXTENSION_SPEC,
    ONE_ARM_ROW_SPEC,
    BULGARIAN_SPLIT_SQUAT_SPEC,
    HIP_THRUST_SPEC,
    INVERTED_ROW_SPEC,
    INCLINE_DUMBBELL_PRESS_SPEC,
    PREACHER_CURL_SPEC,
    HANGING_KNEE_RAISE_SPEC,
    SIDE_PLANK_SPEC,
    CALF_RAISE_SPEC,
    NORDIC_CURL_SPEC,
    GLUTE_BRIDGE_SPEC,
  ]) {
    if (!specFor(spec.id)) registerSpec(spec);
  }
}

export {
  SQUAT_SPEC,
  PUSHUP_SPEC,
  DUMBBELL_BENCH_SPEC,
  PULLUP_SPEC,
  NEGATIVE_SPEC,
  DEAD_HANG_SPEC,
  PLANK_SPEC,
  LUNGE_SPEC,
  DUMBBELL_FLY_SPEC,
  LATERAL_RAISE_SPEC,
  DUMBBELL_CURL_SPEC,
  HAMMER_CURL_SPEC,
  ROPE_PUSHDOWN_SPEC,
  LAT_PULLDOWN_SPEC,
  TBAR_ROW_SPEC,
  ROMANIAN_DEADLIFT_SPEC,
  DEADLIFT_SPEC,
  SHOULDER_PRESS_SPEC,
  OVERHEAD_PRESS_SPEC,
  OVERHEAD_TRICEPS_EXTENSION_SPEC,
  ONE_ARM_ROW_SPEC,
  BULGARIAN_SPLIT_SQUAT_SPEC,
  HIP_THRUST_SPEC,
  INVERTED_ROW_SPEC,
  INCLINE_DUMBBELL_PRESS_SPEC,
  PREACHER_CURL_SPEC,
  HANGING_KNEE_RAISE_SPEC,
  SIDE_PLANK_SPEC,
  CALF_RAISE_SPEC,
  NORDIC_CURL_SPEC,
  GLUTE_BRIDGE_SPEC,
};
