import type { RepTiming } from '../session/model';
import type { KpFrame } from './halpe';
import { refineRepTimings } from './refine';
import type { ExerciseSpec, View } from './spec';
import { holdPseudoRep, signalTrace } from './specs/common';

/** 다듬기 창(±ms)과 반복 인정 기준 */
const SMOOTH_MS = 150;
const LEAVE_REST_DEG = 15;
const MIN_DEPTH_DEG = 30;
const MIN_REP_MS = 400;
/** 극값으로 인정하는 최소 돌출(히스테리시스) */
const MIN_PROMINENCE_DEG = 10;
/** 관절이 안 보이는 틈이 이만큼 넘으면 신호를 끊는다 */
const MAX_GAP_MS = 500;

type Pt = { t: number; deg: number };

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** 시각 ±SMOOTH_MS 창의 중앙값으로 다듬는다(창을 밀며 O(n)). */
function smooth(trace: Pt[]): Pt[] {
  const out: Pt[] = [];
  let lo = 0;
  let hi = 0;
  for (const p of trace) {
    while (trace[lo]!.t < p.t - SMOOTH_MS) lo++;
    while (hi < trace.length && trace[hi]!.t <= p.t + SMOOTH_MS) hi++;
    out.push({ t: p.t, deg: median(trace.slice(lo, hi).map((q) => q.deg)) });
  }
  return out;
}

type Extreme = { i: number; peak: boolean };

/**
 * 지그재그 극값. 반대로 MIN_PROMINENCE_DEG 이상 돌아서야 극값으로 확정한다(작은 흔들림 무시).
 * v는 쉬는 쪽이 클수록 큰 값이다. 마지막 미확정 극값은 keepTail일 때만 낸다.
 */
function extremes(v: number[], keepTail: boolean): Extreme[] {
  const out: Extreme[] = [];
  let dir = 0; // +1 봉우리 찾는 중, -1 골 찾는 중
  let hi = 0;
  let lo = 0;
  let cand = 0;
  for (let i = 1; i < v.length; i++) {
    if (dir === 0) {
      if (v[i]! > v[hi]!) hi = i;
      if (v[i]! < v[lo]!) lo = i;
      if (v[hi]! - v[i]! >= MIN_PROMINENCE_DEG) {
        out.push({ i: hi, peak: true });
        dir = -1;
        cand = i;
      } else if (v[i]! - v[lo]! >= MIN_PROMINENCE_DEG) {
        out.push({ i: lo, peak: false });
        dir = 1;
        cand = i;
      }
    } else if (dir === 1) {
      if (v[i]! > v[cand]!) cand = i;
      else if (v[cand]! - v[i]! >= MIN_PROMINENCE_DEG) {
        out.push({ i: cand, peak: true });
        dir = -1;
        cand = i;
      }
    } else {
      if (v[i]! < v[cand]!) cand = i;
      else if (v[i]! - v[cand]! >= MIN_PROMINENCE_DEG) {
        out.push({ i: cand, peak: false });
        dir = 1;
        cand = i;
      }
    }
  }
  if (keepTail && dir !== 0) out.push({ i: cand, peak: dir === 1 });
  return out;
}

/**
 * 골 사이의 얕은 봉우리를 없애 두 골을 깊은 쪽 하나로 합친다. 봉우리가 양옆 골 중 높은 쪽보다
 * MIN_DEPTH_DEG 미만으로만 높고 바깥 봉우리보다도 30° 이상 낮으면 바닥 되튐·하강 중 멈칫이라 반복의 쉬는 봉우리가 아니다.
 * 더 바뀌지 않을 때까지 되풀이한다.
 */
function mergeShallow(ex: Extreme[], v: number[]): Extreme[] {
  let cur = ex;
  for (let changed = true; changed; ) {
    changed = false;
    for (let k = 1; k + 1 < cur.length; k++) {
      const [t1, p, t2] = [cur[k - 1]!, cur[k]!, cur[k + 1]!];
      if (!p.peak || t1.peak || t2.peak) continue;
      if (v[p.i]! - Math.max(v[t1.i]!, v[t2.i]!) >= MIN_DEPTH_DEG) continue;
      // 준비 동작 같은 쉬는 값 근처 흔들림은 합치지 않는다: 바깥 봉우리 중 하나보다 30° 이상 낮을 때만 되튐이다
      const outer = [cur[k - 2], cur[k + 2]].flatMap((e) => (e?.peak ? [v[e.i]!] : []));
      if (outer.length === 0 || v[p.i]! > Math.max(...outer) - MIN_DEPTH_DEG) continue;
      const deeper = v[t1.i]! <= v[t2.i]! ? t1 : t2;
      cur = [...cur.slice(0, k - 1), deeper, ...cur.slice(k + 2)];
      changed = true;
      break;
    }
  }
  return cur;
}

