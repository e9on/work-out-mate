import { EXERCISES, type ExerciseId } from '../exercises/definitions';
import type { CheckResult } from '../form/engine';
import { specFor, type CheckSpec, type Equipment, type ExerciseSpec, type Op, type View } from '../form/spec';
import { registerBuiltinSpecs } from '../form/specs';
import { buildCoachFacts, toSummaryCheck } from './buildFacts';
import { coachUsesLlm, equipmentsOf, inV2CoachScope, isUnilateral, resolveEquipment } from '../exercises/equipment';
import { variantsOf, type Variant } from '../exercises/variant';
import { coachExerciseLabel } from './names';
import { coachUserMessage } from './prompt';
import type { CoachFacts, ConclusionKind, ExerciseSummary, SummaryCheck } from './types';

/**
 * 코치 LLM 학습·평가 입력 만들기(순수 함수, 난수는 주입한다).
 * 앱과 같은 길(ExerciseSummary → buildCoachFacts → coachUserMessage)로 입력을 만들어 앱 입력과 글자 단위로 같게 한다.
 * 항목 값은 데이터셋 검토 결과(review-*.json)의 분포에서 뽑고, 분포가 없는 운동·항목은 설정 문턱 근처에서 합성한다.
 */

/** 만드는 결론(결론 순서와 같다). stillHit는 2026-12-16 T2에서 넣었다(v4 학습부터 쓴다. 같은 시드의 입력이 모두 바뀌었다). */
export const KINDS: ConclusionKind[] = [
  'camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter',
  'judgeWorse', 'guideWorse', 'stillHit', 'fatigue', 'allBetter', 'keepGoing',
];
const WEIGHT_KINDS = new Set<ConclusionKind>(['weightUpWorse', 'weightUpOk', 'weightDownBetter']);

export type Rng = () => number;

/** 시드 난수(mulberry32). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1)); // lo~hi 포함
const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---- 데이터셋 검토 결과 분포 ----

/** 한 항목의 데이터셋 분포(검토 결과 checks[] 한 줄). values는 항목 값 분위수(엔진 단위: 각도 도, 시간 ms 등). */
export type CheckDist = {
  judgedRate: number;
  hitRate: number | null;
  values: { p10: number; p50: number; p90: number } | null;
};
/** 한 검토 결과 파일(운동 하나). weight는 섞어 뽑을 때의 무게(쓴 클립 수). */
export type ExerciseDist = { exercise: string; weight: number; checks: Record<string, CheckDist> };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** review-*.json → 분포. 쓴 클립이 없거나 판정한 항목이 하나도 없으면 null. */
export function parseReview(raw: unknown): ExerciseDist | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { exercise?: unknown; nUsed?: unknown; checks?: unknown };
  const nUsed = num(r.nUsed) ?? 0;
  if (typeof r.exercise !== 'string' || nUsed <= 0 || !Array.isArray(r.checks)) return null;
  const checks: Record<string, CheckDist> = {};
  for (const c of r.checks as { id?: unknown; judgedRate?: unknown; hitRate?: unknown; values?: Record<string, unknown> }[]) {
    const judgedRate = num(c.judgedRate) ?? 0;
    if (typeof c.id !== 'string' || judgedRate <= 0) continue;
    const p10 = num(c.values?.p10);
    const p50 = num(c.values?.p50);
    const p90 = num(c.values?.p90);
    checks[c.id] = {
      judgedRate,
      hitRate: num(c.hitRate),
      values: p10 !== null && p50 !== null && p90 !== null ? { p10, p50, p90 } : null,
    };
  }
  if (Object.keys(checks).length === 0) return null;
  return { exercise: r.exercise, weight: nUsed, checks };
}

/** 분위수 사이를 직선으로 이어 값 하나를 뽑는다(양 끝은 p10·p90 밖으로 조금 넓힌다). */
function sampleQuantile(v: { p10: number; p50: number; p90: number }, rng: Rng): number {
  const lo = v.p10 - (v.p50 - v.p10) * 0.6;
  const hi = v.p90 + (v.p90 - v.p50) * 0.6;
  const pts: [number, number][] = [[0, lo], [0.1, v.p10], [0.5, v.p50], [0.9, v.p90], [1, hi]];
  const u = rng();
  for (let i = 1; i < pts.length; i++) {
    const [u0, x0] = pts[i - 1]!;
    const [u1, x1] = pts[i]!;
    if (u <= u1) {
      const x = x0 + ((u - u0) / (u1 - u0)) * (x1 - x0);
      return v.p10 >= 0 ? Math.max(0, x) : x;
    }
  }
  return hi;
}

// ---- 운동별 무게·세트 ----

export type WeightRange = { min: number; max: number; step: number; optional?: number };
/**
 * 무게 범위(kg), 운동·도구별. 덤벨은 앱의 무게 칸과 같게 두 손 합 기준이다(2026-12-11 사용자 결정).
 * - 덤벨 두 개 운동: 옛 한 손 기준 범위의 2배(min·max·step 모두 2배라 뽑는 칸 수는 같고 무게만 2배가 된다).
 * - 덤벨 하나 운동(고블릿 스쿼트·오버헤드 트라이셉스·원암 로우·덤벨 힙 쓰러스트): 덤벨 하나 무게 그대로.
 * - 무게 없는 운동(푸시업·턱걸이·네거티브·매달리기·플랭크)과 맨몸 도구는 범위가 없다(늘 무게 없음).
 *   예외: 런지의 기본 도구는 맨몸이지만, 도구 칸 없는 옛 기록·학습 데이터는 '런지'에 무게(덤벨 두 개 합)를 적었으므로 맨몸 칸에 둔다.
 * - optional = 무게를 드는 확률(없으면 늘 듦).
 * 학습 생성기(synth)는 기본 도구의 범위만 쓴다(synthWeightRange). 다른 도구 범위는 재학습 때 쓴다.
 */
