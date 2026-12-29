import { equipmentsOf, inV2CoachScope, isUnilateral } from '../../exercises/equipment';
import type { ExerciseId } from '../../exercises/definitions';
import { buildCoachFacts, coachFixId, meaningfulHit } from '../buildFacts';
import { coachUserMessage } from '../prompt';
import { isGraded } from '../shared';
import {
  coachTargets, factsKey, mulberry32, synthPair, targetKey, targetSetup,
  type CoachTarget, type ExerciseDist, type InputRow, type Rng, type SummaryPair,
} from './synth';
import { pad2 } from './pad2';
import type { CoachFacts, ConclusionKind, ExerciseSummary } from '../types';

/**
 * 평가 세트 D(40개, coach-v4 T4). 옛 세트 A·B·C에 없던 약한 경우를 모은다(.superpowers/sdd/coach-v4/fable-eval-audit.md 5절 제안).
 * 모든 줄은 진짜 buildCoachFacts를 거친다. 조건(cond)마다 대상을 돌아가며 쌍을 만들고, 조건 판정(ok)이 참인 첫 쌍을 쓴다.
 * 몇 조건은 만든 쌍을 앱에서 나올 수 있는 모양으로 바꾼다(걸림 지우기, 촬영 분석 없음, 판정 못 한 반복 딱 절반, 방식·도구 바뀜, 무게 올림).
 * 같은 시드·같은 exclude면 같은 결과다.
 */

/** 조건 하나. targets로 고를 수 있는 대상을 거르고, make로 쌍을 만들고, ok로 조건을 확인한다. */
type DCond = {
  cond: string;
  group: string;
  /** 사람이 읽는 조건 설명 */
  label: string;
  targets: (t: CoachTarget) => boolean;
  make: (t: CoachTarget, g: Gen) => SummaryPair | null;
  ok: (f: CoachFacts, p: SummaryPair) => boolean;
  /** 맞는 것이 있으면 1세트 3~6회 기록을 먼저 고른다 */
  preferShort?: boolean;
};

type Gen = { rng: Rng; dists: Record<string, ExerciseDist[]> };

const specOf = (t: CoachTarget) => targetSetup(t).spec;
const isHold = (t: CoachTarget) => specOf(t).kind === 'hold';
const gradedOf = (t: CoachTarget) => specOf(t).checks.filter(isGraded);
const hasGraded = (t: CoachTarget) => gradedOf(t).length > 0;
const hasJudge = (t: CoachTarget) => gradedOf(t).some((c) => c.tier === 'judge');
const hasGuide = (t: CoachTarget) => gradedOf(t).some((c) => c.tier === 'guide');
const weighted = (t: CoachTarget) => targetSetup(t).ctx.wr !== undefined;
const uni = (t: CoachTarget) => isUnilateral(t.exercise, t.equipment, t.variant);
/** 맨몸 반복 운동(무게 없음, 버티기 아님, 판정 항목 있음) */
const bodyRep = (t: CoachTarget) => !weighted(t) && !isHold(t) && hasGraded(t);
/** 2026-12-11 뒤에 더한 운동(계획 2 범위 밖) */
export const isNewExercise = (ex: ExerciseId) => !equipmentsOf(ex).some((e) => inV2CoachScope(ex, e));

const pair = (t: CoachTarget, g: Gen, kind: ConclusionKind): SummaryPair | null => {
  const { spec, ctx } = targetSetup(t);
  return synthPair(spec, g.dists[spec.id] ?? null, g.rng, kind, ctx);
};
const pickKind = (g: Gen, ks: ConclusionKind[]) => ks[Math.floor(g.rng() * ks.length)]!;

