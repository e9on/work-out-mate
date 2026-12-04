import type { RepTiming } from '../session/model';
import { nearSide } from './geometry';
import type { KpFrame } from './halpe';
import type { ExerciseSpec } from './spec';
import { angleTrace } from './specs/common';

/**
 * 시작 시각을 찾을 때 원래 startT에서 거슬러 보는 최대 길이(ms).
 * 지시서는 1000이지만, 네거티브 카운터는 쉬는 값(60°)에서 40° 떨어진 100°에서 출발을 알아채
 * 6초 내림이면 실제 출발이 2초 넘게 앞이라 1000으로는 닿지 않는다. 앞 반복 끝으로도 막힌다.
 */
const START_LOOKBACK_MS = 3000;
/** 다음 반복이 없을 때 바닥(반대쪽 끝)을 찾는 최대 길이(새 startT부터, ms) */
const BOTTOM_SPAN_MS = 10_000;
/** 다음 반복이 없을 때 복귀를 찾는 최대 길이(bottomT부터, ms) */
const END_SPAN_MS = 3000;
/** 쉬는 쪽 극값에서 이 안이면 돌아왔다고 본다(도) */
const RETURN_TOL_DEG = 5;

type Pt = { t: number; v: number };

/** [lo, hi] 구간 표본. 표본은 시간순 */
const inRange = (pts: Pt[], lo: number, hi: number): Pt[] => pts.filter((p) => p.t >= lo && p.t <= hi);

/**
 * 카운터·오프라인 나누기가 낸 반복 시각을 엔진의 의미(쉬는 자세 출발 → 반대쪽 끝 → 쉬는 자세 복귀)에 맞게 다시 잡는다.
 * 카운터의 startT는 이미 출발한 시각(문턱·EMA 지연)이고, 네거티브는 반환선(140°)에서 끝나 바닥이 아니다.
 * 신호는 설정의 signal 관절(가까운 쪽) 각도이고, 쉬는 쪽이 큰 값이 되게 부호를 맞춘다.
 * - startT: [max(직전 반복의 새 endT, startT − START_LOOKBACK_MS), startT]에서 쉬는 쪽 극값의 마지막 시각
 * - bottomT: [새 startT, 다음 반복의 원래 startT(없으면 마지막 표본, 최대 새 startT + 10초)]에서 반대쪽 극값의 첫 시각
 * - endT: [bottomT, 다음 반복의 원래 startT(없으면 마지막 표본, 최대 bottomT + 3초)]에서
 *   그 구간 쉬는 쪽 극값 −5° 안에 처음 든 시각
 * 구간에 표본이 없으면 그 시각은 원래 값이고, 결과가 startT ≤ bottomT ≤ endT가 아니면 그 반복은 원래 값이다.
 * index와 그 밖의 필드는 그대로 둔다. 신호가 없거나 버티기 설정이면 reps를 그대로 돌려준다.
 */
export function refineRepTimings(spec: ExerciseSpec, frames: KpFrame[], reps: RepTiming[]): RepTiming[] {
  if (!spec.signal || spec.kind === 'hold') return reps;
  const { joints, restSide } = spec.signal;
  const sign = restSide === 'high' ? 1 : -1;
  const pts: Pt[] = angleTrace(frames, joints, nearSide(frames, joints)).map((p) => ({ t: p.t, v: sign * p.deg }));
  const lastT = pts.length > 0 ? pts[pts.length - 1]!.t : 0;

  const out: RepTiming[] = [];
  let prevEnd = -Infinity;
  reps.forEach((r, i) => {
    const next = reps[i + 1];

    // 시작: 쉬는 쪽 극값(값이 같으면 출발 직전인 마지막 시각)
    let startT = r.startT;
    const sSeg = inRange(pts, Math.max(prevEnd, r.startT - START_LOOKBACK_MS), r.startT);
    if (sSeg.length > 0) {
      let best = sSeg[0]!;
      for (const p of sSeg) if (p.v >= best.v) best = p;
      startT = best.t;
    }

    // 바닥: 반대쪽 극값(값이 같으면 처음 닿은 시각)
    let bottomT = r.bottomT;
    const bSeg = inRange(pts, startT, next ? next.startT : Math.min(lastT, startT + BOTTOM_SPAN_MS));
    if (bSeg.length > 0) {
      let best = bSeg[0]!;
      for (const p of bSeg) if (p.v < best.v) best = p;
      bottomT = best.t;
    }

    // 복귀: 구간 쉬는 쪽 극값 −5° 안에 처음 든 시각
    let endT = r.endT;
    const eSeg = inRange(pts, bottomT, next ? next.startT : Math.min(lastT, bottomT + END_SPAN_MS));
    if (eSeg.length > 0) {
      const restV = Math.max(...eSeg.map((p) => p.v));
      endT = eSeg.find((p) => p.v >= restV - RETURN_TOL_DEG)!.t;
    }

    const refined = startT <= bottomT && bottomT <= endT ? { ...r, startT, bottomT, endT } : r;
    prevEnd = refined.endT;
    out.push(refined);
  });
  return out;
}
