import { isExerciseId } from '../exercises/definitions';
import { safetyNote } from '../exercises/equipment';
import { resolveItem } from '../exercises/resolveItem';
import type { Equipment } from '../form/spec';
import { iga } from '../josa';
import { coachSubject } from './items';
import type { ExerciseSummary, FailedSet } from './types';

/**
 * 실패 결론(2026-12-30, 근거 보고서 "실패 근처 자세 무너짐 근거"의 갈래 ①~⑤와 덧붙임 ⑦⑧⑨).
 * 결론은 "[안전 안내] 사실. 자세. 권유. [덧붙임]" 순서다. 숫자는 세트 기록 값만 쓴다.
 */

/** 앱 기준: 목표보다 3회 이상 모자라면 무게(횟수)가 무거웠던 것으로 본다. */
const SHORT_MANY = 3;
/** 위험 운동 안내가 안전 바를 말할 때만 "안전 바를 쓸 수 없는 날에는…"을 붙인다. */
const SAFETY_BAR = '안전 바';
const SIDE_NAME = { left: '왼쪽', right: '오른쪽' } as const;

/** 요약의 도구(도구 칸 없는 옛 요약은 무게로 해석한다). 모르는 운동 id는 null. */
export function summaryEquipment(s: Pick<ExerciseSummary, 'exercise' | 'equipment' | 'weightKg'>): Equipment | null {
  if (!isExerciseId(s.exercise)) return null;
  return resolveItem({ exercise: s.exercise, equipment: s.equipment, weightKg: s.weightKg ?? undefined }).equipment;
}

/** 실패 지점까지 하지 말라고 안내하는 운동·도구(바벨 벤치·바벨 스쿼트)의 안내. 아니면 null. */
function failureSafetyNote(s: ExerciseSummary): string | null {
  const eq = summaryEquipment(s);
  const note = eq && isExerciseId(s.exercise) ? safetyNote(s.exercise, eq) : null;
  return note?.includes('실패 지점') ? note : null;
}

const shortOf = (f: FailedSet) => f.targetReps - f.done;
/** 목표를 채우고(마지막 반복에서) 실패 지점에 도달한 세트 */
const metTarget = (f: FailedSet) => shortOf(f) <= 0;

/** 기준 세트: 가장 많이 모자란 세트(같으면 앞 세트). */
function referenceSet(sets: FailedSet[]): FailedSet {
  return sets.reduce((best, f) => (shortOf(f) > shortOf(best) ? f : best));
}

/**
 * F: "목표 10회 중 9회를 하고 10번째 시도에서 실패했습니다", 목표를 채운 세트는 "목표 10회를 모두 채우며 실패 지점까지 갔습니다"(하나도 못 했으면 "목표 10회 중 첫 시도에서 실패했습니다").
 * 실패 세트가 둘 이상이면 앞에 "2세트에서 "(한쪽 운동은 "2세트 왼쪽에서 ").
 */
function factSentence(ref: FailedSet, many: boolean): string {
  const where = many ? `${ref.setNo}세트${ref.side ? ` ${SIDE_NAME[ref.side]}` : ''}에서 ` : '';
  if (metTarget(ref)) return `${where}목표 ${ref.targetReps}회를 모두 채우며 실패 지점까지 갔습니다`;
  const what = ref.done > 0 ? `${ref.done}회를 하고 ${ref.done + 1}번째 시도에서` : '첫 시도에서';
  return `${where}목표 ${ref.targetReps}회 중 ${what} 실패했습니다`;
}

/**
 * "{항목 반복}": 반복 운동 주어의 끝 "횟수"를 "반복"으로("충분히 앉지 못한 반복"). 표에 없는 항목은 coachSubject가 이미 "… 반복"을 낸다.
 * 그 밖의 주어는 "{주어}가 나온 반복"("좌우 높이 차이가 나온 반복").
 */
function repSubject(exercise: string, c: { id: string; label: string }): string {
  const sub = coachSubject(exercise, c);
  if (sub.endsWith('횟수')) return `${sub.slice(0, -2)}반복`;
  if (sub.endsWith(' 반복')) return sub;
  return `${sub}${iga(sub)} 나온 반복`;
}