const anyHitOf = (s: ExerciseSummary) => s.checks.some((c) => c.tier !== 'info' && c.judged > 0 && c.hit > 0);
const meaningful = (s: ExerciseSummary) => s.checks.filter((c) => meaningfulHit(s, c));
const fixOf = (p: SummaryPair) => {
  const id = coachFixId(p.today, p.last);
  return id ? p.today.checks.find((c) => c.id === id) ?? null : null;
};
const hasWeightLead = (f: CoachFacts, verb: '올렸습니다' | '내렸습니다') => f.결론.startsWith('무게를') && f.결론.split('. ')[0]!.endsWith(verb);
/** 1세트 3~6회(버티기 아님) */
const isShortRecord = (s: ExerciseSummary) => s.heldSec === null && s.repsPerSet.length === 1 && s.repsPerSet[0]! <= 6;

/** 판정·안내 항목의 걸림을 모두 지운다(오늘만). */
const clearHits = (s: ExerciseSummary): ExerciseSummary => ({ ...s, checks: s.checks.map((c) => (c.tier === 'info' ? c : { ...c, hit: 0 })) });
/** 촬영 분석이 없는 기록(앱 summarize: 분석이 없으면 checks [] · unjudged null). */
const noAnalysis = (s: ExerciseSummary): ExerciseSummary => ({ ...s, checks: [], unjudged: null });
/** 판정 못 한 반복을 딱 절반으로(촬영 결론 문턱 50% 초과의 바로 아래 경계). 반복 합이 홀수면 null. */
function halfUnjudged(s: ExerciseSummary): ExerciseSummary | null {
  const total = s.repsPerSet.reduce((a, b) => a + b, 0);
  if (total < 6 || total % 2 !== 0) return null;
  const count = total / 2;
  const room = total - count;
  return {
    ...s,
    unjudged: { count, total },
    checks: s.checks.map((c) => {
      const judged = Math.min(c.judged, room);
      return { ...c, judged, hit: c.kind === 'perRep' ? Math.min(c.hit, judged) : c.hit };
    }),
  };
}
/** 같은 운동·같은 도구의 다른 방식 대상 */
const variantSibling = (t: CoachTarget) => coachTargets('all').find((x) => x.exercise === t.exercise && x.equipment === t.equipment && x.variant !== t.variant);
/** 'MM/DD'에서 n일 앞 날짜(달을 넘기면 앞 달 28일 기준으로 센다). 늘 오늘보다 앞이다. */
export function daysBefore(date: string, n: number): string {
  let [m, d] = date.split('/').map(Number) as [number, number];
  d -= n;
  while (d < 1) {
    m = m === 1 ? 12 : m - 1;
    d += 28;
  }
  return `${pad2(m)}/${pad2(d)}`;
}
/** 다른 대상의 요약을 지난번으로 쓴다(날짜는 오늘보다 3일 앞, T4 수정 1회차 Minor 7: 같은 날이 되지 않게). */
function lastFrom(t: CoachTarget, today: ExerciseSummary, g: Gen): ExerciseSummary | null {
  const p = pair(t, g, pickKind(g, ['keepGoing', 'stillHit', 'judgeWorse', 'guideWorse']));
  const src = p?.last ?? p?.today;
  if (!src) return null;
  return { ...src, date: daysBefore(today.date, 3) };
}
/** 지난번 기록의 판정 못 한 반복을 절반 넘게(앱에서 지난번이 촬영 결론이었던 기록). 판정한 반복은 남은 반복 안으로 줄인다. */
function mostlyUnjudged(s: ExerciseSummary): ExerciseSummary | null {
  const total = s.repsPerSet.reduce((a, b) => a + b, 0);
  if (total < 6) return null;
  const count = Math.ceil(total * 0.7);
  const room = total - count;
  return {
    ...s,
    unjudged: { count, total },
    checks: s.checks.map((c) => {
      const judged = Math.min(c.judged, room);
      return { ...c, judged, hit: c.kind === 'perRep' ? Math.min(c.hit, judged) : c.hit };
    }),
  };
}
/** 반복별 항목의 걸림 비율 */
const rateOf = (c: { hit: number; judged: number }) => c.hit / c.judged;

const first = (f: CoachFacts) => f.kind === 'first';