export const WEIGHT_RANGES: Partial<Record<ExerciseId, Partial<Record<Equipment, WeightRange>>>> = {
  squat: {
    barbell: { min: 20, max: 140, step: 2.5, optional: 0.6 }, // 무게 없으면 맨몸 스쿼트
    dumbbell: { min: 8, max: 40, step: 2 }, // 고블릿: 덤벨 하나
  },
  lunge: {
    bodyweight: { min: 8, max: 48, step: 4, optional: 0.4 }, // 옛 기록(도구 칸 없음): 덤벨 두 개 합
    dumbbell: { min: 8, max: 48, step: 4 },
    barbell: { min: 20, max: 80, step: 5 },
  },
  dumbbellBench: {
    dumbbell: { min: 12, max: 80, step: 4 },
    barbell: { min: 30, max: 120, step: 2.5 },
  },
  dumbbellFly: { dumbbell: { min: 8, max: 32, step: 4 } }, // T4 수정 1회차: 한 손 4~16kg
  lateralRaise: { dumbbell: { min: 4, max: 20, step: 2 } }, // T4 수정 1회차: 한 손 2~10kg
  dumbbellCurl: {
    dumbbell: { min: 8, max: 32, step: 4 }, // T4 수정 1회차: 한 손 4~16kg(얼터네이트도 같다)
    barbell: { min: 10, max: 50, step: 2.5 },
  },
  hammerCurl: { dumbbell: { min: 8, max: 36, step: 4 } }, // T4 수정 1회차: 한 손 4~18kg
  ropePushdown: { cable: { min: 10, max: 45, step: 2.5 } },
  latPulldown: { cable: { min: 20, max: 90, step: 5 } },
  tbarRow: { barbell: { min: 10, max: 80, step: 5 } },
  romanianDeadlift: {
    barbell: { min: 30, max: 140, step: 5 },
    dumbbell: { min: 12, max: 60, step: 4 },
  },
  deadlift: { barbell: { min: 40, max: 200, step: 5 } },
  shoulderPress: { dumbbell: { min: 8, max: 44, step: 4 } }, // T4 수정 1회차: 한 손 4~22kg
  overheadPress: { barbell: { min: 20, max: 80, step: 2.5 } },
  overheadTricepsExtension: { dumbbell: { min: 6, max: 30, step: 2 } }, // 덤벨 하나를 두 손으로(T4 수정 1회차: 최대 30kg)
  oneArmRow: { dumbbell: { min: 8, max: 50, step: 2 } }, // 덤벨 하나
  bulgarianSplitSquat: {
    dumbbell: { min: 8, max: 48, step: 4 },
    barbell: { min: 20, max: 80, step: 5 },
  },
  hipThrust: {
    barbell: { min: 40, max: 180, step: 5 },
    dumbbell: { min: 10, max: 50, step: 2 }, // 덤벨 하나
  },
  inclineDumbbellPress: { dumbbell: { min: 12, max: 72, step: 4 } },
  preacherCurl: { dumbbell: { min: 4, max: 20, step: 2 } }, // 덤벨 하나(T4 수정 1회차: 최대 20kg)
  calfRaise: { dumbbell: { min: 8, max: 48, step: 4 } },
};

/** 운동·도구의 무게 범위. 없으면 undefined(무게 없음). */
export function weightRange(ex: ExerciseId, eq: Equipment): WeightRange | undefined {
  return WEIGHT_RANGES[ex]?.[eq];
}

/**
 * 쌍 만들기의 대상별 설정. 옛 길(운동 단위)은 spec과 기본 도구에서, 대상 길(운동 × 도구 × 방식)은 대상에서 정한다.
 * target이 있으면 요약에 도구·방식을 넣고 이름도 대상으로 정한다.
 */
export type SynthCtx = { wr: WeightRange | undefined; unilateral: boolean; target?: CoachTarget };

/** 옛 길의 설정: 기본 도구의 무게 범위. 버티기는 한쪽 모양을 쓰지 않는다(옛 길에는 한쪽 버티기가 없었다). */
function legacyCtx(spec: ExerciseSpec): SynthCtx {
  return { wr: synthWeightRange(spec.id as ExerciseId), unilateral: spec.unilateral && spec.kind !== 'hold' };
}

/** 학습 생성기가 쓰는 범위: 기본 도구의 범위(학습 이름이 기본 도구 이름이라서). */
export function synthWeightRange(ex: ExerciseId): WeightRange | undefined {
  return weightRange(ex, equipmentsOf(ex)[0]!);
}

/** info 항목 합성 값 범위(엔진 단위). 분포가 없을 때만 쓴다. */
const INFO_RANGE: Record<string, [number, number]> = {
  trunkTibia: [-5, 25],
  knees: [150, 178],
  torsoLean: [0, 20],
};

/** 세트 첫 반복 수 범위와 최소 반복 수. 없으면 [6, 15, 5](한쪽 운동은 한쪽 [6, 12, 5]). */
const REPS: Partial<Record<ExerciseId, [number, number, number]>> = {
  pullup: [3, 10, 3],
  negative: [3, 6, 2],
};

type Shape = { repsPerSet: number[]; sides?: { left: number[]; right: number[] }; heldSec: number | null; reps: number };

/** 한쪽 버티기 모양: 루틴 세트마다 왼·오 하위 세트 1개씩(앱 summarize와 같다). */
function holdSides(sets: number, held: number): Shape {
  return { repsPerSet: Array(sets).fill(2), sides: { left: Array(sets).fill(1), right: Array(sets).fill(1) }, heldSec: held, reps: sets * 2 };
}

/** 세트 모양. 버티기는 세트마다 가짜 반복 1개, 한쪽 운동은 왼·오 반복을 따로 둔다. */
function makeShape(spec: ExerciseSpec, rng: Rng, ctx: SynthCtx): Shape {
  if (spec.kind === 'hold') {
    const sets = randInt(rng, 1, 3);
    let held = 0;
    for (let i = 0; i < sets; i++) held += randInt(rng, 15, 120);
    // 한쪽 버티기(사이드 플랭크): 세트마다 왼·오 하위 세트 하나씩, 버틴 시간은 양쪽 합
    if (ctx.unilateral) return holdSides(sets, held);
    return { repsPerSet: Array(sets).fill(1), heldSec: held, reps: sets };
  }
  // T2(E2): 실제 기록처럼 1세트 3~6회만 한 모양도 15% 넣는다(앱 첫 사용·짧은 시험 운동).
  if (rng() < SHORT_SET_RATE) {
    if (ctx.unilateral) {
      const l = randInt(rng, 3, 6);
      const r = Math.max(3, l - randInt(rng, 0, 1));
      return { repsPerSet: [l + r], sides: { left: [l], right: [r] }, heldSec: null, reps: l + r };
    }
    const n = randInt(rng, 3, 6);
    return { repsPerSet: [n], heldSec: null, reps: n };
  }
  const sets = randInt(rng, 2, ctx.unilateral ? 4 : 5);
  if (ctx.unilateral) {
    const left: number[] = [];
    const right: number[] = [];
    let n = randInt(rng, 6, 12);
    for (let i = 0; i < sets; i++) {
      left.push(n);
      right.push(Math.max(5, n - randInt(rng, 0, 1)));
      n = Math.max(5, n - randInt(rng, 0, 2));
    }
    const repsPerSet = left.map((l, i) => l + right[i]!);
    return { repsPerSet, sides: { left, right }, heldSec: null, reps: repsPerSet.reduce((a, b) => a + b, 0) };
  }
  const [lo, hi, floor] = REPS[spec.id as ExerciseId] ?? [6, 15, 5];
  const repsPerSet: number[] = [];
  let n = randInt(rng, lo, hi);
  for (let i = 0; i < sets; i++) {
    repsPerSet.push(n);
    n = Math.max(floor, n - randInt(rng, 0, 2));
  }
  return { repsPerSet, heldSec: null, reps: repsPerSet.reduce((a, b) => a + b, 0) };
}

/**
 * 지난번 세트 모양: 오늘을 조금 흔든다(세트 수 ±1, 세트별 반복 ±2).
 * 버틴 시간은 hold 바꿈에 맞춘다(Ruling 9: 10% 이상 늘면 좋아짐). same은 ±7% 안, better는 오늘이 15~60% 길게, worse는 15~50% 짧게.
 */
