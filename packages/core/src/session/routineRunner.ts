import type { PoseFrame } from '../types';
import type { ExerciseId, TrackerState } from '../exercises/runner';
import { resolveItem } from '../exercises/resolveItem';
import { SetRunner, type SetConfig, type SetEvent, type SetPhase } from './setRunner';
import { asksShortEnd, cloneSetResult, metRepsTarget, type Routine, type SetLog, type SetResult, type SetSide, type ShortEnd, type Target, type WorkoutSession } from './model';

/** 쉬는 시간 알림 규칙: 정수 초(올림) 중 10의 배수와 5·4·3·2·1만 restTick으로 낸다 */
export function shouldTickRest(sec: number): boolean {
  return sec % 10 === 0 || sec <= 5;
}

/** 쉬는 시간(또는 쪽 전환) 뒤에 할 세트. side는 한쪽 운동일 때만 있다 */
export type NextSet = { exerciseIndex: number; setIndex: number; side?: SetSide; exercise: ExerciseId; target: Target };

/**
 * 루틴 진행 이벤트.
 * - set: SetRunner 이벤트를 운동·세트 번호와 함께 감싼 것. 건너뛰기·그만하기로 반복이 0인 세트(count 0, heldMs 0)를
 *   끝내면 set(finished)는 나오지만 세션에 기록되지 않는다. 그래서 앱은 finished의 result.count·heldMs를 보고
 *   "세트 완료" 안내를 할지 정해야 한다.
 * - restStart.next: 쉬는 시간 뒤 세트(다음이 없으면 restStart 자체가 없으므로 항상 있다).
 * - switchSide: 한쪽 운동의 왼쪽 하위 세트가 끝나 오른쪽으로 바꿀 때(쉬는 시간 대신). setIndex는 곧 할
 *   오른쪽 하위 세트 번호, seconds는 전환 안내 시간. 전환 대기는 phase 'rest'로 보이고, 끝나거나 skipRest로
 *   건너뛰면 restEnd를 낸다. 전환 중에는 restTick·nextUp을 내지 않는다. seconds가 0이면 같은 호출에서 바로
 *   오른쪽 하위 세트로 간다(restEnd 없음).
 */
export type RoutineEvent =
  | { type: 'exerciseStart'; exerciseIndex: number; exercise: ExerciseId }
  | { type: 'set'; exerciseIndex: number; setIndex: number; event: SetEvent }
  | { type: 'restStart'; seconds: number; next: NextSet }
  | { type: 'switchSide'; exerciseIndex: number; setIndex: number; side: 'right'; seconds: number }
  | { type: 'restTick'; remaining: number }
  | { type: 'nextUp'; exerciseIndex: number; exercise: ExerciseId; setIndex: number; target: Target }
  | { type: 'restEnd' }
  | { type: 'routineEnd'; session: WorkoutSession };

export type RoutineRunnerOptions = {
  /** 루틴을 시작한 시각(입력 t와 같은 시계). startedAt = toEpoch(startT) */
  startT: number;
  sessionId: string;
  /** 입력 시계 t를 세션에 저장할 시각으로 바꾼다. 기본은 항등 함수 */
  toEpoch?: (t: number) => number;
  /** 모든 세트에 쓸 SetRunner 설정(운동·목표는 루틴에서) */
  set?: Partial<Omit<SetConfig, 'exercise' | 'target'>>;
  /** 한쪽 운동에서 왼쪽 → 오른쪽 하위 세트 사이 쪽 전환 안내 시간(초). 기본 5 */
  switchSideSec?: number;
};

export type RoutinePhase = 'set' | 'rest' | 'done';

