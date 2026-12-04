import { registerSpec, specFor } from '../spec';
import { DEAD_HANG_SPEC } from './deadHang';
import { DUMBBELL_BENCH_SPEC } from './dumbbellBench';
import { NEGATIVE_SPEC } from './negative';
import { PULLUP_SPEC } from './pullup';
import { PUSHUP_SPEC } from './pushup';
import { SQUAT_SPEC } from './squat';

/** 내장 운동 설정을 등록한다. 앱 시작 때 한 번 부르며, 여러 번 불러도 안전하다. */
export function registerBuiltinSpecs(): void {
  for (const spec of [SQUAT_SPEC, PUSHUP_SPEC, DUMBBELL_BENCH_SPEC, PULLUP_SPEC, NEGATIVE_SPEC, DEAD_HANG_SPEC]) {
    if (!specFor(spec.id)) registerSpec(spec);
  }
}

export { SQUAT_SPEC, PUSHUP_SPEC, DUMBBELL_BENCH_SPEC, PULLUP_SPEC, NEGATIVE_SPEC, DEAD_HANG_SPEC };