function nearShape(spec: ExerciseSpec, t: Shape, rng: Rng, ctx: SynthCtx, hold: Change = 'same', noDrop = false): Shape {
  const sets = clamp(t.repsPerSet.length + randInt(rng, -1, 1), 1, spec.kind === 'hold' ? 3 : ctx.unilateral ? 4 : 5);
  const at = <T>(xs: T[], i: number) => xs[Math.min(i, xs.length - 1)]!;
  if (spec.kind === 'hold') {
    const th = t.heldSec ?? 30;
    // noDrop(allBetter·fatigue)이면 same이어도 오늘이 지난번보다 짧지 않게(지난번 = 오늘의 94~100%).
    const ratio = hold === 'same' ? (noDrop ? 0.94 + 0.06 * rng() : 0.94 + 0.12 * rng())
      : hold === 'better' ? 1 / (1.15 + 0.45 * rng()) : 1 / (0.5 + 0.35 * rng());
    let held = Math.max(10, Math.round(th * ratio));
    if (noDrop && held > th) held = Math.floor(th);
    if (t.sides) return holdSides(sets, held);
    return { repsPerSet: Array(sets).fill(1), heldSec: held, reps: sets };
  }
  const floor = ctx.unilateral ? 5 : (REPS[spec.id as ExerciseId]?.[2] ?? 5);
  const jig = (n: number) => Math.max(floor, n + randInt(rng, -2, 2));
  if (t.sides) {
    const left = Array.from({ length: sets }, (_, i) => jig(at(t.sides!.left, i)));
    const right = Array.from({ length: sets }, (_, i) => jig(at(t.sides!.right, i)));
    const repsPerSet = left.map((l, i) => l + right[i]!);
    return { repsPerSet, sides: { left, right }, heldSec: null, reps: repsPerSet.reduce((a, b) => a + b, 0) };
  }
  const repsPerSet = Array.from({ length: sets }, (_, i) => jig(at(t.repsPerSet, i)));
  return { repsPerSet, heldSec: null, reps: repsPerSet.reduce((a, b) => a + b, 0) };
}

/** 1세트 3~6회 모양의 비율(T2, E2). */
const SHORT_SET_RATE = 0.15;
/*
 * T2(E3): 예전에는 keepGoing·allBetter·fatigue·stillHit의 오늘 총 반복을 지난번의 ±15% 안에 두었다("비슷하게 했다"가 어긋나지 않게).
 * 이제 buildFacts가 반복 수가 20% 넘게 다르면 "오늘은 N세트 …회를 했습니다."로 말하므로 그 제한을 없앴다(반복 수가 크게 다른 사례도 배운다).
 */
/**
 * 오늘 문턱을 넘게 걸린 judge·guide 항목이 있으면 stillHit가 되는 결론(weightUpOk·fatigue·allBetter·keepGoing). 이 결론을 만들 때는 오늘 걸림을 문턱 아래로 둔다.
 * 반복 운동의 반복별 항목은 1회까지 남긴다(문턱은 2회 이상·20% 이상, T2 A8). 판정 6회 이하에서 1회가 20% 이상이면 문턱을 넘어 stillHit가 되므로
 * synthPair가 다시 뽑는다(수정 1회차). 버티기와 세트 항목은 한 번만 걸려도 문턱을 넘으므로 0으로 둔다.
 * 1회 걸림이 남은 줄의 결론은 buildFacts가 자세 칭찬 대신 중립 권유("같은 방식으로 기록을 이어 가")로 쓴다(수정 1회차 Important 2b).
 * 지난번 값은 바꿈에 맞춘다: same은 지난번도 같은 수, better는 지난번만 많이 걸림.
 */
const NO_TODAY_HIT_KINDS = new Set<ConclusionKind>(['weightUpOk', 'fatigue', 'allBetter', 'keepGoing']);

const pad2 = (n: number) => String(n).padStart(2, '0');

// ---- 결론 가능 여부 ----

const graded = (c: CheckSpec) => c.tier !== 'info';
function viewChecks(spec: ExerciseSpec, view: View): CheckSpec[] {
  const ids = spec.views.find((v) => v.view === view)?.checks ?? [];
  return spec.checks.filter((c) => ids.includes(c.id));
}
function viewAllows(spec: ExerciseSpec, view: View, kind: ConclusionKind, ctx: SynthCtx): boolean {
  const cs = viewChecks(spec, view);
  const hasGraded = cs.some(graded);
  if (WEIGHT_KINDS.has(kind)) return ctx.wr !== undefined && hasGraded;
  switch (kind) {
    case 'camera':
      // T2(E4): 판정 항목이 없는 운동(카프 레이즈)에는 "판정하지 못했다"는 결론이 나오지 않는다(앱도 판정 못 한 반복을 세지 않는다).
      return hasGraded;
    case 'judgeWorse':
      return cs.some((c) => c.tier === 'judge');
    case 'guideWorse':
      return cs.some((c) => c.tier === 'guide');
    case 'fatigue':
      return cs.some((c) => c.kind === 'fatigue');
    case 'allBetter':
    case 'stillHit':
      return hasGraded;
    default:
      return true;
  }
}

/** 이 운동에서 나올 수 있는 결론(촬영 각도 중 하나라도 가능하면). */
export function feasibleKinds(spec: ExerciseSpec, ctx: SynthCtx = legacyCtx(spec)): ConclusionKind[] {
  return KINDS.filter((k) => spec.views.some((v) => viewAllows(spec, v.view, k, ctx)));
}

// ---- 항목 값 ----

type Change = 'better' | 'worse' | 'same';

function passes(value: number, op: Op, threshold: number): boolean {
  switch (op) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
  }
}

function opThreshold(c: CheckSpec): { op: Op; threshold: number } | null {
  if (c.kind === 'tempo') return { op: c.op, threshold: c.thresholdMs };
  if (c.kind === 'custom') return c.op !== null && c.threshold !== null ? { op: c.op, threshold: c.threshold } : null;
  return { op: c.op, threshold: c.threshold };
}

/** 걸림 여부(wantHit)에 맞는 세트 값. 분포에서 먼저 뽑아 보고, 안 맞으면 문턱 근처에서 만든다. */
function setValue(c: CheckSpec, cd: CheckDist | undefined, wantHit: boolean, rng: Rng): number {
  const ot = opThreshold(c)!;
  if (cd?.values) {
    for (let i = 0; i < 12; i++) {
      const v = sampleQuantile(cd.values, rng);
      if (passes(v, ot.op, ot.threshold) === wantHit) return v;
    }
  }
  const span = Math.max(Math.abs(ot.threshold) * 0.4, 0.2);
  const d = span * (0.05 + 0.9 * rng());
  const up = ot.op === 'gt' || ot.op === 'gte';
  return (up === wantHit) ? ot.threshold + d : ot.threshold - d;
}

/** 반복별 항목의 기본 걸림 비율. 분포의 hitRate를 흔들어 쓰고, 없으면 0.05~0.5. */
function baseRate(cd: CheckDist | undefined, rng: Rng): number {
  if (cd?.hitRate !== null && cd?.hitRate !== undefined) return clamp(cd.hitRate * (0.4 + 1.2 * rng()), 0, 0.9);
  return 0.05 + 0.45 * rng();
}

