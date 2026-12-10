import { registerSpec, specFor } from '../spec';
import { HAMMER_CURL_SPEC, DUMBBELL_CURL_SPEC } from './curl';
import { DEAD_HANG_SPEC } from './deadHang';
import { DUMBBELL_BENCH_SPEC } from './dumbbellBench';
import { DUMBBELL_FLY_SPEC } from './dumbbellFly';
import { LATERAL_RAISE_SPEC } from './lateralRaise';
import { LUNGE_SPEC } from './lunge';
import { NEGATIVE_SPEC } from './negative';
import { PLANK_SPEC } from './plank';
import { PULLUP_SPEC } from './pullup';
import { PUSHUP_SPEC } from './pushup';
import { SQUAT_SPEC } from './squat';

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
};