/** 화면용 현재 상태 조회 결과 */
export type RoutineSnapshot = {
  phase: RoutinePhase;
  paused: boolean;
  exerciseIndex: number;
  setIndex: number;
  /** 한쪽 운동일 때만: 지금(쉬는 시간·쪽 전환 중에는 방금 끝난) 하위 세트의 쪽 */
  side?: SetSide;
  /** 세트 중일 때만. count는 start 이후 센 반복 수(waitingReady·countdown에서는 0) */
  set: {
    setPhase: SetPhase;
    tracker: TrackerState;
    count: number;
    heldMs: number;
    waitingForBreak: boolean;
    /** countdown일 때 시작까지 남은 ms, 아니면 null */
    countdownRemainingMs: number | null;
  } | null;
  /**
   * 쉬는 시간(쪽 전환 포함)일 때만. remainingMs는 화면에서 올림 정수 초로 보여야 restTick과 맞는다.
   * switchSide는 쪽 전환 대기일 때만 true로 있다(보통 쉬는 시간에는 키가 없다).
   */
  rest: { remainingMs: number; totalMs: number; next: NextSet; switchSide?: true } | null;
};

type Pos = { exerciseIndex: number; setIndex: number };

type Rest = {
  /** 쉬는 시간이 시작된 시각(끝난 세트의 endT) */
  t0: number;
  ms: number;
  /** 시작 값(올림 정수 초). 이 값은 restTick으로 내지 않는다 */
  startSec: number;
  /** 일시정지로 멈춰 있던 시간 합 */
  pausedMs: number;
  lastTick: number | null;
  nextUpSent: boolean;
  next: Pos;
  /** 한쪽 운동의 쪽 전환 대기(restTick·nextUp을 내지 않는다) */
  switchSide: boolean;
};

/** 쪽 전환 안내 기본 시간(초) */
const SWITCH_SIDE_SEC = 5;

/** 쉬는 시간을 0초(이하)로 둔 운동은 이만큼 쉰다. 세트가 실패 지점에서 끝났는지 물을 자리를 남긴다(2026-12-30) */
export const ZERO_REST_SEC = 5;

/** 남은 시간이 이 값 이하가 되면 nextUp을 낸다 */
const NEXT_UP_MS = 20000;

/**
 * 루틴 하나를 `운동 → 세트(SetRunner) → 쉬는 시간 → …` 순서로 진행하는 상태 기계.
 * 시간은 입력 t(PoseFrame.t와 같은 시계)로만 본다. 지금까지 본 시각보다 이르거나 같은 push·tick은 무시한다.
 * 호출마다 그 사이에 일어난 이벤트를 일어난 순서대로 돌려준다.
 *
 * - 첫 exerciseStart는 생성자에서 낼 수 없으므로 첫 호출(push·tick·skipExercise·stop)의 배열 맨 앞에 담는다.
 * - 세트가 끝난 호출 안에서 쉬는 시간을 시작한다: set(finished) → restStart → (20초 이하면) nextUp.
 *   마지막 세트면 set(finished) → routineEnd.
 * - restEnd가 나온 호출 안에서 다음 SetRunner를 만들고, 운동이 바뀌면 exerciseStart를 낸다.
 *   그 호출의 프레임은 새 세트에 넣지 않는다(새 세트의 준비 자세 판정은 다음 push부터).
 * - 한쪽 운동(isUnilateral이 참인 운동·도구·방식)은 루틴 세트 n(1부터)을 하위 세트 2개로 펼친다: setIndex 2n−2(left) →
 *   switchSide 대기 → 2n−1(right) → (restSec) 쉬는 시간. 쉬는 시간은 오른쪽 뒤에만 있다. 왼쪽이 반복 0으로
 *   끝나도(기록 없음) 오른쪽으로 넘어간다. 다른 운동은 전과 같다.
 * - 쉬는 시간 중 current는 방금 끝난 세트를 가리킨다. 그래서 쉬는 시간 중 skipExercise는
 *   "방금 끝난 운동의 남은 세트"를 건너뛰고 그다음 운동으로 간다(다음 운동을 건너뛰지 않는다).
 */