export const D_CONDS: DCond[] = [
  // 첫 기록 6
  { cond: 'first_judgeHit', group: '첫 기록', label: '판정(judge) 항목이 걸림', targets: hasJudge, make: (t, g) => pair(t, g, 'first'),
    ok: (f, p) => first(f) && fixOf(p)?.tier === 'judge', preferShort: true },
  { cond: 'first_guideOnly', group: '첫 기록', label: '안내(guide) 항목만 걸림', targets: hasGuide, make: (t, g) => pair(t, g, 'first'),
    ok: (f, p) => first(f) && fixOf(p)?.tier === 'guide' && !p.today.checks.some((c) => c.tier === 'judge' && c.hit > 0) },
  { cond: 'first_noHit', group: '첫 기록', label: '걸린 항목 없음', targets: (t) => hasGraded(t) && !isHold(t),
    make: (t, g) => { const p = pair(t, g, 'first'); return p && { today: clearHits(p.today), last: null }; },
    ok: (f) => first(f) && f.결론.includes('같은 자세로 기록을') },
  { cond: 'first_hold', group: '첫 기록', label: '버티기', targets: isHold, make: (t, g) => pair(t, g, 'first'), ok: first },
  { cond: 'first_noAnalysis', group: '첫 기록', label: '촬영 분석 없음(항목 칸 없음)', targets: (t) => hasGraded(t) && !isHold(t),
    make: (t, g) => { const p = pair(t, g, 'first'); return p && { today: noAnalysis(p.today), last: null }; },
    ok: (f) => first(f) && f.결론 === '첫 기록입니다. 다음 운동에서도 기록을 이어 가시길 바랍니다' },
  { cond: 'first_variantSwitch', group: '첫 기록', label: '방식이 바뀌어 첫 기록으로 다룸(지난번 요약은 있음)', targets: (t) => variantSibling(t) !== undefined,
    make: (t, g) => {
      const p = pair(t, g, pickKind(g, ['stillHit', 'keepGoing', 'judgeWorse', 'guideWorse']));
      const last = p && lastFrom(variantSibling(t)!, p.today, g);
      return p && last ? { today: p.today, last } : null;
    },
    ok: (f, p) => first(f) && p.last !== null },
  // 판정 못 함 4
  { cond: 'camera_rep', group: '판정 못 함', label: '반복 운동, 지난번 있음', targets: (t) => hasGraded(t) && !isHold(t), make: (t, g) => pair(t, g, 'camera'),
    ok: (f) => f.kind === 'camera' && f.지난번 !== null },
  { cond: 'camera_hold', group: '판정 못 함', label: '버티기("세트")', targets: isHold, make: (t, g) => pair(t, g, 'camera'), ok: (f) => f.kind === 'camera' },
  { cond: 'camera_noLast', group: '판정 못 함', label: '지난번 없음', targets: (t) => hasGraded(t) && !isHold(t), make: (t, g) => pair(t, g, 'camera'),
    ok: (f) => f.kind === 'camera' && f.지난번 === null },
  { cond: 'unjudged_half', group: '판정 못 함', label: '판정 못 한 반복이 딱 절반(촬영 결론 아님)', targets: (t) => hasGraded(t) && !isHold(t),
    make: (t, g) => {
      const p = pair(t, g, pickKind(g, ['stillHit', 'keepGoing', 'judgeWorse', 'guideWorse', 'allBetter']));
      const today = p && halfUnjudged(p.today);
      return p && today ? { today, last: p.last } : null;
    },
    ok: (f, p) => f.kind !== 'camera' && p.today.unjudged !== null && p.today.unjudged.count * 2 === p.today.unjudged.total },
  // 무게 올림 6
  { cond: 'weightUp_adapt_1', group: '무게 올림', label: '걸림 없는 적응', targets: (t) => weighted(t) && hasGraded(t), make: (t, g) => pair(t, g, 'weightUpOk'),
    ok: (f) => f.kind === 'weightUpOk' && f.결론.includes('잘 적응') },
  { cond: 'weightUp_adapt_2', group: '무게 올림', label: '걸림 없는 적응', targets: (t) => weighted(t) && hasGraded(t), make: (t, g) => pair(t, g, 'weightUpOk'),
    ok: (f) => f.kind === 'weightUpOk' && f.결론.includes('잘 적응') },
  { cond: 'weightUp_judgeWorse', group: '무게 올림', label: '판정 항목 나빠짐(무게 되돌림)', targets: (t) => weighted(t) && hasJudge(t), make: (t, g) => pair(t, g, 'weightUpWorse'),
    ok: (f) => f.kind === 'weightUpWorse' && f.결론.startsWith('아직 무게를') },
  { cond: 'weightUp_setWorse', group: '무게 올림', label: '세트 평균 항목이 기준에 걸림', targets: weighted, make: (t, g) => pair(t, g, 'weightUpWorse'),
    ok: (f) => f.kind === 'weightUpWorse' && f['나빠진 점'].some((s) => s.endsWith('기준에 걸렸습니다')) },
  { cond: 'weightUp_stillHit', group: '무게 올림', label: '나빠지진 않았지만 걸린 항목 남음(stillHit)', targets: weighted, make: (t, g) => pair(t, g, 'stillHit'),
    ok: (f) => f.kind === 'stillHit' && f.결론.startsWith('무게를 올린 뒤에도') },
  { cond: 'weightUp_guideWorse', group: '무게 올림', label: '판정 항목이 있는 운동에서 안내 항목만 나빠짐', targets: (t) => weighted(t) && hasJudge(t) && hasGuide(t),
    make: (t, g) => {
      const p = pair(t, g, 'guideWorse');
      const wr = targetSetup(t).ctx.wr!;
      if (!p?.last || p.last.weightKg === null || p.last.weightKg + wr.step > wr.max) return null;
      return { today: { ...p.today, weightKg: p.last.weightKg + wr.step }, last: p.last };
    },
    ok: (f) => f.kind === 'guideWorse' && hasWeightLead(f, '올렸습니다') },
  // 무게 내림 4
  { cond: 'weightDown_clean', group: '무게 내림', label: '걸림 없이 좋아짐', targets: (t) => weighted(t) && hasGraded(t), make: (t, g) => pair(t, g, 'weightDownBetter'),
    ok: (f) => f.kind === 'weightDownBetter' && f.결론.includes('나빠진 항목 없이 자세를 지키고') },
  { cond: 'weightDown_mixed_1', group: '무게 내림', label: '좋아진 점과 나빠진 점이 함께 있음', targets: (t) => weighted(t) && hasGraded(t), make: (t, g) => pair(t, g, 'weightDownBetter'),
    ok: (f) => f.결론.startsWith('무게를') && f.결론.includes('내렸습니다') && f['좋아진 점'].length > 0 && f['나빠진 점'].length > 0 },
  { cond: 'weightDown_mixed_2', group: '무게 내림', label: '좋아진 점과 나빠진 점이 함께 있음(나빠진 항목을 고침)', targets: (t) => weighted(t) && hasGraded(t),
    make: (t, g) => pair(t, g, 'judgeWorse'),
    ok: (f) => hasWeightLead(f, '내렸습니다') && f['좋아진 점'].length > 0 && f['나빠진 점'].length > 0 },
  { cond: 'weightDown_noChange', group: '무게 내림', label: '좋아진 점·나빠진 점 없음', targets: (t) => weighted(t) && hasGraded(t),
    make: (t, g) => pair(t, g, pickKind(g, ['keepGoing', 'stillHit'])),
    ok: (f) => hasWeightLead(f, '내렸습니다') && f['좋아진 점'].length === 0 && f['나빠진 점'].length === 0 },
  // 맨몸 반복 운동 4
  { cond: 'bodyweight_allBetter_1', group: '맨몸 반복', label: '모두 좋아짐("횟수")', targets: bodyRep, make: (t, g) => pair(t, g, 'allBetter'),
    ok: (f) => f.kind === 'allBetter' && f.결론.includes('횟수') },
  { cond: 'bodyweight_allBetter_2', group: '맨몸 반복', label: '모두 좋아짐("횟수")', targets: bodyRep, make: (t, g) => pair(t, g, 'allBetter'),
    ok: (f) => f.kind === 'allBetter' && f.결론.includes('횟수') },
  { cond: 'bodyweight_keepGoing', group: '맨몸 반복', label: '비슷함', targets: bodyRep, make: (t, g) => pair(t, g, 'keepGoing'),
    ok: (f) => f.kind === 'keepGoing' && f.결론.startsWith('지난번과 비슷하게') },
  { cond: 'bodyweight_fatigue', group: '맨몸 반복', label: '피로만', targets: bodyRep, make: (t, g) => pair(t, g, 'fatigue'), ok: (f) => f.kind === 'fatigue' },
  // 버티기 6
  { cond: 'hold_allBetter', group: '버티기', label: '모두 좋아짐("더 오래")', targets: isHold, make: (t, g) => pair(t, g, 'allBetter'),
    ok: (f) => f.kind === 'allBetter' && f.결론.includes('더 오래') },
  { cond: 'hold_timeDown', group: '버티기', label: '버틴 시간 줄어듦', targets: isHold, make: (t, g) => pair(t, g, 'guideWorse'),
    ok: (f) => f.kind === 'guideWorse' && f.결론.includes('지난번처럼') },
  { cond: 'hold_postureWorse', group: '버티기', label: '자세 나빠짐(세트 문구)', targets: isHold, make: (t, g) => pair(t, g, 'guideWorse'),
    ok: (f) => f.kind === 'guideWorse' && !f.결론.includes('지난번처럼') && f['나빠진 점'].some((s) => s.includes('세트') && !s.startsWith('버틴')) },
  { cond: 'hold_stillHit_timeUp', group: '버티기', label: 'stillHit + 버틴 시간 늘어남', targets: isHold, make: (t, g) => pair(t, g, 'stillHit'),
    ok: (f) => f.kind === 'stillHit' && f['좋아진 점'].some((s) => s.startsWith('버틴 시간') && s.endsWith('늘었습니다')) },
  { cond: 'hold_keepGoing', group: '버티기', label: '비슷함', targets: isHold, make: (t, g) => pair(t, g, 'keepGoing'), ok: (f) => f.kind === 'keepGoing' },
  // 한쪽 운동 3
  { cond: 'unilateral_ratio', group: '한쪽 운동', label: '세트 수가 달라 "A회 중 B회에서" 비율 문장이 나옴', targets: (t) => uni(t) && !isHold(t),
    make: (t, g) => pair(t, g, pickKind(g, ['judgeWorse', 'guideWorse', 'allBetter', 'stillHit'])),
    ok: (f) => [...f['좋아진 점'], ...f['나빠진 점']].some((s) => /회 중 \d+회에서 \d+회 중 \d+회로/.test(s)) },
  { cond: 'unilateral_judgeWorse', group: '한쪽 운동', label: '판정 항목 나빠짐', targets: (t) => uni(t) && hasJudge(t), make: (t, g) => pair(t, g, 'judgeWorse'),
    ok: (f) => f.kind === 'judgeWorse' },
  { cond: 'unilateral_allBetter', group: '한쪽 운동', label: '모두 좋아짐', targets: (t) => uni(t) && !isHold(t), make: (t, g) => pair(t, g, 'allBetter'),
    ok: (f) => f.kind === 'allBetter' },
  // 무게 운동 보통 3
  { cond: 'weighted_fatigue', group: '무게 운동 보통', label: '피로만', targets: (t) => weighted(t) && hasGraded(t), make: (t, g) => pair(t, g, 'fatigue'),
    ok: (f) => f.kind === 'fatigue' && f.오늘.무게 !== undefined },
  { cond: 'weighted_keepGoing', group: '무게 운동 보통', label: '비슷함', targets: (t) => weighted(t) && hasGraded(t), make: (t, g) => pair(t, g, 'keepGoing'),
    ok: (f) => f.kind === 'keepGoing' && f.결론.startsWith('지난번과 비슷하게') },
  { cond: 'noGraded', group: '무게 운동 보통', label: '판정 항목이 없는 운동(카프 레이즈)의 보통 기록', targets: (t) => !hasGraded(t),
    make: (t, g) => pair(t, g, pickKind(g, ['keepGoing', 'weightUpOk', 'weightDownBetter', 'allBetter', 'fatigue'])),
    ok: (f) => f.지난번 !== null },
  // stillHit 가려내기 3
  { cond: 'stillHit_notFirstItem', group: 'stillHit 가려내기', label: '고칠 항목이 설정 순서의 첫 걸린 항목이 아님', targets: (t) => gradedOf(t).length >= 2,
    make: (t, g) => pair(t, g, 'stillHit'),
    // 수정 1회차 Minor 1: 고칠 항목이 걸림 비율이 가장 높은 반복별 항목이고, 설정 순서의 첫 걸린 항목보다 15%p 넘게 높다.
    ok: (f, p) => {
      const m = meaningful(p.today).filter((c) => c.kind === 'perRep');
      const fx = fixOf(p);
      if (f.kind !== 'stillHit' || m.length < 2 || !fx || fx.kind !== 'perRep' || fx.id === m[0]!.id) return false;
      return m.every((c) => rateOf(fx) >= rateOf(c)) && rateOf(fx) - rateOf(m[0]!) > 0.15;
    } },
  { cond: 'stillHit_once', group: 'stillHit 가려내기', label: '고칠 항목이 한 번만 걸림(판정 6회 이하)', targets: (t) => hasGraded(t) && !isHold(t), make: (t, g) => pair(t, g, 'stillHit'),
    ok: (f, p) => { const fx = fixOf(p); return f.kind === 'stillHit' && fx !== null && fx.kind === 'perRep' && fx.hit === 1 && fx.judged <= 6; } },
  { cond: 'stillHit_judgeGuide', group: 'stillHit 가려내기', label: '판정·안내 항목이 함께 걸림', targets: (t) => hasJudge(t) && hasGuide(t), make: (t, g) => pair(t, g, 'stillHit'),
    ok: (f, p) => { const m = meaningful(p.today); return f.kind === 'stillHit' && m.some((c) => c.tier === 'judge') && m.some((c) => c.tier === 'guide'); } },
  // 보충 2(수정 1회차: 앱에서 나오지 않는 '도구 바뀜'과 겹친 사이드 플랭크 자리를 fable-eval-audit 4절의 빠진 경우로 바꿈)
  { cond: 'noAnalysis_weightUp', group: '보충', label: '촬영 분석이 없는 기록(무게·세트만)에서 무게 올림', targets: (t) => weighted(t) && hasGraded(t),
    make: (t, g) => { const p = pair(t, g, 'weightUpOk'); return p?.last ? { today: noAnalysis(p.today), last: noAnalysis(p.last) } : null; },
    ok: (f) => f.kind === 'keepGoing' && hasWeightLead(f, '올렸습니다') },
  { cond: 'lastMostlyUnjudged', group: '보충', label: '지난번은 대부분(70%) 판정 못 했고 오늘은 정상', targets: (t) => hasGraded(t) && !isHold(t),
    make: (t, g) => {
      const p = pair(t, g, pickKind(g, ['stillHit', 'keepGoing', 'judgeWorse', 'allBetter']));
      const last = p?.last && mostlyUnjudged(p.last);
      return p && last ? { today: p.today, last } : null;
    },
    ok: (f) => f.kind !== 'camera' && f.지난번 !== null && f.지난번['판정 못 한 반복'] !== undefined && f.오늘['판정 못 한 반복'] === undefined },
];