const RATE_GAP = 0.1 + 1e-6;
/** 촬영 결론이 아닐 때 판정 못 한 반복의 최대 비율(T2, E4). */
const UNJUDGED_SPREAD = 0.5;

/** 반복별 항목 (오늘 걸림, 지난번 걸림). 판정 수 jt·jl. same이면 비율 차이 10%p 미만, worse면 10%p 이상 늘어남. */
function perRepHits(change: Change, jt: number, jl: number, p: number, rng: Rng): { ht: number; hl: number } {
  if (jt <= 0 || jl <= 0) return { ht: 0, hl: 0 }; // 판정한 반복이 없으면 걸림도 없다(비교도 안 된다)
  if (change === 'same') {
    const ht = Math.round(p * jt);
    const hl = Math.round((ht / jt) * jl);
    if (Math.abs(ht / jt - hl / jl) < RATE_GAP - 2e-6) return { ht, hl };
    // 판정 수가 작아 비율을 맞추지 못하면 양쪽 모두 0회로 둔다(지난번 판정 수는 그대로 = 지난번 반복 수 안).
    return { ht: 0, hl: 0 };
  }
  const low = clamp(p * 0.6, 0, 0.7);
  const high = Math.min(1, low + 0.15 + 0.45 * rng());
  const [jHi, jLo] = change === 'worse' ? [jt, jl] : [jl, jt];
  let hHi = Math.ceil(high * jHi);
  let hLo = Math.floor(low * jLo);
  if (hHi / jHi - hLo / jLo < RATE_GAP) { hHi = jHi; hLo = 0; }
  return change === 'worse' ? { ht: hHi, hl: hLo } : { ht: hLo, hl: hHi };
}

const hitIdx = (n: number) => Array.from({ length: n }, (_, i) => i);

function result(c: CheckSpec, value: number | null, hit: boolean, hits: number, judged: number, total: number): CheckResult {
  return { id: c.id, tier: c.tier, value, hit, hitIndexes: hitIdx(hits), judged, total, skipped: null };
}

const isPerRep = (c: CheckSpec) =>
  c.kind === 'angle' || c.kind === 'contact' || ((c.kind === 'tempo' || c.kind === 'custom') && c.aggregate === 'perRep');

// ---- 쌍 만들기 ----

type Plan = {
  changes: Map<string, Change>; // judge·guide 항목별 바꿈
  hold: Change; // 버틴 시간 바꿈(버티기 운동만 쓴다, Ruling 9)
  weight: 'up' | 'down' | 'same';
  fatigueHit: boolean;
  camera: boolean;
  hasLast: boolean;
};

const randChange = (rng: Rng): Change => pick(rng, ['better', 'worse', 'same'] as const);
const okChange = (rng: Rng): Change => (rng() < 0.5 ? 'same' : 'better');

/** kind가 나오도록 항목별 바꿈·무게·피로를 정한다(결론 우선순위는 buildFacts.ts). */
function planFor(kind: ConclusionKind, checks: CheckSpec[], isHold: boolean, rng: Rng): Plan {
  const g = checks.filter(graded);
  const judges = g.filter((c) => c.tier === 'judge');
  const guides = g.filter((c) => c.tier === 'guide');
  const target = judges.length > 0 ? judges : guides; // 무게 결론의 비교 대상(buildFacts와 같다)
  const changes = new Map<string, Change>();
  const set = (cs: CheckSpec[], f: () => Change) => cs.forEach((c) => changes.set(c.id, f()));
  const one = (cs: CheckSpec[], ch: Change) => changes.set(pick(rng, cs).id, ch);
  const others = (cs: CheckSpec[]) => g.filter((c) => !cs.includes(c));
  let weight: Plan['weight'] = 'same';
  let fatigueHit = rng() < 0.25;
  let hold: Change = randChange(rng);
  switch (kind) {
    case 'camera':
    case 'first':
      set(g, () => randChange(rng));
      weight = pick(rng, ['same', 'up', 'down'] as const);
      break;
    case 'weightUpWorse':
      set(g, () => randChange(rng));
      one(target, 'worse');
      weight = 'up';
      break;
    case 'weightUpOk':
      set(g, () => okChange(rng));
      weight = 'up';
      break;
    case 'weightDownBetter':
      set(others(target), () => randChange(rng));
      set(target, () => okChange(rng));
      one(target, 'better');
      weight = 'down';
      break;
    case 'judgeWorse':
      set(g, () => randChange(rng));
      one(judges, 'worse');
      weight = rng() < 0.3 ? 'down' : 'same';
      break;
    case 'guideWorse':
      set(judges, () => okChange(rng));
      set(guides, () => randChange(rng));
      // 버티기는 절반은 버틴 시간만 줄어든 사례로 만든다(버틴 시간도 guide 단계 항목이다).
      // 이때 자세 guide는 나빠지지 않게 두어 결론이 버틴 시간으로 나오게 한다.
      if (isHold && rng() < 0.5) { hold = 'worse'; set(guides, () => okChange(rng)); }
      else one(guides, 'worse');
      break;
    case 'fatigue':
      set(g, () => okChange(rng));
      hold = okChange(rng);
      fatigueHit = true;
      break;
    case 'allBetter':
      set(g, () => okChange(rng));
      hold = okChange(rng);
      if (isHold && rng() < 0.35) hold = 'better';
      else one(g, 'better');
      fatigueHit = false;
      break;
    case 'stillHit': {
      // 오늘 문턱을 넘게 걸린 항목이 남고(나빠지지 않음), 무게는 올림 25%·내림 15%·같음 60%.
      set(g, () => okChange(rng));
      hold = okChange(rng);
      const u = rng();
      weight = u < 0.25 ? 'up' : u < 0.4 ? 'down' : 'same';
      break;
    }
    case 'keepGoing':
      set(g, () => 'same');
      hold = 'same';
      weight = rng() < 0.3 ? 'down' : 'same';
      fatigueHit = false;
      break;
  }
  return {
    changes,
    hold,
    weight,
    fatigueHit,
    camera: kind === 'camera',
    hasLast: kind === 'first' ? false : kind === 'camera' ? rng() < 0.7 : true,
  };
}

function weights(kind: ConclusionKind, rel: Plan['weight'], rng: Rng, ctx: SynthCtx): { t: number | null; l: number | null } {
  const w = ctx.wr;
  if (!w) return { t: null, l: null };
  // 대상 길은 대상이 이름을 정하므로 무게 있음·없음을 섞지 않는다(optional 무시).
  const weighted = ctx.target !== undefined || WEIGHT_KINDS.has(kind) || w.optional === undefined || rng() < w.optional;
  if (!weighted) return { t: null, l: null };
  const n = Math.round((w.max - w.min) / w.step);
  const l = w.min + w.step * randInt(rng, 2, n - 2);
  const d = w.step * randInt(rng, 1, 2);
  const t = rel === 'up' ? l + d : rel === 'down' ? l - d : l;
  return { l, t: clamp(t, w.min, w.max) }; // 범위(최솟값~최댓값)를 넘지 않는다
}