export class RoutineRunner {
  private readonly routine: Routine;
  private readonly opts: RoutineRunnerOptions;
  private readonly toEpoch: (t: number) => number;

  private ph: RoutinePhase = 'set';
  private pos: Pos;
  private runner: SetRunner;
  private rest: Rest | null = null;
  /** 첫 호출에 담아 낼 이벤트(첫 exerciseStart) */
  private pending: RoutineEvent[] = [];
  private lastT = -Infinity;
  private pausedAt: number | null = null;
  private readonly logs: SetLog[] = [];
  /** 마지막으로 기록한 세트의 endT(restTakenMs 기준) */
  private prevEndT: number | null = null;
  /** 건너뛰기나 그만하기가 한 번이라도 있었다 */
  private interrupted = false;
  /** routineEnd에서 만든 최종 세션(sessionSoFar가 끝난 뒤 복사본을 돌려준다) */
  private final: WorkoutSession | null = null;

  constructor(routine: Routine, opts: RoutineRunnerOptions) {
    this.routine = routine;
    this.opts = opts;
    this.toEpoch = opts.toEpoch ?? ((t) => t);
    const first = this.nextExercise(-1);
    if (first === null) throw new Error('RoutineRunner: 세트가 1개 이상인 운동이 없는 루틴');
    this.pos = { exerciseIndex: first, setIndex: 0 };
    this.runner = this.makeRunner(this.pos);
    this.pending.push(this.exerciseStart(first));
  }

  get phase(): RoutinePhase {
    return this.ph;
  }

  /** 지금 세트(쉬는 시간 중에는 방금 끝난 세트) */
  get current(): { exerciseIndex: number; setIndex: number } {
    return { ...this.pos };
  }

  /** 일시정지 중인지. 세트 중이면 SetRunner.paused, 쉬는 시간이면 쉬는 시간 일시정지 여부, 끝난 뒤에는 false */
  get paused(): boolean {
    if (this.ph === 'done') return false;
    if (this.ph === 'set') return this.runner.paused;
    return this.pausedAt !== null;
  }

  /** 지금 세트가 start한 시각(f.t·tick과 같은 시계). start 전에는 0 */
  get setStartT(): number {
    return this.runner.startedT;
  }

  push(f: PoseFrame): RoutineEvent[] {
    if (this.ph === 'done') return [];
    const out = this.takePending();
    if (this.pausedAt !== null || f.t <= this.lastT) return out;
    this.lastT = f.t;
    if (this.ph === 'rest') this.advanceRest(f.t, out);
    else this.onSetEvents(this.runner.push(f), out);
    return out;
  }

  tick(t: number): RoutineEvent[] {
    if (this.ph === 'done') return [];
    const out = this.takePending();
    if (this.pausedAt !== null || t <= this.lastT) return out;
    this.lastT = t;
    if (this.ph === 'rest') this.advanceRest(t, out);
    else this.onSetEvents(this.runner.tick(t), out);
    return out;
  }

  /** 세트 중이면 SetRunner에 전달하고, 쉬는 시간이면 남은 시간을 멈춘다 */
  pause(t: number): void {
    if (this.ph === 'done' || this.pausedAt !== null) return;
    this.pausedAt = Math.max(t, this.lastT);
    if (this.ph === 'set') this.runner.pause(this.pausedAt);
  }

  resume(t: number): void {
    if (this.pausedAt === null) return;
    const at = Math.max(t, this.pausedAt);
    if (this.ph === 'rest' && this.rest) this.rest.pausedMs += at - this.pausedAt;
    if (this.ph === 'set') this.runner.resume(at);
    this.pausedAt = null;
    this.lastT = Math.max(this.lastT, at);
  }