/** 권유 갈래: stopEarly ②-가·②-다 / fixFirst ④ / keepTarget ②-나·③·⑤ */
type AdviceKind = 'stopEarly' | 'fixFirst' | 'keepTarget';
/** brokenId: 자세가 무너진 항목(②-가·②-다·④). 근육이 늘어나는 구간을 지킨 ②-나는 무너진 것으로 보지 않는다. */
type Posture = { sentence: string; advice: AdviceKind; brokenId: string | null };

const KEPT_STIMULUS = '실패 근처까지 간 세트라 근육에 주는 자극은 충분합니다';

function postureOf(exercise: string, f: FailedSet): Posture {
  const pc = f.postureCheck;
  if (f.posture === 'kept' || f.posture === 'none' || !pc) {
    const sentence = f.posture === 'kept' ? `마지막까지 자세를 지켰습니다. ${KEPT_STIMULUS}` : KEPT_STIMULUS;
    return { sentence, advice: 'keepTarget', brokenId: null };
  }
  const sub = repSubject(exercise, pc);
  const s = `${sub}${iga(sub)}`;
  if (f.posture === 'early') {
    return { sentence: `앞 반복부터 ${s} 나왔습니다. 실패 지점보다 자세를 먼저 맞추는 것이 중요합니다`, advice: 'fixFirst', brokenId: pc.id };
  }
  const n = `마지막 ${pc.window}회 중 ${pc.hitInWindow}회`;
  if (pc.collapse === 'lengthened') return { sentence: `${s} ${n} 나와 그 반복부터 실패 지점으로 봅니다`, advice: 'stopEarly', brokenId: pc.id };
  if (pc.collapse === 'shortened') return { sentence: `${s} ${n} 나왔지만 근육이 늘어나는 구간은 지켰습니다`, advice: 'keepTarget', brokenId: null };
  return { sentence: `${s} ${n} 나왔습니다. 지친 끝에 흔히 나오는 변화입니다`, advice: 'stopEarly', brokenId: pc.id };
}

function adviceSentence(kind: AdviceKind, short: number, weighted: boolean): string {
  const many = short >= SHORT_MANY;
  switch (kind) {
    case 'stopEarly':
      if (!many) return '다음에는 그 자세가 나오기 시작하면 세트를 끝내시길 바랍니다';
      return weighted
        ? '다음 운동은 무게를 한 단계 내려 자세를 지킨 채 목표 횟수를 채워 보시길 바랍니다'
        : '다음 운동은 목표 횟수를 줄여 끝까지 같은 자세로 하시길 바랍니다';
    case 'fixFirst':
      return weighted ? '다음 운동은 무게를 한 단계 내려 자세를 지키시길 바랍니다' : '다음 운동은 쉬운 방식으로 바꿔 자세를 지키시길 바랍니다';
    case 'keepTarget':
      if (!many) return weighted ? '다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다' : '다음 운동도 목표 횟수를 채워 보시길 바랍니다';
      return weighted
        ? '무게가 무거웠던 것으로 보입니다. 다음 운동은 무게를 한 단계 내려 목표 횟수를 채워 보시길 바랍니다'
        : '다음 운동은 목표 횟수를 줄여 보시길 바랍니다';
  }
}

/** 같은 쪽에서 세트 번호가 이어진 가장 긴 실패 묶음(2세트 이상). 같은 길이면 먼저 나온 것. */
function longestRun(sets: FailedSet[]): { side?: FailedSet['side']; from: number; to: number } | null {
  let best: { side?: FailedSet['side']; from: number; to: number } | null = null;
  for (const side of [...new Set(sets.map((f) => f.side))]) {
    const nos = [...new Set(sets.filter((f) => f.side === side).map((f) => f.setNo))].sort((a, b) => a - b);
    let from = nos[0]!;
    for (let i = 1; i <= nos.length; i++) {
      if (i < nos.length && nos[i] === nos[i - 1]! + 1) continue;
      const to = nos[i - 1]!;
      if (to > from && (!best || to - from > best.to - best.from)) best = { ...(side ? { side } : {}), from, to };
      if (i < nos.length) from = nos[i]!;
    }
  }
  return best;
}

