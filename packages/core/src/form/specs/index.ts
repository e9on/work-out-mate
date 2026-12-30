import { registerSpec, specFor } from '../spec';
import { CATALOG } from '../../exercises/catalog';

/** 내장 운동 설정을 등록한다(CATALOG 순서). 앱 시작 때 한 번 부르며, 여러 번 불러도 안전하다. */
export function registerBuiltinSpecs(): void {
  for (const { spec } of CATALOG) {
    if (!specFor(spec.id)) registerSpec(spec);
  }
}

export * from './curl';
export * from './deadHang';
export * from './deadlifts';
export * from './dumbbellBench';
export * from './dumbbellFly';
export * from './bulgarianSplitSquat';
export * from './calfRaise';
export * from './collapse';
export * from './gluteBridge';
export * from './oneArmLatPulldown';
export * from './hangingKneeRaise';
export * from './hipThrust';
export * from './inclineDumbbellPress';
export * from './invertedRow';
export * from './latPulldown';
export * from './lateralRaise';
export * from './lunge';
export * from './nordicCurl';
export * from './negative';
export * from './oneArmRow';
export * from './overheadPress';
export * from './overheadTricepsExtension';
export * from './plank';
export * from './preacherCurl';
export * from './pullup';
export * from './pushup';
export * from './ropePushdown';
export * from './sidePlank';
export * from './shoulderPress';
export * from './squat';
export * from './tbarRow';
