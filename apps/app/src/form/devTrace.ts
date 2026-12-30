/**
 * 개발판 전용 "운동 중 관절 기록". 폰에서만 반복을 놓치는 원인을 찾으려고, 반복 세기 트래커에 넣은
 * 프레임(MediaPipe lite)을 세트 영상과 함께 저장한다. 같은 입력으로 세기를 PC에서 다시 돌려 볼 수 있다.
 * 개발 빌드(import.meta.env.DEV)나 npm run build:devtrace(.env.devtrace의 VITE_DEV_TRACE=1)에서만 켠다.
 * 켜져 있으면 준비 자세를 기다리는 동안부터 녹화하고, 준비 자세를 못 잡고 넘어간 세트도 저장한다(devNoSet, key 앞 'dev:').
 * 트래커를 새로 만들어도 기록을 지우지 않고 그 시각을 devResets에 남긴다(PC에서 시작 판정을 그대로 다시 돌리려고).
 */
import type { Landmark, PoseFrame } from '@wom/core';

export const DEV_TRACE_ENABLED: boolean = import.meta.env.DEV || import.meta.env.VITE_DEV_TRACE === '1';

/** [x, y, z, visibility] */
type TracePoint = [number, number, number, number];
/** fed=false: 반복 세기 트래커에 넣지 않은 프레임(준비 자세가 한 번 흐트러지기를 기다리는 중·일시정지 등). 넣은 프레임은 필드가 없다 */
export type TraceFrame = { t: number; image: TracePoint[]; world: TracePoint[]; aspect?: number; fed?: false };

/** 한 세트에 담는 프레임 상한(30fps 5분). 넘으면 앞에서부터 버린다 */
export const MAX_TRACE_FRAMES = 9000;

// 4자리 반올림 때문에 판정 경계값에 걸린 프레임은 다시 돌린 결과가 드물게 폰과 다를 수 있다.
const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;
const tracePoint = (p: Landmark): TracePoint => [round4(p.x), round4(p.y), round4(p.z), round4(p.visibility)];

/** 저장 크기를 줄인 프레임. epochT는 epoch ms */
export function toTraceFrame(f: PoseFrame, epochT: number, fed = true): TraceFrame {
  return {
    t: epochT, image: f.image.map(tracePoint), world: f.world.map(tracePoint),
    ...(f.aspect !== undefined && { aspect: round4(f.aspect) }), ...(!fed && { fed: false as const }),
  };
}
