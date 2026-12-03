import type { ExerciseId, ExerciseSummary, SetLog, SquatRepMetrics, WorkoutSession } from '@wom/core';
import { normalizeWeightKg, SQUAT_RULES } from '@wom/core';
import { EXERCISE_NAMES } from '../domain/validate';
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

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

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

/** 판정된 반복: skipped가 없고 uncertain에도 없는 반복 */
function judgedReps(a: SetAnalysis): SquatRepMetrics[] {
  const unc = new Set(a.uncertain);
  return a.metrics.filter((m) => m.skipped === null && !unc.has(m.index));
}

/** 세션 기록과 자세 분석을 코치용 운동 요약으로 바꾼다 */
export function summarizeExercise(session: WorkoutSession, exerciseIndex: number, analyses: SetAnalysis[]): ExerciseSummary {
  const sets: SetLog[] = session.sets.filter((s) => s.exerciseIndex === exerciseIndex).sort((a, b) => a.setIndex - b.setIndex);
  const exercise: ExerciseId = sets[0]?.exercise ?? 'squat';

  const weights = sets.flatMap((s) => {
    const w = normalizeWeightKg(s.weightKg);
    return w === undefined ? [] : [w];
  });
  const weightKg = mode(weights);

  const label = exercise === 'squat' ? (weightKg !== null ? '바벨 스쿼트' : '맨몸 스쿼트') : EXERCISE_NAMES[exercise];

  const base: ExerciseSummary = {
    exercise,
    label,
    date: dateOf(session.startedAt),
    weightKg,
    repsPerSet: sets.map((s) => s.count),
    shallow: null,
    avgDescentSec: null,
    heel: null,
    lateCollapseDeg: null,
    unjudged: null,
    bias: null,
  };

  // 세트별 분석(done만). 분석이 없거나 모두 failed면 자세 필드는 모두 null
  const perSet = sets.flatMap((s) => {
    const a = analyses.find((x) => x.key === `${session.id}/${exerciseIndex}/${s.setIndex}`);
    return a && a.status === 'done' ? [{ set: s, a }] : [];
  });
  if (perSet.length === 0) return base;

  let shallowCount = 0;
  let shallowTotal = 0;
  let heelCount = 0;
  let judgedTotal = 0;
  let allTotal = 0;
  let unjudgedCount = 0;
  const descents: number[] = [];
  const biases: ('hip' | 'neutral' | 'knee')[] = [];

  for (const { a } of perSet) {
    const judged = judgedReps(a);
    const judgedIdx = new Set(judged.map((m) => m.index));
    judgedTotal += judged.length;
    allTotal += a.metrics.length;
    unjudgedCount += a.metrics.length - judged.length;

    // 덜 앉은 반복: 노트 대신 metrics로 직접 센다(squatRules 노트와 같은 문턱·비교). 깊이를 못 잰 옛 반복은 total에서 뺀다
    for (const m of a.metrics) {
      if (m.depth3d == null) continue;
      shallowTotal += 1;
      if (m.depth3d > SQUAT_RULES.shallowKneeDeg3d) shallowCount += 1;
    }

    heelCount += new Set(a.findings.filter((f) => f.kind === 'heel' && judgedIdx.has(f.index)).map((f) => f.index)).size;
    for (const m of judged) if (m.descentMs !== null) descents.push(m.descentMs);
    for (const n of a.notes) if (n.kind === 'squatBias') biases.push(n.bias);
  }

  const med = median(descents);

  // 마지막 세트의 처음·마지막 3회 깊이 차
  let lateCollapseDeg: number | null = null;
  const lastSet = sets[sets.length - 1]!;
  const last = perSet.find((p) => p.set === lastSet);
  if (last) {
    const ks = judgedReps(last.a).flatMap((m) => (m.kneeDeg !== null ? [m.kneeDeg] : []));
    if (ks.length >= 3) lateCollapseDeg = mean(ks.slice(-3)) - mean(ks.slice(0, 3));
  }

  return {
    ...base,
    shallow: shallowTotal > 0 ? { count: shallowCount, total: shallowTotal } : null,
    avgDescentSec: med === null ? null : Math.round(med / 100) / 10,
    heel: { count: heelCount, total: judgedTotal },
    lateCollapseDeg,
    unjudged: { count: unjudgedCount, total: allTotal },
    bias: mode(biases),
  };
}

/** 같은 운동의 가장 최근 이전 세션 요약. 현재 세션과 그 이후 세션은 고르지 않는다 */
export function findLastSummary(
  sessions: WorkoutSession[],
  current: WorkoutSession,
  exercise: ExerciseId,
  analysesOf: (sessionId: string) => SetAnalysis[],
): ExerciseSummary | null {
  const prev = sessions
    .filter((s) => s.id !== current.id && s.startedAt < current.startedAt && s.sets.some((x) => x.exercise === exercise))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  if (!prev) return null;
  const blocks = [...new Set(prev.sets.filter((x) => x.exercise === exercise).map((x) => x.exerciseIndex))].sort((x, y) => x - y);
  const prevAnalyses = analysesOf(prev.id);
  const hasAnalysis = (i: number) => prevAnalyses.some((a) => a.status === 'done' && a.key.startsWith(`${prev.id}/${i}/`));
  // 오늘과 같은 라벨(무게 유무)의 블록을 우선하고, 그중 분석이 있는 블록, 그다음 마지막 블록
  const curIdxs = current.sets.filter((x) => x.exercise === exercise).map((x) => x.exerciseIndex);
  const todayLabel = curIdxs.length > 0 ? summarizeExercise(current, Math.max(...curIdxs), []).label : null;
  const summaries = blocks.map((i) => ({ i, label: summarizeExercise(prev, i, []).label }));
  const sameLabel = summaries.filter((x) => x.label === todayLabel);
  const pool = sameLabel.length > 0 ? sameLabel : summaries;
  const withA = pool.filter((x) => hasAnalysis(x.i));
  const pick = (withA.length > 0 ? withA : pool).at(-1)!;
  return summarizeExercise(prev, pick.i, prevAnalyses);
}
