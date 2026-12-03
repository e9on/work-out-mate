import type { SetAnalysis, SetKey } from '../form/types';
import type { FindingKind } from '@wom/core';
import { FINDING_NAMES } from './formPhrases';

/** kinds: 이 줄에 묶인 지적 종류(shallow는 세트 조언). 보기에서 첫 반복을 찾는 데 쓴다 */
export type FindingSummaryRow = { label: string; kinds: (FindingKind | 'shallow')[]; count: number; topSet: number; topKey: SetKey; setsWithAny: number };

/** 깊이 부족은 지적이 아니라 세트 조언(shallow)으로 나오므로 같은 문구로 센다 */
export const SHALLOW_LABEL = '깊이 부족';

/** 요약 줄 아래 설명: 한 세트에만 있으면 "N세트에서 나왔습니다", 아니면 "N세트에 가장 많았습니다" */
export const summaryHint = (r: FindingSummaryRow): string => (r.setsWithAny === 1 ? `${r.topSet}세트에서 나왔습니다` : `${r.topSet}세트에 가장 많았습니다`);

/**
 * 세트별 분석을 종류별로 묶는다. 지적(findings)은 kind별 개수, shallow 조언은 count.
 * fastDescent·squatBias는 넣지 않는다. 세트는 키(운동 순서+세트 순서)로 구분하고,
 * keyToSet은 보여 줄 세트 번호(1부터)만 정한다. topKey는 가장 많은 세트의 키다.
 */
export function summarizeFindings(analyses: SetAnalysis[], keyToSet: (key: SetKey) => number): FindingSummaryRow[] {
  const bySet = new Map<string, Map<SetKey, number>>();
  const kindsOf = new Map<string, Set<FindingKind | 'shallow'>>();
  const add = (label: string, kind: FindingKind | 'shallow', set: SetKey, n: number) => {
    if (n <= 0) return;
    kindsOf.set(label, (kindsOf.get(label) ?? new Set()).add(kind));
    const m = bySet.get(label) ?? new Map<SetKey, number>();
    m.set(set, (m.get(set) ?? 0) + n);
    bySet.set(label, m);
  };
  for (const a of analyses) {
    const set = a.key;
    for (const f of a.findings) add(FINDING_NAMES[f.kind], f.kind, set, 1);
    for (const n of a.notes) if (n.kind === 'shallow') add(SHALLOW_LABEL, 'shallow', set, n.count);
  }
  const rows: FindingSummaryRow[] = [];
  for (const [label, m] of bySet) {
    let topKey: SetKey | null = null;
    let top = 0;
    let count = 0;
    // 같은 수면 앞 세트를 쓴다(세트 번호 순, 같으면 키 순)
    for (const [key, n] of [...m].sort((x, y) => keyToSet(x[0]) - keyToSet(y[0]) || (x[0] < y[0] ? -1 : 1))) {
      count += n;
      if (n > top) {
        top = n;
        topKey = key;
      }
    }
    rows.push({ label, kinds: [...kindsOf.get(label)!], count, topSet: keyToSet(topKey!), topKey: topKey!, setsWithAny: m.size });
  }
  return rows.sort((x, y) => y.count - x.count || x.label.localeCompare(y.label, 'ko'));
}