function summarize(
  spec: ExerciseSpec, checks: CheckSpec[], shape: Shape, weightKg: number | null, date: string,
  results: CheckResult[], unjudged: number, ctx: SynthCtx,
): ExerciseSummary {
  const ex = spec.id as ExerciseId;
  const sc: SummaryCheck[] = checks.map((c, i) => toSummaryCheck(c, results[i]!));
  const t = ctx.target;
  return {
    exercise: ex,
    label: t ? coachExerciseLabel(t.exercise, t.equipment, t.variant) : coachExerciseLabel(ex, resolveEquipment(ex, undefined, weightKg ?? undefined)),
    ...(t ? { equipment: t.equipment, variant: t.variant } : {}),
    date,
    weightKg,
    repsPerSet: shape.repsPerSet,
    ...(shape.sides ? { sides: shape.sides } : {}),
    heldSec: shape.heldSec,
    checks: sc,
    unjudged: { count: unjudged, total: shape.reps },
  };
}

function tryPair(spec: ExerciseSpec, base: ExerciseDist[] | null, rng: Rng, kind: ConclusionKind, ctx: SynthCtx) {
  const views = spec.views.filter((v) => viewAllows(spec, v.view, kind, ctx));
  if (views.length === 0) return null;
  const view = pick(rng, views).view;
  const checks = viewChecks(spec, view);
  const dist = base && base.length > 0 ? pickWeighted(base, rng) : null;
  const plan = planFor(kind, checks, spec.kind === 'hold', rng);
  const w = weights(kind, plan.weight, rng, ctx);

  const ts = makeShape(spec, rng, ctx);
  const noDrop = kind === 'allBetter' || kind === 'fatigue'; // 버틴 시간이 줄지 않아야 하는 결론
  const ls = nearShape(spec, ts, rng, ctx, plan.hold, noDrop);
  // T2(E4): 판정 못 한 반복은 촬영 결론이 아니면 절반까지(앱 문턱 50% 초과가 촬영 결론이다). 판정 항목이 없는 운동은 0.
  const anyGraded = checks.some(graded);
  const unj = (reps: number) => (!anyGraded || rng() < 0.5 ? 0 : Math.floor(reps * UNJUDGED_SPREAD * rng()));
  const uT = plan.camera
    ? (ts.reps >= 2 ? Math.min(ts.reps, Math.ceil(ts.reps * (0.55 + 0.4 * rng()))) : ts.reps)
    : unj(ts.reps);
  const uL = unj(ls.reps);

  const tRes: CheckResult[] = [];
  const lRes: CheckResult[] = [];
  for (const c of checks) {
    const cd = dist?.checks[c.id];
    const jr = cd ? clamp(cd.judgedRate, 0.5, 1) : 0.85 + 0.15 * rng();
    // 판정할 수 있는 반복 = 세트 반복 합 − 판정 못 한 반복. 0이면 판정 0·값 없음.
    const remT = ts.reps - uT;
    const remL = ls.reps - uL;
    const judgedOf = (rem: number) => (rem <= 0 ? 0 : Math.max(1, Math.round(rem * jr)));
    const jt = judgedOf(remT);
    const jl = judgedOf(remL);
    if (c.kind === 'fatigue') {
      const jT = remT > 0 && Math.max(...ts.repsPerSet) >= c.minReps ? remT : 0;
      const jL = remL > 0 && Math.max(...ls.repsPerSet) >= c.minReps ? remL : 0;
      const vt = setValue(c, cd, plan.fatigueHit, rng);
      const vl = setValue(c, cd, rng() < 0.25, rng);
      tRes.push(result(c, jT > 0 ? vt : null, false, 0, jT, ts.reps));
      lRes.push(result(c, jL > 0 ? vl : null, false, 0, jL, ls.reps));
      continue;
    }
    if (c.tier === 'info') {
      // 버틴 시간은 세트 중앙값(초)이다. 나머지 info는 분포나 합성 범위에서 뽑는다.
      const info = (s: Shape) => {
        if (c.id === 'holdTime') return Math.round((s.heldSec ?? 0) / s.reps);
        if (cd?.values) return sampleQuantile(cd.values, rng);
        const [lo, hi] = INFO_RANGE[c.id] ?? [0, 1];
        return lo + (hi - lo) * rng();
      };
      tRes.push(result(c, remT > 0 ? info(ts) : null, false, 0, Math.max(0, remT), ts.reps));
      lRes.push(result(c, remL > 0 ? info(ls) : null, false, 0, Math.max(0, remL), ls.reps));
      continue;
    }
    const change = plan.changes.get(c.id) ?? 'same';
    const noHit = NO_TODAY_HIT_KINDS.has(kind);
    if (isPerRep(c)) {
      const h = perRepHits(change, jt, jl, baseRate(cd, rng), rng);
      if (noHit) {
        // 반복 운동은 오늘 1회까지(문턱 아래), 버티기는 0세트. same은 지난번도 같은 수로 둔다(걸린 수 차이 2 미만 = 같음).
        h.ht = spec.kind === 'hold' ? 0 : Math.min(h.ht, 1);
        if (change === 'same') h.hl = Math.min(h.ht, jl);
      }
      tRes.push(result(c, null, h.ht > 0, h.ht, jt, ts.reps));
      lRes.push(result(c, null, h.hl > 0, h.hl, jl, ls.reps));
    } else {
      const both = rng() < (cd?.hitRate ?? 0.3) && !noHit;
      const [ht, hl] = change === 'worse' ? [true, false] : change === 'better' ? [false, true] : [both, both];
      tRes.push(jt > 0 ? result(c, setValue(c, cd, ht, rng), ht, 0, jt, ts.reps) : result(c, null, false, 0, 0, ts.reps));
      lRes.push(jl > 0 ? result(c, setValue(c, cd, hl, rng), hl, 0, jl, ls.reps) : result(c, null, false, 0, 0, ls.reps));
    }
  }

  const month = randInt(rng, 1, 12);
  const day = randInt(rng, 8, 28);
  const today = summarize(spec, checks, ts, w.t, `${pad2(month)}/${pad2(day)}`, tRes, uT, ctx);
  const last = plan.hasLast
    ? summarize(spec, checks, ls, w.l, `${pad2(month)}/${pad2(day - randInt(rng, 2, 7))}`, lRes, uL, ctx)
    : null;
  return { today, last };
}

function pickWeighted(ds: ExerciseDist[], rng: Rng): ExerciseDist {
  const total = ds.reduce((a, d) => a + d.weight, 0);
  let u = rng() * total;
  for (const d of ds) {
    u -= d.weight;
    if (u < 0) return d;
  }
  return ds[ds.length - 1]!;
}

export type SummaryPair = { today: ExerciseSummary; last: ExerciseSummary | null };

/** kind가 나오는 오늘·지난번 요약 한 쌍. 여러 번 시도해도 안 되면 null. */
export function synthPair(spec: ExerciseSpec, base: ExerciseDist[] | null, rng: Rng, kind: ConclusionKind, ctx: SynthCtx = legacyCtx(spec)): SummaryPair | null {
  for (let i = 0; i < 30; i++) {
    const p = tryPair(spec, base, rng, kind, ctx);
    if (p && buildCoachFacts(p.today, p.last).kind === kind) return p;
  }
  return null;
}