  /**
   * 지금 운동의 남은 세트를 건너뛰고 그다음 운동의 첫 세트(waitingReady)로 간다. 쉬는 시간은 두지 않는다.
   * 세트 중이면 반복이 있을 때만(count>0 또는 heldMs>0) 그만하기로 끝내 기록한다.
   * 쉬는 시간 중이면 restEnd를 내고 넘어간다. 같은 운동의 남은 세트를 버릴 때만 completed가 false가 되고,
   * 운동 사이 쉬는 시간이면 건너뛴 세트가 없어 skipRest와 같다. 다음 운동이 없으면 routineEnd.
   * 일시정지 중이면 일시정지를 풀고 진행한다.
   */
  skipExercise(t: number): RoutineEvent[] {
    if (this.ph === 'done') return [];
    const out = this.takePending();
    const now = Math.max(t, this.lastT);
    if (this.ph === 'set') {
      this.interrupted = true;
      this.stopSet(t, out);
    } else {
      // 쉬는 시간: 같은 운동의 남은 세트를 버릴 때만 건너뛴 것이다. 운동 사이 쉬는 시간이면 skipRest와 같다.
      if (this.rest && this.rest.next.exerciseIndex === this.pos.exerciseIndex) this.interrupted = true;
      this.rest = null;
      out.push({ type: 'restEnd' });
    }
    // 일시정지 중이면 풀고 진행한다(새 세트는 멈추지 않은 상태로 시작).
    this.pausedAt = null;
    this.lastT = now;
    const j = this.nextExercise(this.pos.exerciseIndex);
    if (j === null) this.end(now, out);
    else this.startSet({ exerciseIndex: j, setIndex: 0 }, out);
    return out;
  }

  /**
   * 지금 세트 하나만 건너뛴다. 세트를 끝낸 것처럼 쉬는 시간(한쪽 운동의 왼쪽이면 쪽 전환 대기, 마지막 세트면 routineEnd)으로 간다.
   * 반복이 있을 때만(count>0 또는 heldMs>0) 그만하기로 끝내 기록한다. 건너뛴 세트가 있으니 completed는 false.
   * 세트 중이 아니면(쉬는 시간·끝) []. 일시정지 중이면 일시정지를 풀고 진행한다.
   */
  skipSet(t: number): RoutineEvent[] {
    if (this.ph !== 'set') return [];
    const out = this.takePending();
    const now = Math.max(t, this.lastT);
    this.interrupted = true;
    this.stopSet(t, out);
    this.pausedAt = null;
    this.lastT = now;
    this.afterSet(now, out);
    return out;
  }

  /**
   * 쉬는 시간(쪽 전환 대기 포함)을 바로 끝내고 다음 세트(waitingReady)로 간다. 쉬는 시간이 끝났을 때와 같은 경로라
   * restEnd 뒤 운동이 바뀌면 exerciseStart를 낸다. completed에는 영향이 없다. 쉬는 시간이 아니면 [].
   * 일시정지 중이면 일시정지를 풀고 진행한다.
   */
  skipRest(t: number): RoutineEvent[] {
    if (this.ph !== 'rest' || !this.rest) return [];
    const out = this.takePending();
    const now = Math.max(t, this.lastT);
    this.pausedAt = null;
    this.lastT = now;
    const next = this.rest.next;
    this.rest = null;
    out.push({ type: 'restEnd' });
    this.startSet(next, out);
    return out;
  }

  /**
   * 쉬는 시간을 ms만큼 늘린다(남은 시간과 전체 시간이 같이 늘어난다). 쉬는 시간이 아니거나 ms <= 0이면 [].
   * 늘린 직후의 남은 초는 restTick으로 말하지 않고, 남은 시간이 20초를 넘으면 nextUp을 다시 낼 수 있게 한다.
   * 일시정지는 건드리지 않는다(일시정지 중이면 멈춘 순간 기준으로 계산한다).
   */
  extendRest(t: number, ms: number): RoutineEvent[] {
    if (this.ph !== 'rest' || !this.rest || !(ms > 0)) return [];
    const out = this.takePending();
    const r = this.rest;
    r.ms += ms;
    const remaining = this.restRemainingMs(this.nowFor(t));
    r.startSec = Math.ceil(remaining / 1000);
    r.lastTick = null;
    if (remaining > NEXT_UP_MS && !r.switchSide) r.nextUpSent = false;
    return out;
  }

