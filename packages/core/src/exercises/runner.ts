import type { PoseFrame } from '../types';
import { SignalFilter } from '../pose/signal';
import { RepCounter, type RepEvent } from '../counter/repCounter';
import { AdaptiveRepCounter } from '../counter/adaptiveRepCounter';
import { HoldTimer } from '../counter/holdTimer';
import { AlternatingPairer } from '../counter/alternatingPairer';
import type { SetSide } from '../session/model';
import { EMA_ALPHA, EXERCISES, armImageAngleOf, exerciseDefFor, type AdaptiveRepExerciseDef, type ExerciseDef, type ExerciseId } from './definitions';
import { isAlternatingTracker, type Variant } from './variant';

export { EXERCISES, exerciseDefFor };

/** 반복 세기 신호의 튐 자르기: 최근 SPIKE_WINDOW장 중앙값에서 SPIKE_MAX_JUMP(신호 단위, 대개 도)보다 벗어난 값만 버린다 */
export const SPIKE_WINDOW = 3;
export const SPIKE_MAX_JUMP = 15;

export type { ExerciseId, StartMode, ExerciseDef, RepExerciseDef, FixedRepExerciseDef, AdaptiveRepExerciseDef, HoldExerciseDef } from './definitions';

/** 지금 프레임이 왜 안 세어지는지 / 어떻게 보정됐는지. 우선순위는 notVisible > notReady > calibratedByDefault. */
export type Diagnosis = 'ok' | 'notVisible' | 'notReady' | 'calibratedByDefault';

export type RepTrackerState = {
  kind: 'reps';
  count: number;
  lastRep: RepEvent | null;
  /** 번갈아 추적기만 채운다: 마지막으로 짝이 된 두 팔 반복. lastRep과 같은 때에 바뀐다 */
  lastArmPair?: { first: { side: SetSide; rep: RepEvent }; second: { side: SetSide; rep: RepEvent } } | null;
  /** 번갈아 추적기만 채운다: 확정된 팔 반복의 누적 수(짝이 안 되어 세지 않은 반복도 포함). 쉼 판정이 움직임을 알아보는 데 쓴다 */
  armRepCount?: number;
  /** 준비 자세 보정 중이면 'calibrating'(신호가 끊겨도 유지) */
  phase: 'calibrating' | 'rest' | 'out' | 'turned' | 'paused';
  /** 준비 자세 기준값(도). 준비 자세 기준 운동이 보정을 마친 뒤에만 숫자, 그 외 null */
  baseline: number | null;
  diagnosis: Diagnosis;
};

export type HoldTrackerState = {
  kind: 'hold';
  heldMs: number;
  state: 'idle' | 'holding' | 'ended';
  diagnosis: Diagnosis;
};

export type TrackerState = RepTrackerState | HoldTrackerState;

type KindOf<I extends ExerciseId> = (typeof EXERCISES)[I]['kind'];
type StateOfKind<K extends 'reps' | 'hold'> = K extends 'reps' ? RepTrackerState : HoldTrackerState;
/** 운동 id에 맞는 상태 타입(id가 리터럴이면 좁혀지고, ExerciseId 전체면 유니온). */
export type StateFor<I extends ExerciseId> = StateOfKind<KindOf<I>>;

export type Tracker<S extends TrackerState = TrackerState> = {
  push(f: PoseFrame): S;
  state(): S;
  /** 번갈아 추적기만 있다: 짝을 기다리던 팔 반복을 버린다(세트 시작 전에 끝난 팔 반복이 첫 짝에 섞이지 않게) */
  discardPending?(): void;
};

/** 프레임이 올 때마다 push()가 그 자리에서 현재 상태를 돌려준다. 시간은 frame.t만 쓴다. 방식을 주면 그 방식의 정의(exerciseDefFor)를 쓴다. */
export function createTracker<I extends ExerciseId>(id: I, variant?: Variant): Tracker<StateFor<I>>;
export function createTracker(id: ExerciseId, variant?: Variant): Tracker {
  const def: ExerciseDef = exerciseDefFor(id, variant);

  if (def.kind === 'hold') {
    const timer = new HoldTimer(def.hold);
    let diagnosis: Diagnosis = 'ok';
    const state = (): HoldTrackerState => ({ kind: 'hold', heldMs: timer.heldMs, state: timer.state, diagnosis });
    return {
      push(f) {
        const holding = def.holding(f);
        diagnosis = holding === null ? 'notVisible' : 'ok';
        timer.update(f.t, holding);
        return state();
      },
      state,
    };
  }

  if (isAlternatingTracker(id, variant) && def.kind === 'reps' && def.mode === 'adaptive') {
    return createAlternatingTracker(def);
  }

  // 판정 전략에 따라 카운터를 하나만 만든다. 어느 쪽이든 count·phase는 같은 모양이다.
  const adaptive = def.mode === 'adaptive' ? new AdaptiveRepCounter(def.adaptive) : null;
  const fixed = def.mode === 'fixed' ? new RepCounter(def.rep) : null;
  const counter = adaptive ?? fixed;
  if (!counter) throw new Error(`알 수 없는 카운터 방식: ${id}`);
  const ema = new SignalFilter(SPIKE_WINDOW, SPIKE_MAX_JUMP, EMA_ALPHA);
  let lastRep: RepEvent | null = null;
  let seen: 'visible' | 'notVisible' | 'notReady' = 'visible';
  const diagnose = (): Diagnosis => {
    if (seen !== 'visible') return seen;
    const src = adaptive?.calibrationSource;
    return src === 'default' ? 'calibratedByDefault' : 'ok';
  };
  const state = (): RepTrackerState => ({
    kind: 'reps',
    count: counter.count,
    lastRep,
    phase: counter.phase,
    baseline: adaptive?.baseline ?? null,
    diagnosis: diagnose(),
  });
  return {
    push(f) {
      // NaN/Infinity가 Ema에 들어가면 이후 값이 영구히 NaN이 되므로 null로 바꿔 넣는다.
      const raw = def.signal(f);
      const safe = raw !== null && Number.isFinite(raw) ? raw : null;
      const s = ema.next(safe);
      // 준비 자세 확인은 보정 중에만 필요하다. 보정이 끝나면 프레임마다 계산하지 않는다.
      const ready = adaptive && def.mode === 'adaptive' && !adaptive.calibrated ? def.ready(f) : true;
      const ev = adaptive ? adaptive.update(f.t, s, ready) : fixed?.update(f.t, s) ?? null;
      if (ev) lastRep = ev;
      seen = safe === null ? 'notVisible' : adaptive && !adaptive.calibrated && ready === false ? 'notReady' : 'visible';
      return state();
    },
    state,
  };
}