/**
 * 운동 하나의 요약 쌍들: 나올 수 있는 결론마다 하나씩.
 * base = 그 운동의 데이터셋 항목 분포(검토 결과 파일들, 없으면 null). 지시서의 SummaryCheck[] 대신 분포를 받는다.
 */
export function synthSummaries(spec: ExerciseSpec, base: ExerciseDist[] | null, rng: Rng): SummaryPair[] {
  const out: SummaryPair[] = [];
  for (const k of feasibleKinds(spec)) {
    const p = synthPair(spec, base, rng, k);
    if (p) out.push(p);
  }
  return out;
}

// ---- 입력 줄 ----

export type InputRow = {
  id: string;
  exercise: string;
  kind: ConclusionKind;
  user: string;
  facts: CoachFacts;
  mustTerms: string[];
  forbidden: string[];
  source: 'dataset' | 'synthetic';
  /** 대상 모드에서만: targetKey(운동/도구/방식) */
  target?: string;
};

// ---- 대상(운동 × 도구 × 방식) ----

export type CoachTarget = { exercise: ExerciseId; equipment: Equipment; variant: Variant };

export const targetKey = (t: CoachTarget): string => `${t.exercise}/${t.equipment}/${t.variant}`;

/**
 * 코치 대상 목록. 운동·도구·방식 목록 순서 그대로. trained/untrained는 coachUsesLlm이 true/false인 것.
 * 계획 3 재학습(lora_v3e) 뒤로는 46개 모두 trained이고 untrained는 비어 있다.
 */
export function coachTargets(which: 'trained' | 'untrained' | 'all'): CoachTarget[] {
  const out: CoachTarget[] = [];
  for (const exercise of Object.keys(EXERCISES) as ExerciseId[]) {
    for (const equipment of equipmentsOf(exercise)) {
      for (const variant of variantsOf(exercise, equipment)) {
        const llm = coachUsesLlm(exercise, equipment, variant);
        if (which === 'all' || (which === 'trained') === llm) out.push({ exercise, equipment, variant });
      }
    }
  }
  return out;
}

/** 대상의 설정과 쌍 만들기 설정. 앱 summarize와 같은 모양(항목 거르기·한쪽 여부·무게 범위)이다. */
export function targetSetup(t: CoachTarget): { spec: ExerciseSpec; ctx: SynthCtx } {
  registerBuiltinSpecs(); // 멱등
  const spec = specFor(t.exercise, t.equipment, t.variant);
  if (!spec) throw new Error(`운동 설정이 없음: ${targetKey(t)}`);
  return {
    spec,
    ctx: {
      wr: t.equipment === 'bodyweight' ? undefined : weightRange(t.exercise, t.equipment),
      unilateral: isUnilateral(t.exercise, t.equipment, t.variant),
      target: t,
    },
  };
}

export type MakeInputsOptions = {
  /** 대상 모드(targets)에서는 쓰지 않는다. */
  specs?: ExerciseSpec[];
  /** 주면 specs·total·perExercise를 무시하고 대상마다 n개를 만든다. */
  targets?: { target: CoachTarget; n: number }[];
  dists: Record<string, ExerciseDist[]>;
  seed: number;
  /** id 앞머리. val은 coach-inputs --val(학습 검증 몫, coach-v4 T4). */
  split: 'train' | 'eval' | 'val';
  /** 전체 개수(운동마다 고르게 나눈다). perExercise가 있으면 그것을 쓴다. */
  total?: number;
  perExercise?: number;
  /** factsKey가 이 안에 있는 입력은 만들지 않는다(학습과 평가가 겹치지 않게). */
  exclude?: Set<string>;
};

/** 운동마다 개수를 나누고, 운동별로 그 운동에서 가능한 결론 중 지금까지 가장 적게 나온 것을 고른다. */
function planSlots(feas: ConclusionKind[][], counts: number[]): { index: number; kind: ConclusionKind }[] {
  const kindN = new Map<ConclusionKind, number>(KINDS.map((k) => [k, 0]));
  const exKind = feas.map(() => new Map<ConclusionKind, number>());
  const left = [...counts];
  const slots: { index: number; kind: ConclusionKind }[] = [];
  while (left.some((n) => n > 0)) {
    feas.forEach((_, i) => {
      if (left[i]! <= 0 || feas[i]!.length === 0) return;
      // 운동 안에서 한 결론이 그 운동 평균의 2배를 넘지 않게 한다(넘으면 남은 결론 중에서 고른다).
      const cap = Math.ceil((2 * counts[i]!) / feas[i]!.length);
      const open = feas[i]!.filter((k) => (exKind[i]!.get(k) ?? 0) < cap);
      const cands = open.length > 0 ? open : feas[i]!;
      let best = cands[0]!;
      for (const k of cands) {
        const a = [kindN.get(k)!, exKind[i]!.get(k) ?? 0];
        const b = [kindN.get(best)!, exKind[i]!.get(best) ?? 0];
        if (a[0]! < b[0]! || (a[0] === b[0] && a[1]! < b[1]!)) best = k;
      }
      kindN.set(best, kindN.get(best)! + 1);
      exKind[i]!.set(best, (exKind[i]!.get(best) ?? 0) + 1);
      left[i]!--;
      slots.push({ index: i, kind: best });
    });
  }
  return slots;
}

/** 겹침 판단 열쇠: 날짜를 뺀 오늘·지난번 기록. 같으면 같은 입력으로 본다(날짜만 다른 입력은 겹친다). */
export function factsKey(f: CoachFacts): string {
  const noDate = (r: Record<string, string> | null) => {
    if (!r) return null;
    const { 날짜: _d, ...rest } = r;
    return rest;
  };
  return JSON.stringify([f.운동, noDate(f.오늘), noDate(f.지난번)]);
}

/** jsonl 줄들(입력 줄은 facts, 평가 세트 줄은 input)에서 factsKey 집합을 만든다. 학습이 공식 평가 세트를 피하는 데 쓴다. */
export function factsKeysOf(rows: Record<string, unknown>[]): Set<string> {
  return new Set(rows.map((r, i) => {
    const f = r.facts ?? r.input;
    if (!f) throw new Error(`facts도 input도 없는 줄입니다(${i + 1}번째 줄)`);
    return factsKey(f as CoachFacts);
  }));
}

/** 평가 세트 파일을 새로 쓰려는데 이미 있으면 오류 문장, 아니면 null. 공식 세트는 한 번 정하면 바꾸지 않는다. */
export function overwriteEvalSetError(path: string, exists: boolean): string | null {
  return exists ? `${path}가 이미 있습니다. 공식 평가 세트는 바꾸지 않습니다. 다른 경로를 주거나 직접 지우십시오.` : null;
}

/**
 * 계획 2(lora_v2) 학습 범위 안의 운동인가(어느 도구로든 inV2CoachScope). 옛 길이라 범위를 고정해 둔다. 2026-12-11에 더한 운동(숄더 프레스 등)은 범위 밖이라
 * 학습·평가 입력을 만들지 않는다. 운동 목록은 기존 17개 그대로지만, 덤벨 두 개 운동의 무게 범위를 두 손 합 기준(옛 한 손 범위의 2배,
 * WEIGHT_RANGES)으로 바꿨으므로 같은 시드라도 그 운동들의 무게 값은 전(2026-12-11 이전)과 다르다(뽑는 칸 수가 같아 무게만 2배가 된다).
 */