  /**
   * 세트 끝 버튼: 진행 중(active) 세트를 SetRunner.stop으로 끝내고(직전 반복 되돌리기 포함, endReason 'button')
   * 목표 도달 때와 같이 쉬는 시간(마지막 세트면 routineEnd)으로 간다. 정상 진행이라 completed에는 영향이 없다.
   * 반복이 0이면(count 0, heldMs 0) 기록하지 않는다. 세트가 시작되기 전이나 쉬는 시간이면 [].
   * 일시정지 중이면 일시정지를 풀고 진행한다.
   */
  endSet(t: number): RoutineEvent[] {
    if (this.ph !== 'set' || this.runner.phase !== 'active') return [];
    const out = this.takePending();
    const now = Math.max(t, this.lastT);
    for (const ev of this.runner.stop(t, 'button')) {
      out.push(this.wrap(ev));
      if (ev.type !== 'finished') continue;
      const r = ev.result;
      if (r.count > 0 || r.heldMs > 0) this.record(r);
      this.pausedAt = null;
      this.lastT = now;
      this.afterSet(r.endT, out);
    }
    return out;
  }

  /** 루틴 전체를 끝낸다. 진행 중 세트는 SetRunner.stop으로 끝내고 반복이 있으면 기록한다. completed false */
  stop(t: number): RoutineEvent[] {
    if (this.ph === 'done') return [];
    const out = this.takePending();
    const now = Math.max(t, this.lastT);
    this.interrupted = true;
    if (this.ph === 'set') this.stopSet(t, out);
    this.end(now, out);
    return out;
  }

  /**
   * 시각 t 기준 화면용 상태. 상태를 바꾸지 않는다(lastT도 그대로). t가 지금까지 본 시각보다 이르면 그 시각 기준,
   * 일시정지 중이면 일시정지한 순간 기준으로 남은 쉬는 시간을 계산한다.
   */
  snapshot(t: number): RoutineSnapshot {
    const side = this.sideOf(this.pos);
    const base = { phase: this.ph, paused: this.paused, ...this.current, ...(side ? { side } : {}) };
    if (this.ph === 'set') {
      const r = this.runner;
      return {
        ...base,
        set: {
          setPhase: r.phase,
          tracker: r.tracker,
          count: r.count,
          heldMs: r.heldMs,
          waitingForBreak: r.waitingForBreak,
          countdownRemainingMs: r.countdownRemainingMs(this.nowFor(t)),
        },
        rest: null,
      };
    }
    if (this.ph === 'rest' && this.rest) {
      const r = this.rest;
      const remainingMs = Math.min(r.ms, this.restRemainingMs(this.nowFor(t)));
      const rest = { remainingMs, totalMs: r.ms, next: this.nextSet(r.next), ...(r.switchSide ? { switchSide: true as const } : {}) };
      return { ...base, set: null, rest };
    }
    return { ...base, set: null, rest: null };
  }

  /**
   * 지금까지 기록된 세트로 만든 세션(중간 저장용). completed는 항상 false, endedAt은 toEpoch(t), id는 sessionId라
   * 나중 routineEnd의 세션이 같은 id로 덮어쓴다. 진행 중인 세트는 넣지 않는다. 끝난 뒤에는 최종 세션의 복사본.
   */
  sessionSoFar(t: number): WorkoutSession {
    if (this.final) return copySession(this.final);
    return this.makeSession(Math.max(t, this.lastT), false);
  }

