/**
 * 개발판 전용 "운동 중 관절 기록". 폰에서만 반복을 놓치는 원인을 찾으려고, 반복 세기 트래커에 넣은
 * 프레임(MediaPipe lite)을 세트 영상과 함께 저장한다. 같은 입력으로 세기를 PC에서 다시 돌려 볼 수 있다.
 * 개발 빌드(import.meta.env.DEV)나 npm run build:devtrace(.env.devtrace의 VITE_DEV_TRACE=1)에서만 켠다.
 */
import type { Landmark, PoseFrame } from '@wom/core';

export const DEV_TRACE_ENABLED: boolean = import.meta.env.DEV || import.meta.env.VITE_DEV_TRACE === '1';

/** [x, y, z, visibility] */
type TracePoint = [number, number, number, number];
export type TraceFrame = { t: number; image: TracePoint[]; world: TracePoint[] };

/** 한 세트에 담는 프레임 상한(30fps 5분). 넘으면 앞에서부터 버린다 */
export const MAX_TRACE_FRAMES = 9000;

// 4자리 반올림 때문에 판정 경계값에 걸린 프레임은 다시 돌린 결과가 드물게 폰과 다를 수 있다.
const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;
const tracePoint = (p: Landmark): TracePoint => [round4(p.x), round4(p.y), round4(p.z), round4(p.visibility)];

/** 저장 크기를 줄인 프레임. epochT는 epoch ms */
export function toTraceFrame(f: PoseFrame, epochT: number): TraceFrame {
  return { t: epochT, image: f.image.map(tracePoint), world: f.world.map(tracePoint) };
}