function usesLlm(spec: ExerciseSpec): boolean {
  const eqs = equipmentsOf(spec.id as ExerciseId) ?? [];
  return eqs.some((eq) => inV2CoachScope(spec.id as ExerciseId, eq));
}

/** 학습·평가 입력 줄. 같은 시드면 같은 결과이고, 같은 factsKey는 두 번 나오지 않는다. */
export function makeInputs(o: MakeInputsOptions): InputRow[] {
  return makeInputRows(o).map(({ pair: _p, ...r }) => r);
}

/** makeInputs와 같고, 줄마다 만든 요약 쌍(pair)을 함께 돌려준다(검사·테스트용). */
export function makeInputRows(o: MakeInputsOptions): (InputRow & { pair: SummaryPair })[] {
  const rng = mulberry32(o.seed);
  // 한 칸 = 운동 하나(옛 길) 또는 대상 하나(대상 길). 칸마다 spec·설정·개수가 정해진다.
  type Cell = { spec: ExerciseSpec; ctx: SynthCtx; count: number };
  let cells: Cell[];
  if (o.targets) {
    cells = o.targets.map(({ target, n }) => ({ ...targetSetup(target), count: n }));
  } else {
    const specs = (o.specs ?? []).filter(usesLlm);
    cells = specs.map((spec, i) => {
      let count: number;
      if (o.perExercise !== undefined) count = o.perExercise;
      else {
        const total = o.total ?? 0;
        count = Math.floor(total / specs.length) + (i < total % specs.length ? 1 : 0);
      }
      return { spec, ctx: legacyCtx(spec), count };
    });
  }
  const seen = new Set<string>(o.exclude ?? []);
  const rows: (Omit<InputRow, 'id'> & { pair: SummaryPair })[] = [];
  const slots = planSlots(cells.map((c) => feasibleKinds(c.spec, c.ctx)), cells.map((c) => c.count));
  for (const { index, kind } of slots) {
    const { spec, ctx } = cells[index]!;
    const base = o.dists[spec.id] ?? null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const p = synthPair(spec, base, rng, kind, ctx);
      if (!p) break;
      const facts = buildCoachFacts(p.today, p.last);
      const key = factsKey(facts);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        exercise: spec.id, kind, user: coachUserMessage(facts), facts, mustTerms: facts.mustTerms, forbidden: facts.forbidden,
        source: base && base.length > 0 ? 'dataset' : 'synthetic', pair: p,
        ...(ctx.target ? { target: targetKey(ctx.target) } : {}),
      });
      break;
    }
  }
  // 운동·결론 순서가 몰리지 않게 섞고 번호를 붙인다.
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rows[i], rows[j]] = [rows[j]!, rows[i]!];
  }
  return rows.map((r, i) => ({ id: `${o.split}-${String(i + 1).padStart(4, '0')}`, ...r }));
}

// ---- 평가 세트(ml/llm_coach/eval_cases.jsonl) ----

/** run_eval.py·checks.py가 읽는 형식(id, input, must, forbidden)에 운동·결론·출처를 더한다. */
export type EvalCaseRow = {
  id: string;
  exercise: string;
  kind: ConclusionKind;
  source: InputRow['source'];
  input: {
    운동: string;
    오늘: Record<string, string>;
    지난번: Record<string, string> | null;
    '좋아진 점': string[];
    '나빠진 점': string[];
    결론: string;
    근거: string[];
  };
  must: string[];
  forbidden: string[];
};

/** 평가 입력에서 n개를 고른다: 결론을 돌아가며, 아직 안 쓴 운동을 먼저. */
export function pickEvalCases<T extends InputRow>(rows: T[], n: number): T[] {
  const used = new Map<string, number>();
  const taken = new Set<string>();
  const out: T[] = [];
  for (let i = 0; out.length < n && i < n * 4; i++) {
    const kind = KINDS[i % KINDS.length]!;
    const cands = rows.filter((r) => r.kind === kind && !taken.has(r.id));
    if (cands.length === 0) continue;
    let best = cands[0]!;
    for (const r of cands) if ((used.get(r.exercise) ?? 0) < (used.get(best.exercise) ?? 0)) best = r;
    taken.add(best.id);
    used.set(best.exercise, (used.get(best.exercise) ?? 0) + 1);
    out.push(best);
  }
  return out;
}

/** 평가 세트 B용: 세트 A(a)와 id(toEvalCase 기준)·factsKey가 겹치는 입력을 빼고 n개를 고른다. 같은 입력이면 같은 결과다. */
export function pickEvalCasesB<T extends InputRow>(rows: T[], n: number, a: { id: string; input: Pick<CoachFacts, '운동' | '오늘' | '지난번'> }[]): T[] {
  const ids = new Set(a.map((c) => c.id));
  const keys = new Set(a.map((c) => factsKey(c.input as CoachFacts)));
  return pickEvalCases(rows.filter((r) => !ids.has(toEvalCase(r).id) && !keys.has(factsKey(r.facts))), n);
}

/**
 * 평가 세트 C용: 결론을 돌아가며 n개를 고른다. 한 대상은 한 번만 쓰고(운동 다양성), factsKey가 avoid(세트 A·B)에 있으면 건너뛴다.
 * 같은 결론 안에서는 아직 안 쓴 운동을 먼저 고르고, 같은 입력이면 같은 결과다.
 */
export function pickEvalCasesC<T extends InputRow>(rows: T[], n: number, avoid: Set<string>): T[] {
  const usedTargets = new Set<string>();
  const usedEx = new Map<string, number>();
  const out: T[] = [];
  const pool = rows.filter((r) => !avoid.has(factsKey(r.facts)));
  // 결론 한 바퀴에 하나씩, 한 바퀴 동안 하나도 못 고르면 끝낸다.
  for (let progress = true; out.length < n && progress; ) {
    progress = false;
    for (const kind of KINDS) {
      if (out.length >= n) break;
      const cands = pool.filter((r) => r.kind === kind && !usedTargets.has(r.target ?? r.id));
      if (cands.length === 0) continue;
      let best = cands[0]!;
      for (const r of cands) if ((usedEx.get(r.exercise) ?? 0) < (usedEx.get(best.exercise) ?? 0)) best = r;
      usedTargets.add(best.target ?? best.id);
      usedEx.set(best.exercise, (usedEx.get(best.exercise) ?? 0) + 1);
      out.push(best);
      progress = true;
    }
  }
  return out;
}

export function toEvalCase(r: InputRow): EvalCaseRow {
  const f = r.facts;
  return {
    id: `${r.exercise}_${r.kind}_${r.id.split('-').pop()}`,
    exercise: r.exercise,
    kind: r.kind,
    source: r.source,
    input: {
      운동: f.운동,
      오늘: f.오늘,
      지난번: f.지난번,
      '좋아진 점': f['좋아진 점'],
      '나빠진 점': f['나빠진 점'],
      결론: f.결론,
      근거: f.근거,
    },
    must: f.mustTerms,
    forbidden: f.forbidden,
  };
}