  /**
   * 쉬는 시간(쪽 전환 대기 포함)에 방금 끝난 세트가 실패 여부를 물을 세트면 그 기록 번호(sets 안 위치)와 고른 값.
   * 그 밖(쉬는 시간이 아니거나, 방금 끝난 세트가 기록되지 않았거나, 대상이 아니면)에는 null
   */
  restShortEnd(): { logIndex: number; metTarget: boolean; shortEnd?: ShortEnd } | null {
    if (this.ph !== 'rest') return null;
    const logIndex = this.logs.length - 1;
    const log = this.logs[logIndex];
    if (!log || log.exerciseIndex !== this.pos.exerciseIndex || log.setIndex !== this.pos.setIndex || !asksShortEnd(log)) return null;
    return { logIndex, metTarget: metRepsTarget(log), ...(log.shortEnd ? { shortEnd: log.shortEnd } : {}) };
  }

  /** logIndex번째 기록 세트에 실패 여부를 남긴다. 대상(asksShortEnd)이 아니면 아무것도 하지 않고 false */
  setShortEnd(logIndex: number, shortEnd: ShortEnd): boolean {
    const log = this.logs[logIndex];
    if (!log || !asksShortEnd(log)) return false;
    log.shortEnd = shortEnd;
    return true;
  }

  // ---- 내부 ----

  /** snapshot 기준 시각: 일시정지 중이면 멈춘 순간, 아니면 max(t, 지금까지 본 시각) */
  private nowFor(t: number): number {
    return this.pausedAt !== null ? this.pausedAt : Math.max(t, this.lastT);
  }

  /** 쉬는 시간의 남은 ms(시각 now 기준, 일시정지 누적 반영). tick·restTick·restEnd·snapshot이 같이 쓴다 */
  private restRemainingMs(now: number): number {
    const r = this.rest!;
    return Math.max(0, r.ms - (now - r.t0 - r.pausedMs));
  }

  private makeSession(t: number, completed: boolean): WorkoutSession {
    return {
      id: this.opts.sessionId,
      routineId: this.routine.id,
      routineName: this.routine.name,
      startedAt: this.toEpoch(this.opts.startT),
      endedAt: this.toEpoch(t),
      completed,
      sets: this.logs.map(cloneSetResult),
    };
  }