/** 오늘 걸린 항목이 있는데 자세를 칭찬·유지하라는 결론(세트 D 자동 확인, fable-eval-audit 5절). 있으면 그 말, 없으면 null. */
export function keepWithHit(f: CoachFacts, today: ExerciseSummary): string | null {
  if (!anyHitOf(today)) return null;
  return ['같은 자세', '지금 자세를', '자세를 지키', '잘 적응'].find((w) => f.결론.includes(w)) ?? null;
}

/**
 * 세트 D에서 한 대상을 쓰는 최대 횟수(수정 1회차 Minor 5). 버티기 칸이 7개인데 버티기 대상은 셋뿐이라
 * 플랭크·매달리기는 3번, 사이드 플랭크(양쪽 버티기)와 나머지 대상은 2번까지 쓴다.
 */
export const maxPerTarget = (t: CoachTarget): number => (isHold(t) && !uni(t) ? 3 : 2);

export type DRow = InputRow & { pair: SummaryPair; cond: string; group: string; condLabel: string };

/**
 * 세트 D 40줄. 조건마다 고를 수 있는 대상 중 덜 쓴 대상부터(같으면 새 운동이 절반쯤 되게, 그다음 섞은 순서) 대상당 15번까지 쌍을 만들어 본다.
 * exclude(다른 세트·학습 입력)와 factsKey가 겹치지 않고, 같은 입력은 두 번 나오지 않는다. 조건을 못 채우면 오류를 낸다.
 */
