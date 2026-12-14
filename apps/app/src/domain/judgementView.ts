import { registerBuiltinSpecs, specFor, type Equipment, type SetJudgement, type SkipReason, type Variant } from '@wom/core';

export type JudgeRow = { index: number; id: string; label: string };
export type GuideRow = { id: string; label: string; hits: number; judged: number; setLevel: boolean };
export type SkippedGroup = { reason: SkipReason; labels: string[] };
export type JudgementView = {
  /** 버티기 운동(매달리기): 반복 대신 세트 전체로 본다 */
  hold: boolean;
  /** 판정(judge) 항목이 걸린 반복마다 한 줄. 반복 순, 같은 반복은 설정 순 */
  judge: JudgeRow[];
  /** 걸린 안내(guide) 항목 */
  guide: GuideRow[];
  /** 걸린 참고(info) 항목. 값만 있는 참고 항목은 걸리지 않으므로 나오지 않는다 */
  info: { id: string; label: string }[];
  /** 판정하지 못한 판정·안내 항목, 이유별 */
  skipped: SkippedGroup[];
};

const SKIP_PHRASES: Record<SkipReason, string> = {
  noPerson: '사람이 보이지 않아',
  lowScore: '관절이 잘 보이지 않아',
  noReference: '바닥이나 봉 위치를 찾지 못해',
  noScale: '몸 크기를 재지 못해',
  notEnoughReps: '반복이 적어',
};

/** 마지막 글자에 받침이 있으면 "은", 없으면 "는" */
const topic = (word: string): string => {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 !== 0 ? '은' : '는';
};

export function skippedLine(g: SkippedGroup): string {
  const names = g.labels.join(', ');
  return `${names}${topic(names)} ${SKIP_PHRASES[g.reason]} 판정하지 못했습니다`;
}

/** 공통 판정 결과(SetJudgement)를 단계별로 나눠 화면에 그릴 줄로 만든다(스쿼트 외 운동용). 도구·방식은 세트 기록의 것 */
export function judgementView(j: SetJudgement, equipment?: Equipment, variant?: Variant): JudgementView {
  registerBuiltinSpecs(); // 멱등
  const spec = specFor(j.exercise, equipment, variant);
  const order = new Map((spec?.checks ?? []).map((c, i) => [c.id, i]));
  const labelOf = (id: string) => spec?.checks.find((c) => c.id === id)?.label ?? id;
  const checks = [...j.checks].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));

  const judge: JudgeRow[] = [];
  const guide: GuideRow[] = [];
  const info: { id: string; label: string }[] = [];
  const skipped = new Map<SkipReason, string[]>();
  for (const c of checks) {
    const label = labelOf(c.id);
    if (c.tier !== 'info' && c.judged === 0 && c.skipped) {
      skipped.set(c.skipped, [...(skipped.get(c.skipped) ?? []), label]);
      continue;
    }
    if (!c.hit) continue;
    if (c.tier === 'judge') {
      const idx = c.hitIndexes.length > 0 ? c.hitIndexes : [1];
      for (const index of idx) judge.push({ index, id: c.id, label });
    } else if (c.tier === 'guide') {
      guide.push({ id: c.id, label, hits: c.hitIndexes.length, judged: c.judged, setLevel: c.hitIndexes.length === 0 });
    } else {
      info.push({ id: c.id, label });
    }
  }
  judge.sort((a, b) => a.index - b.index || (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
  return {
    hold: spec?.kind === 'hold',
    judge,
    guide,
    info,
    skipped: [...skipped].map(([reason, labels]) => ({ reason, labels })),
  };
}