  private takePending(): RoutineEvent[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  private makeRunner(p: Pos): SetRunner {
    const ex = this.routine.exercises[p.exerciseIndex]!;
    return new SetRunner({ ...this.opts.set, exercise: ex.exercise, target: ex.target, variant: resolveItem(ex).variant });
  }

  private exerciseStart(i: number): RoutineEvent {
    return { type: 'exerciseStart', exerciseIndex: i, exercise: this.routine.exercises[i]!.exercise };
  }

  /** i번 운동의 세트 수(정수가 아니면 내림, 음수는 0) */
  private setsOf(i: number): number {
    const n = Math.floor(this.routine.exercises[i]!.sets);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  /** i번 운동이 한쪽 운동인지(하위 세트로 펼친다) */
  private unilateral(i: number): boolean {
    return resolveItem(this.routine.exercises[i]!).unilateral;
  }

  /** i번 운동의 실제 진행 세트 수(한쪽 운동은 루틴 세트 × 2개의 하위 세트) */
  private unitsOf(i: number): number {
    return this.setsOf(i) * (this.unilateral(i) ? 2 : 1);
  }

  /** p 세트의 쪽(한쪽 운동만: 짝수 번호 left, 홀수 번호 right) */
  private sideOf(p: Pos): SetSide | undefined {
    if (!this.unilateral(p.exerciseIndex)) return undefined;
    return p.setIndex % 2 === 0 ? 'left' : 'right';
  }

  /** i 뒤로 세트가 1개 이상인 첫 운동 번호 */
  private nextExercise(i: number): number | null {
    const xs = this.routine.exercises;
    for (let j = i + 1; j < xs.length; j++) if (this.setsOf(j) >= 1) return j;
    return null;
  }

  /** p 다음 세트(같은 운동의 다음 세트, 없으면 다음 운동의 첫 세트) */
  private nextPos(p: Pos): Pos | null {
    if (p.setIndex + 1 < this.unitsOf(p.exerciseIndex)) {
      return { exerciseIndex: p.exerciseIndex, setIndex: p.setIndex + 1 };
    }
    const j = this.nextExercise(p.exerciseIndex);
    return j === null ? null : { exerciseIndex: j, setIndex: 0 };
  }

  private wrap(ev: SetEvent): RoutineEvent {
    return { type: 'set', exerciseIndex: this.pos.exerciseIndex, setIndex: this.pos.setIndex, event: ev };
  }

  /** 세트 중 SetRunner 이벤트를 감싸 내고, finished면 기록한 뒤 쉬는 시간(또는 다음 세트·끝)으로 */
  private onSetEvents(evs: SetEvent[], out: RoutineEvent[]): void {
    for (const ev of evs) {
      out.push(this.wrap(ev));
      if (ev.type === 'finished') {
        this.record(ev.result);
        this.afterSet(ev.result.endT, out);
        return;
      }
    }
  }

  /** 건너뛰기·그만하기: 진행 중 세트를 끝내고 반복이 있으면 기록한다 */
  private stopSet(t: number, out: RoutineEvent[]): void {
    for (const ev of this.runner.stop(t)) {
      out.push(this.wrap(ev));
      if (ev.type === 'finished' && (ev.result.count > 0 || ev.result.heldMs > 0)) this.record(ev.result);
    }
  }

  private record(r: SetResult): void {
    const side = this.sideOf(this.pos);
    this.logs.push({
      ...r,
      target: { ...r.target },
      negativeDescentMs: [...r.negativeDescentMs],
      // 저장 레코드는 toEpoch 시계 하나로 맞춘다. restTakenMs는 입력 시계 차이값(시계와 상관없음).
      startT: this.toEpoch(r.startT),
      endT: this.toEpoch(r.endT),
      ...(r.reps ? { reps: this.mapTimings(r.reps) } : {}),
      ...(r.armReps ? { armReps: this.mapTimings(r.armReps) } : {}),
      ...(side ? { side } : {}),
      exerciseIndex: this.pos.exerciseIndex,
      setIndex: this.pos.setIndex,
      restTakenMs: this.prevEndT === null ? null : r.startT - this.prevEndT,
    });
    this.prevEndT = r.endT;
  }

  /** 반복 시각(startT·bottomT·endT)을 toEpoch 시계로 바꾼 복사본 */
  private mapTimings<T extends { startT: number; bottomT: number; endT: number }>(list: readonly T[]): T[] {
    return list.map((x) => ({ ...x, startT: this.toEpoch(x.startT), bottomT: this.toEpoch(x.bottomT), endT: this.toEpoch(x.endT) }));
  }

  /** 쉬는 시간 상태를 만든다. 쪽 전환 대기는 nextUp을 이미 보낸 것으로 둔다(restTick·nextUp을 내지 않는다) */
  private makeRest(t: number, ms: number, next: Pos, switchSide: boolean): Rest {
    return { t0: t, ms, startSec: Math.ceil(ms / 1000), pausedMs: 0, lastTick: null, nextUpSent: switchSide, next, switchSide };
  }

  /**
   * 세트가 시각 t에 끝났다. 다음 세트가 있으면 그 세트 운동의 restSec만큼 쉰다(0초 이하면 ZERO_REST_SEC).
   * 한쪽 운동의 왼쪽 하위 세트 뒤에는 쉬는 시간 대신 쪽 전환 대기(switchSide)를 둔다.
   */
  private afterSet(t: number, out: RoutineEvent[]): void {
    const next = this.nextPos(this.pos);
    if (next === null) {
      this.end(t, out);
      return;
    }
    if (this.sideOf(this.pos) === 'left') {
      this.switchSide(t, next, out);
      return;
    }
    // 같은 운동이면 그 운동의, 다음 운동이면 다음 운동의 restSec(둘 다 next 운동의 restSec)
    const raw = this.routine.exercises[next.exerciseIndex]!.restSec;
    const restSec = raw > 0 ? raw : ZERO_REST_SEC;
    const ms = restSec * 1000;
    this.ph = 'rest';
    this.rest = this.makeRest(t, ms, next, false);
    out.push({ type: 'restStart', seconds: restSec, next: this.nextSet(next) });
    if (ms <= NEXT_UP_MS) this.nextUp(out);
  }

  /** 왼쪽 하위 세트 뒤 쪽 전환 대기. 시간이 0 이하이면 switchSide만 내고 바로 오른쪽 하위 세트 */
  private switchSide(t: number, next: Pos, out: RoutineEvent[]): void {
    const raw = this.opts.switchSideSec ?? SWITCH_SIDE_SEC;
    const sec = Number.isFinite(raw) && raw > 0 ? raw : 0;
    out.push({ type: 'switchSide', exerciseIndex: next.exerciseIndex, setIndex: next.setIndex, side: 'right', seconds: sec });
    if (sec === 0) {
      this.startSet(next, out);
      return;
    }
    const ms = sec * 1000;
    this.ph = 'rest';
    this.rest = this.makeRest(t, ms, next, true);
  }

  private advanceRest(t: number, out: RoutineEvent[]): void {
    const r = this.rest!;
    const remaining = this.restRemainingMs(t);
    if (remaining <= 0) {
      // 큰 tick 점프로 남은 20초를 건너뛰었어도 "다음은…" 안내를 놓치지 않게 restEnd 바로 앞에서 낸다.
      this.nextUp(out);
      this.rest = null;
      out.push({ type: 'restEnd' });
      this.startSet(r.next, out);
      return;
    }
    // 쪽 전환 대기는 restTick·nextUp을 내지 않는다(전환 안내는 switchSide 하나).
    if (r.switchSide) return;
    // 정수 초(올림)마다 최대 한 번, 10의 배수와 5·4·3·2·1만. 건너뛴 값은 몰아서 내지 않는다.
    const sec = Math.ceil(remaining / 1000);
    if (sec < r.startSec && sec !== r.lastTick && shouldTickRest(sec)) {
      r.lastTick = sec;
      out.push({ type: 'restTick', remaining: sec });
    }
    if (remaining <= NEXT_UP_MS) this.nextUp(out);
  }

  private nextUp(out: RoutineEvent[]): void {
    const r = this.rest!;
    if (r.nextUpSent) return;
    r.nextUpSent = true;
    out.push({ type: 'nextUp', ...this.nextSet(r.next) });
  }

  private nextSet(p: Pos): NextSet {
    const ex = this.routine.exercises[p.exerciseIndex]!;
    const side = this.sideOf(p);
    return { exerciseIndex: p.exerciseIndex, setIndex: p.setIndex, ...(side ? { side } : {}), exercise: ex.exercise, target: { ...ex.target } };
  }

  /** 다음 세트를 waitingReady로 시작한다. 운동이 바뀌면 exerciseStart */
  private startSet(p: Pos, out: RoutineEvent[]): void {
    const changed = p.exerciseIndex !== this.pos.exerciseIndex;
    this.pos = { ...p };
    this.runner = this.makeRunner(p);
    this.ph = 'set';
    if (changed) out.push(this.exerciseStart(p.exerciseIndex));
  }

  private end(t: number, out: RoutineEvent[]): void {
    this.ph = 'done';
    this.rest = null;
    let total = 0;
    for (let i = 0; i < this.routine.exercises.length; i++) total += this.unitsOf(i);
    const completed =
      !this.interrupted && this.logs.length === total && this.logs.every((s) => s.endReason !== 'manual');
    const session = this.makeSession(t, completed);
    this.final = copySession(session);
    out.push({ type: 'routineEnd', session });
  }
}

function copySession(s: WorkoutSession): WorkoutSession {
  return { ...s, sets: s.sets.map(cloneSetResult) };
}
