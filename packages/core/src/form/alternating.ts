import type { ArmRepTiming, RepTiming, SetSide } from '../session/model';
import { computeRepItems, judgeSet, viewChecks, type RepItem, type SetJudgement, type SkipReason } from './engine';
import type { Side } from './geometry';
import type { KpFrame } from './halpe';
import { refineRepTimings } from './refine';
import type { ExerciseSpec, View } from './spec';

/** geometry.ts의 JOINT_NAMES 순서: 왼쪽 0, 오른쪽 1 */
const SIDE_INDEX: Record<SetSide, Side> = { left: 0, right: 1 };

/** 두 팔 값 중 더 나쁜 쪽. lt/lte면 작은 값, gt/gte면 큰 값, op가 없으면 평균 */
function worse(a: number, b: number, op: string | null): number {
  if (op === 'lt' || op === 'lte') return Math.min(a, b);
  if (op === 'gt' || op === 'gte') return Math.max(a, b);
  return (a + b) / 2;
}

/**
 * 번갈아 세트의 자세 분석. 팔마다 반복 시각을 다듬고 그 팔의 관절로 값을 낸 뒤, 짝 번호가 같은 두 항목을 하나로 합쳐 판정한다.
 * 합친 값은 두 팔 중 더 나쁜 쪽(한쪽만 값이 있으면 그 값, 둘 다 없으면 왼쪽의 건너뛴 이유)이고 bottomT는 짝 반복의 것이다.
 */
export function analyzeAlternatingSet(
  spec: ExerciseSpec,
  view: View,
  frames: KpFrame[],
  armReps: ArmRepTiming[],
  pairReps: RepTiming[],
): { items: RepItem[]; judgement: SetJudgement } {
  const perSide = (['left', 'right'] as const).map((s) => {
    const side = SIDE_INDEX[s];
    const reps = refineRepTimings(spec, frames, armReps.filter((r) => r.side === s), side);
    return computeRepItems(spec, view, frames, reps, side);
  });
  const [left, right] = perSide as [RepItem[], RepItem[]];
  const ops = new Map(
    viewChecks(spec, view).flatMap((c) => (c.kind === 'fatigue' ? [] : [[c.id, c.op] as const])),
  );

  const indexes = [...new Set([...left, ...right].map((it) => it.index))].sort((a, b) => a - b);
  const items: RepItem[] = indexes.map((index) => {
    const l = left.find((it) => it.index === index);
    const r = right.find((it) => it.index === index);
    const values: Record<string, number | null> = {};
    const skipped: Record<string, SkipReason | null> = {};
    for (const [id, op] of ops) {
      const lv = l?.values[id] ?? null;
      const rv = r?.values[id] ?? null;
      if (lv !== null && rv !== null) values[id] = worse(lv, rv, op);
      else values[id] = lv ?? rv;
      skipped[id] = values[id] !== null ? null : (l?.skipped[id] ?? r?.skipped[id] ?? 'lowScore');
    }
    const bottomT = pairReps.find((p) => p.index === index)?.bottomT ?? l?.bottomT ?? r?.bottomT ?? 0;
    return { index, bottomT, values, skipped };
  });

  return { items, judgement: judgeSet(spec, view, items, frames, pairReps) };
}