const ARM_SIDES: readonly SetSide[] = ['right', 'left'];

/**
 * 번갈아 컬: 팔마다 Ema·AdaptiveRepCounter를 하나씩 두고, 팔 반복이 확정될 때마다 AlternatingPairer에 넣는다.
 * 짝이 나와야 count·lastRep·lastArmPair가 바뀐다. 두 팔 상태는 한 상태로 합친다.
 */
function createAlternatingTracker(def: AdaptiveRepExerciseDef): Tracker {
  const arms = ARM_SIDES.map((side) => ({ side, ema: new SignalFilter(SPIKE_WINDOW, SPIKE_MAX_JUMP, EMA_ALPHA), counter: new AdaptiveRepCounter(def.adaptive) }));
  const pairer = new AlternatingPairer();
  let count = 0;
  let armRepCount = 0;
  let lastRep: RepEvent | null = null;
  let lastArmPair: RepTrackerState['lastArmPair'] = null;
  let seen: 'visible' | 'notVisible' | 'notReady' = 'visible';

  const phase = (): RepTrackerState['phase'] => {
    const ps = arms.map((a) => a.counter.phase);
    if (ps.includes('calibrating')) return 'calibrating';
    if (ps.includes('turned')) return 'turned';
    if (ps.includes('out')) return 'out';
    return ps.every((p) => p === 'paused') ? 'paused' : 'rest';
  };
  const diagnose = (): Diagnosis => {
    if (seen !== 'visible') return seen;
    return arms.some((a) => a.counter.calibrationSource === 'default')
      ? 'calibratedByDefault'
      : 'ok';
  };
  const baseline = (): number | null => {
    const bs = arms.map((a) => a.counter.baseline);
    return bs.every((b) => b !== null) ? Math.min(...(bs as number[])) : null;
  };
  const state = (): RepTrackerState => ({
    kind: 'reps', count, lastRep, lastArmPair, armRepCount, phase: phase(), baseline: baseline(), diagnosis: diagnose(),
  });
  return {
    push(f) {
      const needReady = arms.some((a) => !a.counter.calibrated);
      const ready = needReady ? def.ready(f) : true;
      let anyNull = false;
      for (const a of arms) {
        const raw = armImageAngleOf(f, a.side);
        const safe = raw !== null && Number.isFinite(raw) ? raw : null;
        if (safe === null) anyNull = true;
        const ev = a.counter.update(f.t, a.ema.next(safe), a.counter.calibrated ? true : ready);
        if (!ev) continue;
        armRepCount += 1;
        const r = pairer.push(a.side, ev);
        if (r) {
          count += 1;
          lastRep = r.pair;
          lastArmPair = { first: { side: r.first.side, rep: r.first.ev }, second: { side: r.second.side, rep: r.second.ev } };
        }
      }
      seen = anyNull ? 'notVisible' : needReady && ready === false ? 'notReady' : 'visible';
      return state();
    },
    state,
    discardPending: () => pairer.discardWaiting(),
  };
}

export type ReplayResult<S extends TrackerState = TrackerState> = S & { reps: RepEvent[] };

/** 녹화된 프레임을 createTracker와 같은 경로로 흘려보낸다(테스트용). 버티기 운동의 reps는 빈 배열. */
export function replay<I extends ExerciseId>(id: I, frames: PoseFrame[], variant?: Variant): ReplayResult<StateFor<I>>;
export function replay(id: ExerciseId, frames: PoseFrame[], variant?: Variant): ReplayResult {
  const tracker = createTracker(id, variant);
  const reps: RepEvent[] = [];
  let prev: RepEvent | null = null;
  for (const f of frames) {
    const s = tracker.push(f);
    if (s.kind === 'reps' && s.lastRep && s.lastRep !== prev) {
      reps.push(s.lastRep);
      prev = s.lastRep;
    }
  }
  return { ...tracker.state(), reps };
}