export function makeEvalSetD(o: { dists: Record<string, ExerciseDist[]>; seed: number; exclude?: Set<string> }): DRow[] {
  const rng = mulberry32(o.seed);
  const g: Gen = { rng, dists: o.dists };
  const seen = new Set<string>(o.exclude ?? []);
  const all = coachTargets('all');
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  const used = new Map<string, number>();
  let newN = 0;
  const full = (t: CoachTarget) => (used.get(targetKey(t)) ?? 0) >= maxPerTarget(t);
  const out: DRow[] = [];
  for (const dc of D_CONDS) {
    const wantNew = newN * 2 < out.length + 1;
    const cands = all.filter((t) => dc.targets(t) && !full(t)).sort((a, b) =>
      (used.get(targetKey(a)) ?? 0) - (used.get(targetKey(b)) ?? 0)
      || Number(isNewExercise(b.exercise) === wantNew) - Number(isNewExercise(a.exercise) === wantNew));
    type Hit = { t: CoachTarget; p: SummaryPair; f: CoachFacts };
    let hit: Hit | null = null;
    let fallback: Hit | null = null;
    for (const t of cands) {
      for (let k = 0; k < 15 && !hit; k++) {
        const p = dc.make(t, g);
        if (!p) continue;
        const f = buildCoachFacts(p.today, p.last);
        if (seen.has(factsKey(f)) || !dc.ok(f, p) || keepWithHit(f, p.today)) continue;
        if (dc.preferShort && !isShortRecord(p.today)) { fallback ??= { t, p, f }; continue; }
        hit = { t, p, f };
      }
      if (hit) break;
    }
    hit ??= fallback;
    if (!hit) throw new Error(`세트 D 조건을 채우지 못했습니다: ${dc.cond}`);
    const { t, p, f } = hit;
    seen.add(factsKey(f));
    used.set(targetKey(t), (used.get(targetKey(t)) ?? 0) + 1);
    if (isNewExercise(t.exercise)) newN++;
    const base = o.dists[t.exercise];
    out.push({
      id: `evald-d${String(out.length + 1).padStart(2, '0')}`, exercise: t.exercise, kind: f.kind, user: coachUserMessage(f), facts: f,
      mustTerms: f.mustTerms, forbidden: f.forbidden, source: base && base.length > 0 ? 'dataset' : 'synthetic', target: targetKey(t),
      pair: p, cond: dc.cond, group: dc.group, condLabel: dc.label,
    });
  }
  return out;
}
