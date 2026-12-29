import type { ExerciseId, ExerciseSpec, FailedSet, RepItem, SetJudgement, SetLog, Variant } from '@wom/core';
import { collapseOf, median, toSummaryCheck } from '@wom/core';

/** 실패 결론을 만들지 않는 운동: 네거티브(내려오기만 한다)·노르딕 컬(처음에는 짧은 범위로 한다) */
const NOT_FAILURE_EXERCISES = new Set<ExerciseId>(['negative', 'nordicCurl']);
/** 앱 기준: 그 세트 앞 쉬는 시간이 같은 블록의 다른 쉬는 시간 중앙값의 이 배수보다 짧으면 짧았던 것으로 본다(숫자 근거 없음) */
export const REST_SHORT_RATIO = 0.7;
/** 쉬는 시간을 견줄 다른 쉬는 시간의 최소 개수 */
const MIN_OTHER_RESTS = 2;
/** 마지막 반복 창의 크기(마지막 3회) */
const WINDOW = 3;
/** 이 횟수보다 적게 하면 창이 곧 세트 전부라 "마지막에 무너짐"을 가르지 않는다 */
const LATE_MIN_DONE = 4;
/** 창 안에서 이만큼 걸려야 무너진 것으로 본다(한 번은 관절 각도 튐일 수 있다) */
const MIN_WINDOW_HITS = 2;

/** 루틴 세트 번호(1부터). 한쪽 운동은 하위 세트 setIndex 2n−2(왼)·2n−1(오)가 세트 n이다 */
const setNoOf = (s: SetLog) => (s.side !== undefined ? Math.floor(s.setIndex / 2) : s.setIndex) + 1;

/** 세트 분석 중 실패 자세에 쓰는 것: 공통 판정 결과와 반복별 항목 값 */
export type JudgedSet = { judgement: SetJudgement; items?: RepItem[] };

type Cand = { posture: 'late' | 'early'; judge: boolean; order: number; check: NonNullable<FailedSet['postureCheck']> };

/** 걸린 반복 번호에 이어진 두 번이 있는가 */
const hasRun = (idx: number[]) => idx.some((i) => idx.includes(i + 1));

/**
 * 한 세트의 자세: 판정·안내 단계의 반복별 항목만 본다(hitIndexes는 반복 번호, 1부터).
 * 창 = 마지막 min(3, done)회. early = 앞 반복의 절반 이상에서 걸림(3회 이하면 창 안 2회 이상)으로, 모든 항목에서 본다.
 * late와 "자세를 지킴(kept)"은 창 안 반복의 절반 이상을 판정한 항목만 본다(반복별 값이 null이면 판정 못 한 반복).
 * late = 4회 이상 했고 창 안에서 연속 2회 이상 걸렸고 앞 반복에서는 안 걸림. early가 late보다 먼저다.
 * 후보가 없을 때: 세트에서는 판정했는데 창에서만 판정이 모자란 항목이 있거나(마지막 반복을 못 봄) 창을 판정한 항목이 없으면 none,
 * 아니면 kept. 세트 내내 판정 못 한 항목(그 각도에서 못 보는 항목, judged 0)은 이 판단에 넣지 않는다.
 * 여러 항목이면 early 먼저, 짧아지는 쪽(shortened, 실패 직전에 흔한 모습이라 "자세를 지킴" 갈래)이 아닌 것 먼저,
 * 판정(judge) 먼저, 창 안 걸린 수가 많은 쪽, 설정 순서 앞쪽.
 */
