import type { FindingKind } from '@wom/core';
import type { RepLabel, SetKey } from '../form/types';

/** 한 반복에 AI 판정 하나(맞음/틀림)를 더한 라벨. 같은 종류의 이전 판정은 바꾸고 나머지는 그대로 둔다 */
export function withVerdict(old: RepLabel | undefined, at: { sessionId: string; setKey: SetKey; index: number }, kind: FindingKind, agree: boolean): RepLabel {
  return {
    key: `${at.setKey}#${at.index}`,
    sessionId: at.sessionId,
    setKey: at.setKey,
    index: at.index,
    verdicts: [...(old?.verdicts ?? []).filter((v) => v.kind !== kind), { kind, agree }],
    manual: old?.manual ?? [],
    normal: old?.normal ?? false,
    note: old?.note ?? '',
    updatedAt: Date.now(),
  };
}