// ---- stillHit 평가 입력(KINDS·학습 입력과 따로) ----

export type StillHitOptions = { dists: Record<string, ExerciseDist[]>; seed: number; n: number; exclude?: Set<string> };
/** stillHit 결론의 앞 문장 종류. */
export type StillHitLead = 'same' | 'better' | 'weightUp';
export function stillHitLead(f: CoachFacts): StillHitLead {
  // T2: 결론 앞 문장은 이제 걸린 사실이라 좋아짐 여부는 '좋아진 점'으로 본다.
  return f.결론.startsWith('무게를 올린') ? 'weightUp' : f['좋아진 점'].length > 0 ? 'better' : 'same';
}

/** 요약 항목의 걸림을 바꾼다(perRep은 걸린 반복 수, set은 걸림 여부·값). */
function withHit(s: ExerciseSummary, id: string, f: (c: SummaryCheck) => SummaryCheck): ExerciseSummary {
  return { ...s, checks: s.checks.map((c) => (c.id === id ? f(c) : c)) };
}
/** keep 밖의 judge·guide 항목을 걸리지 않게 한다(오늘·지난번 같이 바꾸므로 비교 결과는 same이다). */
function clearOthers(s: ExerciseSummary, keep: string): ExerciseSummary {
  return { ...s, checks: s.checks.map((c) => (c.tier === 'info' || c.id === keep ? c : { ...c, hit: 0 })) };
}

/**
 * stillHit 평가 입력 n개(학습 KINDS·해시와 상관없다). 진짜 buildCoachFacts를 거쳐 kind가 stillHit인 것만 담는다.
 * - 꼭 넣는 2개: 맨몸 스쿼트 빠른 내림(set)이 결론 항목인 것, 푸시업 몸 일직선(perRep)이 결론 항목인 것.
 *   synthPair로 만든 쌍에서 다른 judge·guide 항목의 걸림을 오늘·지난번 모두 0으로 두어 그 항목이 결론이 되게 한다.
 * - 나머지: 대상(운동 × 도구 × 방식)마다 하나씩 돌아가며, 앞 문장 종류(비슷함·좋아짐·무게 올림)를 고루 채운다.
 * - exclude(공식 세트 등)와 factsKey가 겹치지 않고, 같은 입력은 두 번 나오지 않는다. 같은 시드면 같은 결과다.
 */
export function makeStillHitRows(o: StillHitOptions): (InputRow & { pair: SummaryPair })[] {
  const rng = mulberry32(o.seed);
  const seen = new Set<string>(o.exclude ?? []);
  const out: (InputRow & { pair: SummaryPair })[] = [];
  const push = (t: CoachTarget, pair: SummaryPair, spec: ExerciseSpec): boolean => {
    const facts = buildCoachFacts(pair.today, pair.last);
    if (facts.kind !== 'stillHit') return false;
    const key = factsKey(facts);
    if (seen.has(key)) return false;
    seen.add(key);
    const base = o.dists[spec.id];
    out.push({
      id: `stillhit-${String(out.length + 1).padStart(4, '0')}`, exercise: spec.id, kind: 'stillHit', user: coachUserMessage(facts), facts,
      mustTerms: facts.mustTerms, forbidden: facts.forbidden, source: base && base.length > 0 ? 'dataset' : 'synthetic', target: targetKey(t), pair,
    });
    return true;
  };
  const gen = (t: CoachTarget) => {
    const { spec, ctx } = targetSetup(t);
    return { spec, pair: synthPair(spec, o.dists[spec.id] ?? null, rng, 'stillHit', ctx) };
  };

  // 꼭 넣는 사례
  const forced: { target: CoachTarget; id: string; shape: (p: SummaryPair) => SummaryPair | null; want: string }[] = [
    {
      target: { exercise: 'squat', equipment: 'bodyweight', variant: 'standard' as Variant }, id: 'descent', want: '천천히',
      shape: (p) => {
        if (!p.last) return null;
        const v = (lo: number) => Math.round((lo + 0.4 * rng()) * 10) / 10; // 기준(2초)보다 빠른 내림
        const slow = (s: ExerciseSummary, value: number) => withHit(clearOthers(s, 'descent'), 'descent', (c) => (c.judged > 0 ? { ...c, hit: 1, value } : c));
        return { today: slow(p.today, v(0.5)), last: slow(p.last, v(0.5)) };
      },
    },
    {
      target: { exercise: 'pushup', equipment: 'bodyweight', variant: 'standard' as Variant }, id: 'bodyLine', want: '곧게',
      shape: (p) => {
        if (!p.last) return null;
        const r = 0.3 + 0.7 * rng(); // 오늘·지난번 같은 비율로 걸림
        const line = (s: ExerciseSummary) => withHit(clearOthers(s, 'bodyLine'), 'bodyLine', (c) => ({ ...c, hit: Math.max(1, Math.round(r * c.judged)) }));
        return { today: line(p.today), last: line(p.last) };
      },
    },
  ];
  for (const fc of forced) {
    for (let i = 0; i < 50; i++) {
      const { spec, pair } = gen(fc.target);
      const shaped = pair && fc.shape(pair);
      if (!shaped) continue;
      const f = buildCoachFacts(shaped.today, shaped.last);
      if (f.kind === 'stillHit' && f.결론.includes(fc.want) && push(fc.target, shaped, spec)) break;
    }
  }

  // 나머지: 앞 문장 종류를 고루(무게 올림은 무게 있는 대상에서만 나온다)
  const left = o.n - out.length;
  const quota: Record<StillHitLead, number> = { weightUp: Math.min(4, left), better: 0, same: 0 };
  quota.better = Math.ceil((left - quota.weightUp) / 2);
  quota.same = left - quota.weightUp - quota.better;
  for (const r of out) quota[stillHitLead(r.facts)]--;
  const targets = coachTargets('all').filter((t) => !out.some((r) => r.target === targetKey(t)));
  // 대상 순서를 섞어 운동이 고루 나오게 한다.
  for (let i = targets.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [targets[i], targets[j]] = [targets[j]!, targets[i]!];
  }
  const usedEx = new Map<string, number>();
  // 마지막 바퀴(round 3)는 몫이 안 찼을 때 종류를 가리지 않고 채운다.
  for (let round = 0; round < 4 && out.length < o.n; round++) {
    for (const t of targets) {
      if (out.length >= o.n) break;
      if (out.some((r) => r.target === targetKey(t))) continue;
      // 한 바퀴에서는 운동마다 하나만(같은 운동의 다른 도구·방식은 다음 바퀴)
      if (round < 3 && (usedEx.get(t.exercise) ?? 0) > round) continue;
      for (let i = 0; i < 8; i++) {
        const { spec, pair } = gen(t);
        if (!pair) break;
        const lead = stillHitLead(buildCoachFacts(pair.today, pair.last));
        if (round < 3 && quota[lead] <= 0) continue;
        if (push(t, pair, spec)) {
          quota[lead]--;
          usedEx.set(t.exercise, (usedEx.get(t.exercise) ?? 0) + 1);
          break;
        }
      }
    }
  }
  return out;
}