function postureOf(spec: ExerciseSpec | null, a: JudgedSet | null, done: number): Pick<FailedSet, 'posture' | 'postureCheck'> {
  if (!spec || !a?.items || done <= 0) return { posture: 'none' };
  const { judgement: j, items } = a;
  const window = Math.min(WINDOW, done);
  const from = done - window + 1;
  const earlier = done - window;
  const winItems = items.filter((it) => it.index >= from && it.index <= done);
  const cands: Cand[] = [];
  let judgedAny = false;
  let windowMissed = false;
  spec.checks.forEach((c, order) => {
    const r = j.checks.find((x) => x.id === c.id);
    const collapse = collapseOf(c.id);
    if (c.tier === 'info' || !r || !collapse) return;
    const sc = toSummaryCheck(c, r);
    if (sc.kind !== 'perRep') return;
    const hits = r.hitIndexes.filter((i) => i >= 1 && i <= done);
    const inWin = hits.filter((i) => i >= from);
    const before = hits.length - inWin.length;
    const check = { id: c.id, label: sc.label, collapse, hitInWindow: inWin.length, window };
    const judge = c.tier === 'judge';
    const early = done < LATE_MIN_DONE ? inWin.length >= MIN_WINDOW_HITS : before > 0 && before * 2 >= earlier;
    if (early) {
      cands.push({ posture: 'early', judge, order, check });
      return;
    }
    const judgedInWin = winItems.filter((it) => it.values[c.id] != null).length;
    if (judgedInWin * 2 < window) {
      if (r.judged > 0) windowMissed = true;
      return;
    }
    judgedAny = true;
    const late = done >= LATE_MIN_DONE && before === 0 && inWin.length >= MIN_WINDOW_HITS && hasRun(inWin);
    if (late) cands.push({ posture: 'late', judge, order, check });
  });
  cands.sort((a, b) => Number(b.posture === 'early') - Number(a.posture === 'early')
    || Number(a.check.collapse === 'shortened') - Number(b.check.collapse === 'shortened')
    || Number(b.judge) - Number(a.judge)
    || b.check.hitInWindow - a.check.hitInWindow
    || a.order - b.order);
  const top = cands[0];
  if (top) return { posture: top.posture, postureCheck: top.check };
  return { posture: judgedAny && !windowMissed ? 'kept' : 'none' };
}

/**
 * 루틴 세트마다 앞 쉬는 시간(세트의 첫 하위 세트 restTakenMs). 블록 첫 세트 앞은 앞 운동에서 넘어온 시간이라 넣지 않는다.
 * 한쪽 운동의 오른쪽 하위 세트 앞은 쪽을 바꾸는 시간이라 넣지 않는다.
 */
function restsBySetNo(sets: SetLog[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of sets) {
    const no = setNoOf(s);
    if (no === 1 || out.has(no) || s.restTakenMs === null) continue;
    out.set(no, s.restTakenMs);
  }
  return out;
}

function restShortOf(rests: Map<number, number>, setNo: number): boolean {
  const mine = rests.get(setNo);
  const others = [...rests.entries()].filter(([no]) => no !== setNo).map(([, ms]) => ms);
  const mid = others.length >= MIN_OTHER_RESTS ? median(others) : null;
  return mine !== undefined && mid !== null && mine < REST_SHORT_RATIO * mid;
}

export type FailedSetsInfo = { failedSets: FailedSet[]; setsMetTarget: boolean[] };

/**
 * 블록(setIndex 순서)의 실패 세트: 반복 목표 세트 중 사용자가 "실패 지점 도달"을 고른 것만(루틴 세트·쪽 순서).
 * 없거나 실패 결론을 만들지 않는 운동·방식(네거티브·노르딕 컬·번갈아 방식)이면 null.
 * analysisOf는 그 세트의 공통 판정 결과와 반복별 값(분석이 없으면 null), spec은 블록의 운동 설정(알 수 없으면 null).
 */
export function failedSetsOf(
  sets: SetLog[],
  exercise: ExerciseId,
  variant: Variant | undefined,
  spec: ExerciseSpec | null,
  analysisOf: (s: SetLog) => JudgedSet | null,
): FailedSetsInfo | null {
  if (NOT_FAILURE_EXERCISES.has(exercise) || variant === 'alternating') return null;
  const rests = restsBySetNo(sets);
  const failedSets = sets.flatMap((s): FailedSet[] => {
    if (s.target.kind !== 'reps' || s.shortEnd !== 'failure') return [];
    const setNo = setNoOf(s);
    return [{
      setNo, ...(s.side ? { side: s.side } : {}), targetReps: s.target.reps, done: s.count,
      ...postureOf(spec, analysisOf(s), s.count), restShort: restShortOf(rests, setNo),
    }];
  });
  if (failedSets.length === 0) return null;
  const total = Math.max(...sets.map(setNoOf));
  const setsMetTarget = Array.from({ length: total }, (_, i) => {
    const subs = sets.filter((s) => setNoOf(s) === i + 1);
    return subs.length > 0 && subs.every((s) => s.target.kind === 'reps' && s.count >= s.target.reps);
  });
  return { failedSets, setsMetTarget };
}