/**
 * 덧붙임 하나(⑧ 연속 실패 > ⑦ 첫 세트·마지막 세트 실패 > ⑨ 짧은 쉬는 시간). 없으면 null.
 * ⑦-2 "계획대로 끝까지 한 운동"은 자세를 지킨 갈래(②-나·③·⑤)이고 1회 이상 했을 때만 쓴다(plannedEnd).
 */
function extraSentence(sets: FailedSet[], met: boolean[], ref: FailedSet, weighted: boolean, plannedEnd: boolean): string | null {
  // "횟수가 준 것"은 목표에 못 미친 세트끼리만 말한다(목표를 채우고 실패한 세트는 횟수가 줄지 않았다)
  const run = longestRun(sets.filter((f) => !metTarget(f)));
  if (run) {
    const who = run.side ? `${SIDE_NAME[run.side]}은 ` : '';
    return `${who}${run.from}세트부터 ${run.to}세트까지 연달아 실패했습니다. 횟수가 준 것은 쌓인 피로 때문으로 보입니다`;
  }
  if (met.length > 1 && sets.some((f) => f.setNo === 1)) {
    return weighted
      ? '첫 세트부터 실패하면 같은 무게로 이어 갈 때 다음 세트 횟수가 더 줄어드는 것이 보통입니다'
      : '첫 세트부터 실패하면 이어 가는 세트의 횟수가 더 줄어드는 것이 보통입니다';
  }
  if (plannedEnd && met.length >= 2 && sets.every((f) => f.setNo === met.length) && met.slice(0, -1).every(Boolean)) {
    return '앞 세트는 목표를 채우고 마지막 세트에서 실패했으니 계획대로 끝까지 한 운동입니다';
  }
  if (ref.restShort) return '이 세트 앞의 쉬는 시간이 다른 세트보다 짧았습니다. 다음에는 쉬는 시간을 넉넉히 두시길 바랍니다';
  return null;
}

export type FailureConclusion = {
  /** 위험 운동(안전 안내가 실패 지점을 막는 운동·도구): 촬영 결론 바로 뒤에 온다 */
  risky: boolean;
  /** 사실 문장 F. 실패보다 앞선 자세 결론 앞에 붙인다 */
  fact: string;
  결론: string;
  /** 근거를 고를 항목(무너진 항목). 자세를 지킨 갈래는 비어 있다 */
  checkIds: string[];
  /** 근거에 "실패 가까이" 문장("가벼운 무게로도")을 붙일지: 자세를 지킨 갈래, 무게를 든 운동, 위험 운동 아님(모두 좋아짐과 같은 기준) */
  failureEvidence: boolean;
  forbidden: string[];
};

/** 무게를 더 올리라는 말(실패한 세트 뒤에는 하지 않는다). */
const NO_LOAD_UP = ['무게를 더하', '무게를 올려 보', '무게를 더 올리'];

/** 요약의 실패 세트로 만든 실패 결론. 실패 세트가 없으면 null. */
export function failureConclusion(s: ExerciseSummary): FailureConclusion | null {
  const sets = s.failedSets ?? [];
  if (sets.length === 0) return null;
  const ref = referenceSet(sets);
  const fact = factSentence(ref, sets.length > 1);
  const note = failureSafetyNote(s);
  const posture = postureOf(s.exercise, ref);
  const weighted = s.weightKg !== null;
  const parts = [
    ...(note ? [note.replace(/\.$/, '')] : []),
    fact,
    posture.sentence,
    adviceSentence(posture.advice, shortOf(ref), weighted),
    ...(note?.includes(SAFETY_BAR) ? ['안전 바를 쓸 수 없는 날에는 마지막 세트도 실패 직전에 멈추시길 바랍니다'] : []),
  ];
  const extra = extraSentence(sets, s.setsMetTarget ?? [], ref, weighted, posture.brokenId === null && ref.done > 0);
  if (extra) parts.push(extra);
  return {
    risky: note !== null,
    fact,
    결론: parts.join('. '),
    checkIds: posture.brokenId ? [posture.brokenId] : [],
    failureEvidence: note === null && posture.brokenId === null && weighted,
    forbidden: [...NO_LOAD_UP, ...(posture.brokenId ? ['마지막까지 자세를 지켰'] : [])],
  };
}
