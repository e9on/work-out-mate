import { computeRepItems, judgeSet, type RepItem } from './engine';
import type { KpFrame } from './halpe';
import { segmentReps } from './segment';
import type { ExerciseSpec, View } from './spec';

export type ReviewClip = {
  source: string;
  id: string;
  view: View;
  label: 'good' | 'bad' | null;
  frames: KpFrame[];
};

export type SkipCounts = { emptyFrames: number; noReps: number; viewNotInSpec: number };

export type LabelRate = { hitRate: number | null; n: number };

export type ReviewCheck = {
  id: string;
  label: string;
  /** 값을 낸 반복 ÷ 전체 반복 */
  judgedRate: number;
  /** 값이 있는 영상 중 걸린 영상 비율. 값 있는 영상이 없으면 null */
  hitRate: number | null;
  values: { p10: number | null; p50: number | null; p90: number | null };
  byLabel?: { good: LabelRate; bad: LabelRate };
};

export type ReviewReport = {
  exercise: string;
  nClips: number;
  /** 반복을 나눠 판정에 쓴 영상 수 */
  nUsed: number;
  nSkipped: SkipCounts;
  nReps: number;
  /** 기준 물체 추정에 성공한 영상 비율. 기준 물체가 필요한 항목이 없으면 null */
  referenceOkRate: number | null;
  checks: ReviewCheck[];
};

function percentile(xs: number[], q: number): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

type Acc = { judged: number; total: number; clipsJudged: number; clipsHit: number; values: number[]; good: [number, number]; bad: [number, number] };

/** 영상 여러 개를 반복 나누기 → 판정해 항목별로 모은다. 순수 계산이라 파일을 읽지 않는다. */
export function reviewClips(spec: ExerciseSpec, clips: ReviewClip[]): ReviewReport {
  const nSkipped: SkipCounts = { emptyFrames: 0, noReps: 0, viewNotInSpec: 0 };
  const acc = new Map<string, Acc>();
  let nUsed = 0;
  let nReps = 0;
  let refClips = 0;
  let refOk = 0;
  let anyLabel = false;

  for (const clip of clips) {
    if (!clip.frames.some((f) => f.kps)) {
      nSkipped.emptyFrames++;
      continue;
    }
    if (!spec.views.some((v) => v.view === clip.view)) {
      nSkipped.viewNotInSpec++;
      continue;
    }
    const reps = segmentReps(clip.frames, spec, clip.view);
    if (reps.length === 0) {
      nSkipped.noReps++;
      continue;
    }
    nUsed++;
    nReps += reps.length;
    const items: RepItem[] = computeRepItems(spec, clip.view, clip.frames, reps);
    const judgement = judgeSet(spec, clip.view, items, clip.frames, reps);
    if (clip.label) anyLabel = true;

    const viewIds = spec.views.find((v) => v.view === clip.view)!.checks;
    const contactIds = spec.checks.filter((c) => c.kind === 'contact' && viewIds.includes(c.id)).map((c) => c.id);
    if (contactIds.length > 0) {
      refClips++;
      if (!items.some((it) => contactIds.some((id) => it.skipped[id] === 'noReference'))) refOk++;
    }

    for (const r of judgement.checks) {
      const a = acc.get(r.id) ?? { judged: 0, total: 0, clipsJudged: 0, clipsHit: 0, values: [], good: [0, 0], bad: [0, 0] };
      a.judged += r.judged;
      a.total += r.total;
      const perRep = items.flatMap((it) => {
        const v = it.values[r.id];
        return v === null || v === undefined || !Number.isFinite(v) ? [] : [v];
      });
      a.values.push(...(perRep.length > 0 ? perRep : r.value !== null && Number.isFinite(r.value) ? [r.value] : []));
      if (r.judged > 0) {
        a.clipsJudged++;
        if (r.hit) a.clipsHit++;
        if (clip.label) {
          const slot = clip.label === 'good' ? a.good : a.bad;
          slot[0]++;
          if (r.hit) slot[1]++;
        }
      }
      acc.set(r.id, a);
    }
  }

  const checks: ReviewCheck[] = spec.checks.flatMap((c) => {
    const a = acc.get(c.id);
    if (!a) return [];
    const lr = ([n, hit]: [number, number]): LabelRate => ({ hitRate: n === 0 ? null : hit / n, n });
    const check: ReviewCheck = {
      id: c.id,
      label: c.label,
      judgedRate: a.total === 0 ? 0 : a.judged / a.total,
      hitRate: a.clipsJudged === 0 ? null : a.clipsHit / a.clipsJudged,
      values: { p10: percentile(a.values, 0.1), p50: percentile(a.values, 0.5), p90: percentile(a.values, 0.9) },
    };
    if (anyLabel) check.byLabel = { good: lr(a.good), bad: lr(a.bad) };
    return [check];
  });

  return {
    exercise: spec.id,
    nClips: clips.length,
    nUsed,
    nSkipped,
    nReps,
    referenceOkRate: refClips === 0 ? null : refOk / refClips,
    checks,
  };
}