/**
 * 오프라인 반복 나누기. 설정의 신호 관절 각도(가까운 쪽, signal.trace가 있으면 그 값)를 150ms 중앙값으로 다듬고,
 * 국소 극값(쉬는 쪽 봉우리, 반대쪽 골)을 찾아 (봉우리 → 골 → 다음 봉우리)를 반복 후보로 삼는다.
 * 쉬는 값은 영상 전체 하나가 아니라 반복마다 양옆 봉우리 값이라, 반복 사이에 쉬는 값이 흘러도 나뉜다.
 * 깊이(골과 양옆 봉우리 중 쉬는 쪽에서 덜 먼 봉우리의 차) 30° 이상, 길이 400ms 이상만 인정한다.
 * startT·endT는 각 반복의 양옆 봉우리 값에서 15° 벗어난 시각과 돌아온 시각이다.
 * 관절이 500ms 넘게 안 보이는 틈에서는 신호를 끊고, 틈에 걸친 반복(끝이 확정되지 않은 쪽)은 버린다.
 * 시작 전·끝난 뒤의 작은 준비 동작은 깊이가 모자라 반복이 되지 않는다.
 * 신호가 없는 설정은 빈 배열이고, 버티기 설정은 사람이 보이는 첫~끝 프레임을 가짜 반복 하나로 낸다.
 * 나눈 뒤 refineRepTimings로 시각을 다시 잡아 앱(카운터 시각을 다듬은 것)과 같은 정의로 맞춘다.
 */
export function segmentReps(frames: KpFrame[], spec: ExerciseSpec, view: View): RepTiming[] {
  void view;
  if (spec.kind === 'hold') {
    const seen = frames.filter((f) => f.kps);
    if (seen.length === 0) return [];
    return [holdPseudoRep(seen[0]!.t, seen[seen.length - 1]!.t)];
  }
  if (!spec.signal) return [];
  const { restSide } = spec.signal;
  // signal.trace가 있으면 그 값, 없으면 joints 세 점(가까운 쪽) 각도
  const trace = smooth(signalTrace(spec.signal, frames));
  if (trace.length < 2) return [];

  // 틈에서 끊은 덩어리들
  const chunks: { pts: Pt[]; startsAtGap: boolean; endsAtGap: boolean }[] = [];
  let from = 0;
  for (let k = 1; k <= trace.length; k++) {
    if (k === trace.length || trace[k]!.t - trace[k - 1]!.t > MAX_GAP_MS) {
      chunks.push({ pts: trace.slice(from, k), startsAtGap: from > 0, endsAtGap: k < trace.length });
      from = k;
    }
  }

  const sign = restSide === 'high' ? 1 : -1;
  const reps: RepTiming[] = [];
  for (const ch of chunks) {
    if (ch.pts.length < 2) continue;
    const v = ch.pts.map((p) => sign * p.deg); // 쉬는 쪽이 클수록 큼
    let ex = extremes(v, !ch.endsAtGap);
    // 틈 바로 뒤의 첫 극값은 동작 중간일 수 있어 버린다
    if (ch.startsAtGap && ex.length > 0 && ex[0]!.i === 0) ex = ex.slice(1);
    ex = mergeShallow(ex, v);
    for (let k = 1; k + 1 < ex.length; k++) {
      const [l, m, r] = [ex[k - 1]!, ex[k]!, ex[k + 1]!];
      if (m.peak || !l.peak || !r.peak) continue;
      const vl = v[l.i]!;
      const vr = v[r.i]!;
      if (Math.min(vl, vr) - v[m.i]! < MIN_DEPTH_DEG) continue;
      let a = l.i;
      while (a < m.i && v[a]! > vl - LEAVE_REST_DEG) a++;
      let b = m.i;
      while (b < r.i && v[b]! < vr - LEAVE_REST_DEG) b++;
      const startT = ch.pts[Math.max(l.i, a - 1)]!.t;
      const endT = ch.pts[b]!.t;
      if (endT - startT < MIN_REP_MS) continue;
      reps.push({ index: reps.length, startT, bottomT: ch.pts[m.i]!.t, endT });
    }
  }
  return refineRepTimings(spec, frames, reps);
}
