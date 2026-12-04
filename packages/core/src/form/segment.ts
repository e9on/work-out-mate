import type { RepTiming } from '../session/model';
import type { KpFrame } from './halpe';
import { nearSide } from './geometry';
import type { ExerciseSpec, View } from './spec';
import { angleTrace, holdPseudoRep } from './specs/common';

/** 다듬기 창(±ms)과 반복 인정 기준 */
const SMOOTH_MS = 150;
const LEAVE_REST_DEG = 15;
const MIN_DEPTH_DEG = 30;
const MIN_REP_MS = 400;

type Pt = { t: number; deg: number };

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** 시각 ±SMOOTH_MS 창의 중앙값으로 다듬는다. */
function smooth(trace: Pt[]): Pt[] {
  return trace.map((p) => ({
    t: p.t,
    deg: median(trace.filter((q) => Math.abs(q.t - p.t) <= SMOOTH_MS).map((q) => q.deg)),
  }));
}

/** 정렬된 값의 분위수(0~1), 선형 보간 */
function percentile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

/**
 * 오프라인 반복 나누기. 설정의 신호 관절 각도(가까운 쪽)를 다듬어,
 * 쉬는 값에서 15° 넘게 벗어났다가 돌아오는 구간 중 깊이 30° 이상, 길이 400ms 이상인 것만 반복으로 본다.
 * 신호가 없는 설정은 빈 배열이고, 버티기 설정은 사람이 보이는 첫~끝 프레임을 가짜 반복 하나로 낸다.
 * 시작 전·끝난 뒤의 작은 준비 동작은 깊이가 모자라 반복이 되지 않는다.
 */
export function segmentReps(frames: KpFrame[], spec: ExerciseSpec, view: View): RepTiming[] {
  void view;
  if (spec.kind === 'hold') {
    const seen = frames.filter((f) => f.kps);
    if (seen.length === 0) return [];
    return [holdPseudoRep(seen[0]!.t, seen[seen.length - 1]!.t)];
  }
  if (!spec.signal) return [];
  const { joints, restSide } = spec.signal;
  const trace = smooth(angleTrace(frames, joints, nearSide(frames, joints)));
  if (trace.length < 2) return [];

  // 쉬는 값: 쉬는 쪽 끝 분위수. 부호를 맞춰 "쉬는 곳에서 멀어진 정도"(양수)로 바꾼다.
  const sorted = trace.map((p) => p.deg).sort((a, b) => a - b);
  const sign = restSide === 'high' ? 1 : -1;
  const rest = restSide === 'high' ? percentile(sorted, 0.9) : percentile(sorted, 0.1);
  const away = (p: Pt) => sign * (rest - p.deg);

  const reps: RepTiming[] = [];
  let i = 0;
  while (i < trace.length) {
    if (away(trace[i]!) < LEAVE_REST_DEG) {
      i++;
      continue;
    }
    // 쉬는 곳을 떠난 구간. 시작 시각은 바로 앞(쉬는 쪽) 표본이다.
    const startT = trace[Math.max(0, i - 1)]!.t;
    let peak = away(trace[i]!);
    let bottomT = trace[i]!.t;
    let j = i;
    while (j < trace.length && away(trace[j]!) >= LEAVE_REST_DEG) {
      const a = away(trace[j]!);
      if (a > peak) {
        peak = a;
        bottomT = trace[j]!.t;
      }
      j++;
    }
    if (j >= trace.length) break; // 돌아오지 않고 끝난 동작은 반복이 아니다
    const endT = trace[j]!.t;
    if (peak >= MIN_DEPTH_DEG && endT - startT >= MIN_REP_MS) {
      reps.push({ index: reps.length, startT, bottomT, endT });
    }
    i = j;
  }
  return reps;
}
