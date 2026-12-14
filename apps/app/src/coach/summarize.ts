import type { Equipment, ExerciseId, ExerciseSummary, SetLog, SummaryCheck, Variant, WorkoutSession } from '@wom/core';
import { EXERCISES, coachExerciseLabel, normalizeWeightKg, registerBuiltinSpecs, resolveEquipment, resolveVariant, specFor, toSummaryCheck } from '@wom/core';
import type { SetAnalysis } from '../form/types';

const pad2 = (n: number) => String(n).padStart(2, '0');

function dateOf(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** 최빈값. 같은 횟수면 나중에 나온 값 */
function mode<T>(xs: T[]): T | null {
  const counts = new Map<T, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let best: T | null = null;
  let bestN = 0;
  for (const x of xs) {
    const n = counts.get(x)!;
    if (n >= bestN) {
      best = x;
      bestN = n;
    }
  }
  return best;
}

/** 한 항목의 세트별 요약을 운동 전체로 합친다. perRep은 hit·judged 합, set은 값 중앙값·세트 다수결(동수면 hit 아님) */
function mergeChecks(parts: SummaryCheck[]): SummaryCheck {
  const first = parts[0]!;
  if (first.kind === 'perRep') {
    return { ...first, hit: parts.reduce((a, p) => a + p.hit, 0), judged: parts.reduce((a, p) => a + p.judged, 0), value: null };
  }
  const withValue = parts.filter((p) => p.value !== null);
  const hits = withValue.filter((p) => p.hit > 0).length;
  return { ...first, hit: hits * 2 > withValue.length ? 1 : 0, judged: withValue.length, value: median(withValue.map((p) => p.value!)) };
}

const isKnown = (ex: string): ex is ExerciseId => Object.prototype.hasOwnProperty.call(EXERCISES, ex);

/** 블록(exerciseIndex)의 세트들(setIndex 순서) */
function blockSets(session: WorkoutSession, exerciseIndex: number): SetLog[] {
  return session.sets.filter((s) => s.exerciseIndex === exerciseIndex).sort((a, b) => a.setIndex - b.setIndex);
}

/** 세트 무게(정규화)의 최빈값. 없으면 null */
function weightOf(sets: SetLog[]): number | null {
  return mode(
    sets.flatMap((s) => {
      const w = normalizeWeightKg(s.weightKg);
      return w === undefined ? [] : [w];
    }),
  );
}

/**
 * 블록의 도구. 한 블록의 세트는 모두 같은 도구다. 도구 칸 없는 옛 기록은 무게(최빈값)로 해석한다.
 * 알 수 없는 운동 id(옛 데이터·테스트 설정)는 undefined.
 */
function equipmentOfSets(exercise: string, sets: SetLog[], weightKg: number | null): Equipment | undefined {
  if (!isKnown(exercise)) return undefined;
  return resolveEquipment(exercise, sets.find((s) => s.equipment !== undefined)?.equipment, weightKg ?? undefined);
}

/**
 * 블록의 방식. 한 블록의 세트는 모두 같은 방식이다. 방식 칸 없는 옛 기록은 기본 방식(턱걸이는 오버그립)이다.
 * 알 수 없는 운동 id는 undefined.
 */
function variantOfSets(exercise: string, sets: SetLog[]): Variant | undefined {
  if (!isKnown(exercise)) return undefined;
  const eq = resolveEquipment(exercise, sets.find((s) => s.equipment !== undefined)?.equipment, weightOf(sets) ?? undefined);
  return resolveVariant(exercise, sets.find((s) => s.variant !== undefined)?.variant, eq);
}

/** 세션 기록과 자세 분석을 코치용 운동 요약으로 바꾼다. 알 수 없는 운동 id는 도구 없이 id를 이름으로 쓴다 */
export function summarizeExercise(session: WorkoutSession, exerciseIndex: number, analyses: SetAnalysis[]): ExerciseSummary {
  const sets = blockSets(session, exerciseIndex);
  const exercise: ExerciseId = sets[0]?.exercise ?? 'squat';
  const weightKg = weightOf(sets);
  const equipment = equipmentOfSets(exercise, sets, weightKg);
  const variant = variantOfSets(exercise, sets);
  const label = equipment ? coachExerciseLabel(exercise, equipment, variant) : exercise;

  // 한쪽 운동: 하위 세트 setIndex 2n-2(왼)·2n-1(오)를 루틴 세트 하나로 묶는다. repsPerSet은 왼+오 합
  let repsPerSet = sets.map((s) => s.count);
  let sides: { left: number[]; right: number[] } | undefined;
  if (sets.some((s) => s.side !== undefined)) {
    const groups = new Map<number, { left: number; right: number }>();
    for (const s of sets) {
      const g = groups.get(Math.floor(s.setIndex / 2)) ?? { left: 0, right: 0 };
      if (s.side === 'right') g.right += s.count;
      else g.left += s.count;
      groups.set(Math.floor(s.setIndex / 2), g);
    }
    const ordered = [...groups.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    sides = { left: ordered.map((g) => g.left), right: ordered.map((g) => g.right) };
    repsPerSet = ordered.map((g) => g.left + g.right);
  }

  const heldMs = sets.reduce((a, s) => a + (s.heldMs > 0 ? s.heldMs : 0), 0);
  const heldSec = heldMs > 0 ? heldMs / 1000 : null;

  const base: ExerciseSummary = {
    exercise,
    label,
    date: dateOf(session.startedAt),
    weightKg,
    ...(equipment ? { equipment } : {}),
    ...(variant ? { variant } : {}),
    repsPerSet,
    ...(sides ? { sides } : {}),
    heldSec,
    checks: [],
    unjudged: null,
  };

  // 세트별 분석(done만) 중 공통 판정 결과가 있는 것. 옛 분석(judgement 없음)은 항목을 만들지 않는다
  const judgements = sets.flatMap((s) => {
    const a = analyses.find((x) => x.key === `${session.id}/${exerciseIndex}/${s.setIndex}`);
    return a && a.status === 'done' && a.judgement ? [a.judgement] : [];
  });
  if (judgements.length === 0 || !equipment) return base;

  registerBuiltinSpecs(); // 멱등
  const spec = specFor(exercise, equipment, variant);
  const checks: SummaryCheck[] = [];
  if (spec) {
    for (const c of spec.checks) {
      const parts = judgements.flatMap((j) => {
        const r = j.checks.find((x) => x.id === c.id);
        return r ? [toSummaryCheck(c, r)] : [];
      });
      if (parts.length > 0) checks.push(mergeChecks(parts));
    }
  }

  // 판정 못 한 반복: 세트마다 (전체 반복 - 어느 항목이든 판정된 최대 반복 수)
  let total = 0;
  let count = 0;
  for (const j of judgements) {
    const t = Math.max(0, ...j.checks.map((c) => c.total));
    const ok = Math.max(0, ...j.checks.map((c) => c.judged));
    total += t;
    count += Math.max(0, t - ok);
  }

  return { ...base, checks, unjudged: { count, total } };
}

/** 블록(exerciseIndex)의 도구. summarizeExercise와 같은 해석이다(요약 전체를 만들지 않는다) */
function blockEquipment(session: WorkoutSession, exerciseIndex: number): Equipment | undefined {
  const sets = blockSets(session, exerciseIndex);
  return sets[0] ? equipmentOfSets(sets[0].exercise, sets, weightOf(sets)) : undefined;
}

/** 블록(exerciseIndex)의 방식. summarizeExercise와 같은 해석이다 */
function blockVariant(session: WorkoutSession, exerciseIndex: number): Variant | undefined {
  const sets = blockSets(session, exerciseIndex);
  return sets[0] ? variantOfSets(sets[0].exercise, sets) : undefined;
}

/**
 * 같은 운동·같은 도구·같은 방식의 가장 최근 이전 세션 요약. 현재 세션과 그 이후 세션은 고르지 않는다.
 * 오늘 도구는 exerciseIndex(오늘 코치가 말할 블록)의 도구다. 같은 루틴에 바벨 스쿼트·고블릿 스쿼트 블록이 함께 있어도
 * 각 블록이 자기 도구의 지난번을 찾는다. exerciseIndex를 주지 않으면 현재 세션에서 그 운동의 마지막 블록 도구다.
 * 방식도 같은 식으로 가린다(친업과 오버그립 턱걸이는 서로의 지난번이 아니다. 방식 칸 없는 옛 기록은 기본 방식).
 * 같은 도구·방식 기록이 없으면 null(첫 기록). 현재 세션에 그 운동이 없으면 도구·방식을 가리지 않는다.
 */
export function findLastSummary(
  sessions: WorkoutSession[],
  current: WorkoutSession,
  exercise: ExerciseId,
  analysesOf: (sessionId: string) => SetAnalysis[],
  exerciseIndex?: number,
): ExerciseSummary | null {
  const curIdxs = current.sets.filter((x) => x.exercise === exercise).map((x) => x.exerciseIndex);
  const todayIdx = exerciseIndex !== undefined && curIdxs.includes(exerciseIndex) ? exerciseIndex : curIdxs.length > 0 ? Math.max(...curIdxs) : null;
  const todayEq = todayIdx !== null ? blockEquipment(current, todayIdx) : undefined;
  const todayVar = todayIdx !== null ? blockVariant(current, todayIdx) : undefined;
  const blocksOf = (s: WorkoutSession) =>
    [...new Set(s.sets.filter((x) => x.exercise === exercise).map((x) => x.exerciseIndex))]
      .sort((x, y) => x - y)
      .filter((i) => todayEq === undefined || blockEquipment(s, i) === todayEq)
      .filter((i) => todayVar === undefined || blockVariant(s, i) === todayVar);

  const prev = sessions
    .filter((s) => s.id !== current.id && s.startedAt < current.startedAt && blocksOf(s).length > 0)
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  if (!prev) return null;
  const blocks = blocksOf(prev);
  const prevAnalyses = analysesOf(prev.id);
  const hasAnalysis = (i: number) => prevAnalyses.some((a) => a.status === 'done' && a.key.startsWith(`${prev.id}/${i}/`));
  // 같은 도구·방식 블록 중 분석이 있는 블록, 그다음 마지막 블록
  const withA = blocks.filter(hasAnalysis);
  const pick = (withA.length > 0 ? withA : blocks).at(-1)!;
  return summarizeExercise(prev, pick, prevAnalyses);
}
