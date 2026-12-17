import { registerBuiltinSpecs, specFor, type Equipment, type SetJudgement, type Variant } from '@wom/core';
import type { SetAnalysis } from '../form/types';
import { FINDING_NAMES } from './formPhrases';

export type KindChip = { kind: string; label: string };

/**
 * 이 반복의 AI 지적 칩(종류별 한 번). 스쿼트(또는 운동·판정이 없을 때)는 옛 지적,
 * 다른 운동은 그 반복에 걸린 판정(judge) 항목이다. cur는 반복 번호.
 */
export function flagsOf(
  judgement: SetJudgement | null,
  findings: SetAnalysis['findings'],
  cur: number,
  exercise: string | undefined,
  equipment: Equipment | undefined,
  variant: Variant | undefined,
): KindChip[] {
  const judged = exercise !== undefined && exercise !== 'squat' && judgement !== null;
  return judged
    ? (() => {
        registerBuiltinSpecs(); // 멱등
        const spec = specFor(judgement.exercise, judgement.exercise === exercise ? equipment : undefined, judgement.exercise === exercise ? variant : undefined);
        return judgement.checks
          .filter((c) => c.tier === 'judge' && c.hit && c.hitIndexes.includes(cur))
          .map((c) => ({ kind: c.id, label: spec?.checks.find((x) => x.id === c.id)?.label ?? c.id }));
      })()
    : [...new Set(findings.filter((f) => f.index === cur).map((f) => f.kind))].map((k) => ({ kind: k, label: FINDING_NAMES[k] }));
}
