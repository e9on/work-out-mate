import { registerSpec, specFor } from '../spec';
import { SQUAT_SPEC } from './squat';

/** 내장 운동 설정을 등록한다. 앱 시작 때 한 번 부르며, 여러 번 불러도 안전하다. */
export function registerBuiltinSpecs(): void {
  for (const spec of [SQUAT_SPEC]) {
    if (!specFor(spec.id)) registerSpec(spec);
  }
}

export { SQUAT_SPEC };
