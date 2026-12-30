import type { PoseFrame } from '../types';
import { ApproachGuard } from './approachGuard';
import type { RepEvent } from '../counter/repCounter';
import { restSign } from '../counter/repEngine';
import {
  createTracker,
  exerciseDefFor,
  type Diagnosis,
  type ExerciseDef,
  type ExerciseId,
  type Tracker,
  type TrackerState,
} from '../exercises/runner';
import { cloneSetResult, type ArmRepTiming, type EndReason, type RepTiming, type SetResult, type Target } from './model';
import { isAlternatingTracker, type Variant } from '../exercises/variant';
import { BreakGate } from './breakGate';
import { HintThrottle } from './hintThrottle';
import { HoldPauseCompensator } from './holdPause';

export type SetConfig = {
  exercise: ExerciseId;
  target: Target;
  /** 운동 방식. 없으면 기본 방식(반복 세기 정의는 exerciseDefFor로 고른다) */
  variant?: Variant;
  /** 보정이 끝난 뒤 start까지(ms). 시작 방식이 'calibrate'인 운동에만 쓴다 */
  countdownMs?: number;
  /** start 뒤 이 시간(ms) 동안 첫 반복이 없으면 준비 자세 대기로 돌아간다. */
  noStartMs?: number;
  /** 그만하기 직전 이 시간(ms) 안에 확정된 반복은 되돌린다. */
  undoBeforeStopMs?: number;
  /** 마지막 반복 뒤 이 시간(ms) 동안 반복이 없으면 세트를 끝낸다. 기본은 운동 정의의 idleEndMs */
  idleEndMs?: number;
  /** 같은 진단 hint를 다시 내기까지의 최소 간격(ms). calibratedByDefault는 세트당 한 번만 */
  hintRepeatMs?: number;
  /** 같은 진단이 이 시간(ms) 이어져야 hint를 낸다. */
  hintAfterMs?: number;
  /** waitingReady에 들어간 뒤 이 시간(ms) 동안은 notReady hint를 내지 않는다. */
  notReadyGraceMs?: number;
  /** 트래커에 프레임을 넣을 때마다 그 프레임을 알린다(개발용 기록: 같은 입력으로 세기를 다시 돌려 보기 위해) */
  onTrackerFrame?: (f: PoseFrame) => void;
  /** 세트 도중 트래커를 새로 만든 직후 알린다. 이전에 알린 프레임은 지금 트래커에 남아 있지 않다 */
  onTrackerReset?: () => void;
};

export type SetPhase = 'waitingReady' | 'countdown' | 'active' | 'finished';

export type SetEvent =
  | { type: 'countdown'; n: 3 | 2 | 1 }
  | { type: 'start' }
  | { type: 'backToReady' }
  | { type: 'rep'; count: number }
  | { type: 'hold'; seconds: number }
  | { type: 'goalReached' }
  | { type: 'hint'; diagnosis: Exclude<Diagnosis, 'ok'> }
  | { type: 'finished'; reason: EndReason; result: SetResult };

/** 시작 자세가 이만큼 이어지면 시작(pullup). deadHang은 HoldTimer의 시작 판정을 그대로 쓴다 */
const START_POSE_MS = 300;
/** SetConfig 시간 옵션의 기본값(ms). idleEndMs는 운동 정의의 값을 쓴다 */
const DEFAULT_SET_TIMING = {
  countdownMs: 3000,
  noStartMs: 20000,
  undoBeforeStopMs: 1500,
  hintRepeatMs: 10000,
  hintAfterMs: 1500,
  notReadyGraceMs: 3000,
} as const;

const COUNTDOWN_NS = [3, 2, 1] as const;

/**
 * 손 대지 않고 하는 세트 하나의 흐름(준비 자세 대기 → 카운트다운 → 운동 → 끝)을 다루는 상태 기계.
 * 프레임은 push(f), 프레임 없이 흐른 시간은 tick(t)로 넣는다. 시간은 f.t와 t(같은 시계)로만 본다.
 * 호출마다 그 사이에 일어난 이벤트를 일어난 순서대로 돌려준다. 음성 문구는 정하지 않는다.
 */
export class SetRunner {
  private readonly cfg: SetConfig;
  private readonly def: ExerciseDef;
  private readonly countdownMs: number;
  private readonly noStartMs: number;
  private readonly undoMs: number;
  /** 세트를 마치고 폰으로 걸어오는 동작을 반복으로 세지 않게 거른다 */
  private readonly approach = new ApproachGuard();
  private readonly idleEndMs: number;

  private tr: Tracker;
  private ph: SetPhase = 'waitingReady';
  private res: SetResult | null = null;
  /** 지금까지 본 가장 늦은 시각. 이보다 이른 tick·push는 무시한다 */
  private lastT = -Infinity;
  /** 마지막으로 push된 프레임 시각. 일시정지만큼 뒤로 민다 */
  private lastFrameT = -Infinity;
  private pausedAt: number | null = null;
  private readonly hints: HintThrottle;
  private readonly breakGate = new BreakGate();

  /** pullup 시작 자세가 처음 true였던 시각 */
  private poseSince: number | null = null;
  /** 카운트다운 기준 시각(들어간 시각). 일시정지만큼 뒤로 민다 */
  private countdownT0 = 0;
  private countdownNext = 0;

  private startT = 0;
  /** 마지막으로 본 트래커 RepEvent. start 때 그 시점 값으로 맞춰 그 전에 확정된 반복은 세지 않는다 */
  private prevRep: RepEvent | null = null;
  /** start 뒤 확정된 반복. 길이 = 트래커 count - start 시점 count(baseCount) */
  private reps: RepEvent[] = [];
  /** 번갈아 방식: reps와 같이 쌓는 팔 반복(짝마다 2개, 시각순). 길이는 항상 reps.length * 2 */
  private armReps: ArmRepTiming[] = [];
  private readonly alternating: boolean;
  /** idle·noStart 판정 기준 시각(마지막 반복 확정 또는 start). 일시정지만큼 뒤로 민다 */
  private idleFrom = 0;
  /** 번갈아: 마지막으로 본 트래커 armRepCount. 바뀌면(팔 반복이 하나 확정되면) 쉼 기준 시각을 갱신한다 */
  private prevArmRepCount = 0;
  private holdSecs = 0;
  private goalSent = false;
  /** 매달리기 heldMs에서 일시정지 시간을 빼는 보정 */
  private readonly holdPause = new HoldPauseCompensator();

  constructor(cfg: SetConfig) {
    this.def = exerciseDefFor(cfg.exercise, cfg.variant);
    this.cfg = cfg;
    this.countdownMs = Math.max(0, cfg.countdownMs ?? DEFAULT_SET_TIMING.countdownMs);
    this.noStartMs = cfg.noStartMs ?? DEFAULT_SET_TIMING.noStartMs;
    this.undoMs = cfg.undoBeforeStopMs ?? DEFAULT_SET_TIMING.undoBeforeStopMs;
    this.idleEndMs = cfg.idleEndMs ?? this.def.idleEndMs;
    this.hints = new HintThrottle(
      cfg.hintRepeatMs ?? DEFAULT_SET_TIMING.hintRepeatMs,
      cfg.hintAfterMs ?? DEFAULT_SET_TIMING.hintAfterMs,
      cfg.notReadyGraceMs ?? DEFAULT_SET_TIMING.notReadyGraceMs,
    );
    this.tr = createTracker(cfg.exercise, cfg.variant);
    this.alternating = isAlternatingTracker(cfg.exercise, cfg.variant);
  }

  get phase(): SetPhase {
    return this.ph;
  }

  get tracker(): TrackerState {
    return this.tr.state();
  }

  /** 세트 결과의 복사본(끝나기 전이나 시작 전 그만하기면 null) */
  get result(): SetResult | null {
    return this.res ? cloneSetResult(this.res) : null;
  }

  /** 마지막으로 start한 시각(f.t·tick과 같은 시계). start 전에는 0 */
  get startedT(): number {
    return this.startT;
  }

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  /** start 이후 센 반복 수(start 전이나 매달리기 운동은 0). 결과의 count와 같은 값 */
  get count(): number {
    if (this.ph === 'finished') return this.res!.count;
    return this.tr.state().kind === 'reps' ? this.reps.length : 0;
  }

  /** 카운트다운 중이면 시작까지 남은 ms(일시정지 중에는 멈춘 값), 아니면 null. t는 지금 시각(지금까지 본 시각보다 이르면 그 시각) */
  countdownRemainingMs(t: number): number | null {
    if (this.ph !== 'countdown') return null;
    const ref = this.pausedAt !== null ? this.pausedAt : Math.max(t, this.lastT);
    return Math.max(0, this.countdownT0 + this.countdownMs - ref);
  }

  /** 매달린 시간(ms, 일시정지 시간 제외). start 전이나 반복 운동은 0. 결과의 heldMs와 같은 값 */
  get heldMs(): number {
    if (this.ph === 'finished') return this.res!.heldMs;
    if (this.ph !== 'active') return 0;
    const s = this.tr.state();
    return s.kind === 'hold' ? this.holdPause.net(s.heldMs) : 0;
  }

  /** backToReady 뒤 준비 자세가 한 번 흐트러지기를 기다리는 중(앱이 "잠깐 쉬었다가 다시 자세를" 안내에 쓴다) */
  get waitingForBreak(): boolean {
    return this.ph === 'waitingReady' && this.breakGate.waiting;
  }

  push(f: PoseFrame): SetEvent[] {
    if (this.ph === 'finished' || this.pausedAt !== null || f.t < this.lastT) return [];
    this.hints.enterReadyIfUnset(f.t);
    const out: SetEvent[] = [];
    // 먼저 시간을 흘려 카운트다운·idle·noStart를 처리하고, 그다음 이 프레임을 지금 단계에 맞게 넣는다.
    this.advance(f.t, out);
    const ph = this.phase; // advance가 단계를 바꿨을 수 있다
    if (ph === 'finished') return out;
    this.lastT = f.t;
    this.lastFrameT = f.t;

    if (ph === 'waitingReady' && this.breakGate.waiting) {
      // 기다리는 동안은 트래커에 넣지 않고 시작 판정도 hint도 하지 않는다(안내는 앱이 waitingForBreak로 한다).
      this.hints.clearDiag();
      if (this.breakGate.onFrame(this.isBreak(f), f.t) === 'wait') return out;
    }
    if (ph === 'countdown') {
      // 카운트다운 중에도 트래커는 계속 돌린다(자세가 깨져도 진행, 반복은 start 기준점으로 걸러짐).
      this.feedTracker(f);
      return out;
    }
    const s = this.feedTracker(f);
    this.approach.onFrame(f);
    if (this.hints.hint(f.t, s.diagnosis, this.ph === 'waitingReady')) out.push({ type: 'hint', diagnosis: s.diagnosis as Exclude<Diagnosis, 'ok'> });
    if (ph === 'waitingReady') this.checkReady(f, s, out);
    else this.onActiveFrame(f.t, s, out);
    return out;
  }

  tick(t: number): SetEvent[] {
    if (this.ph === 'finished' || this.pausedAt !== null || t <= this.lastT) return [];
    this.hints.enterReadyIfUnset(t);
    const out: SetEvent[] = [];
    this.advance(t, out);
    this.lastT = Math.max(this.lastT, t);
    // 매달리기 중 프레임이 끊겼다: HoldTimer는 프레임이 와야 grace를 재므로 여기서 같은 규칙으로 끝낸다.
    // heldMs는 HoldTimer가 마지막 holding 프레임(또는 자세가 깨진 시각)에서 멈춰 둔 값 그대로다.
    if (this.ph === 'active' && this.def.kind === 'hold' && t - this.lastFrameT >= this.def.hold.graceMs) {
      this.finish(t, 'released', out);
    }
    return out;
  }

  pause(t: number): void {
    if (this.ph === 'finished' || this.pausedAt !== null) return;
    this.pausedAt = t;
  }

  resume(t: number): void {
    if (this.pausedAt === null) return;
    const d = Math.max(0, t - this.pausedAt);
    this.pausedAt = null;
    if (this.ph === 'finished') return;
    this.countdownT0 += d;
    // 복귀 여유: 폰까지 걸어와 일시정지했다가 돌아가는 시간을 준다. idle·noStart는 resume 시각부터 다시 잰다.
    this.idleFrom = Math.max(this.idleFrom + d, t);
    this.lastFrameT += d;
    // 일시정지 전의 진단은 이어 보지 않는다(hint 지속 시간을 처음부터 잰다).
    this.hints.clearDiag();
    if (this.ph === 'waitingReady') {
      this.hints.enterReady(t);
      // 사용자가 직접 "다시 시작"을 눌렀다: 흐트러짐을 기다리지 않고 바로 준비 자세 판정을 받는다.
      this.breakGate.release();
      // 보정·시작 자세 판정을 처음부터 다시 한다. 일시정지 시간 때문에 보정이 타임아웃되어 기본값으로
      // 잡히거나, HoldTimer가 일시정지 전 시각부터 매달린 것으로 보는 일을 막는다.
      this.resetTracker();
    } else if (this.ph === 'active') {
      // active 중에는 트래커를 그대로 둔다(세던 반복·버틴 시간을 이어 간다). 그래서 반복 도중 일시정지했다가
      // resume 뒤 이어서 움직이면 그 반복이 확정될 수 있다.
      const s = this.tr.state();
      if (s.kind === 'hold') this.holdPause.onResume(s.heldMs, d);
    }
    // 일시정지 전의 시작 자세는 이어 보지 않는다.
    this.poseSince = null;
    this.lastT = Math.max(this.lastT, t);
  }

  /** 세트를 손으로 끝낸다. reason: 'manual' 그만하기·건너뛰기(기본), 'button' 세트 끝 버튼 */
  stop(t: number, reason: 'manual' | 'button' = 'manual'): SetEvent[] {
    if (this.ph === 'finished') return [];
    // 지금까지 본 시각보다 이른 stop은 그 시각으로 본다. 일시정지 중이면 시간은 일시정지한 순간에 멈춰 있다.
    const now = Math.max(t, this.lastT);
    const ref = this.pausedAt !== null ? Math.max(Math.min(t, this.pausedAt), this.lastT) : now;
    // 밀린 시간 처리를 먼저 끝낸다: idle이 이미 지났으면 idle로 끝나고, 카운트다운이 끝났으면 start한다.
    const out: SetEvent[] = [];
    this.advance(ref, out);
    if (this.phase === 'finished') return out;
    if (this.phase !== 'active') {
      // 아직 세트가 시작되지 않았다: 기록할 결과가 없다.
      this.ph = 'finished';
      return [];
    }
    // 그만하기를 누르려고 움직이다 잘못 센 반복을 되돌린다(#1).
    this.reps = this.reps.filter((r) => !(r.endT > ref - this.undoMs));
    // 되돌린 반복은 뒤쪽이므로 reps 앞 N개에 해당하는 팔 반복만 남긴다.
    this.armReps = this.armReps.slice(0, this.reps.length * 2);
    this.finish(now, reason, out);
    return out;
  }

  // ---- 내부 ----

  private resetTracker(): void {
    this.tr = createTracker(this.cfg.exercise, this.cfg.variant);
    this.cfg.onTrackerReset?.();
  }

  private feedTracker(f: PoseFrame): TrackerState {
    this.cfg.onTrackerFrame?.(f);
    return this.tr.push(f);
  }

  /** 프레임과 상관없이 시각 t까지 시간에 따른 일을 처리한다. */
  private advance(t: number, out: SetEvent[]): void {
    if (this.ph === 'countdown') {
      while (this.countdownNext < COUNTDOWN_NS.length) {
        const n = COUNTDOWN_NS[this.countdownNext]!;
        // countdownMs 안에 들어가는 숫자만 낸다(1500이면 1만, 0이면 없음).
        if (n * 1000 <= this.countdownMs) {
          if (t < this.countdownAt(n)) break;
          out.push({ type: 'countdown', n });
        }
        this.countdownNext += 1;
      }
      if (t >= this.countdownT0 + this.countdownMs) this.begin(t, out);
      return;
    }
    if (this.ph !== 'active' || this.def.kind !== 'reps') return;
    if (this.reps.length > 0) {
      if (t - this.idleFrom >= this.idleEndMs) this.finish(t, 'idle', out);
    } else if (this.def.start !== 'visible' && t - this.idleFrom >= this.noStartMs) {
      // 'visible'(네거티브)은 보이면 바로 다시 시작하므로, 되돌리면 "다시 자세를" → "시작"이 20초마다 반복된다.
      out.push({ type: 'backToReady' });
      this.toWaitingReady(t);
    }
  }

  /** n을 낼 시각(n*1000 <= countdownMs인 n만). 3000ms면 3·2·1이 0·1000·2000ms, start는 3000ms */
  private countdownAt(n: number): number {
    return this.countdownT0 + this.countdownMs - n * 1000;
  }

  private checkReady(f: PoseFrame, s: TrackerState, out: SetEvent[]): void {
    const def = this.def;
    switch (def.start) {
      case 'calibrate':
        if (s.kind === 'reps' && s.phase !== 'calibrating') {
          this.ph = 'countdown';
          this.countdownT0 = f.t;
          this.countdownNext = 0;
          // countdownMs가 0이면 이 프레임에서 바로 start
          this.advance(f.t, out);
        }
        return;
      case 'visible':
        if (def.kind === 'reps') {
          const v = def.signal(f);
          if (v !== null && Number.isFinite(v)) this.begin(f.t, out);
        }
        return;
      case 'pose': {
        if (s.kind === 'hold') {
          // HoldTimer가 이미 300ms 시작 판정을 한다.
          if (s.state === 'holding') {
            this.begin(f.t, out);
            this.onActiveFrame(f.t, s, out);
          }
          return;
        }
        const p = def.startPose ? def.startPose(f) : null;
        if (p !== true) {
          this.poseSince = null;
          return;
        }
        this.poseSince ??= f.t;
        if (f.t - this.poseSince >= START_POSE_MS) this.begin(f.t, out);
        return;
      }
    }
  }

  private begin(t: number, out: SetEvent[]): void {
    const s = this.tr.state();
    this.ph = 'active';
    this.startT = t;
    this.idleFrom = t;
    this.tr.discardPending?.();
    this.prevArmRepCount = s.kind === 'reps' ? s.armRepCount ?? 0 : 0;
    this.prevRep = s.kind === 'reps' ? s.lastRep : null;
    this.approach.reset();
    this.reps = [];
    this.armReps = [];
    this.holdSecs = 0;
    this.goalSent = false;
    this.holdPause.reset();
    this.hints.clearDiag();
    out.push({ type: 'start' });
  }

  private onActiveFrame(t: number, s: TrackerState, out: SetEvent[]): void {
    const target = this.cfg.target;
    if (s.kind === 'reps') {
      // 번갈아는 짝이 팔 반복 둘이라 짝 간격이 길다: 팔 반복이 하나 확정될 때도 움직이는 중으로 본다.
      if (s.armRepCount !== undefined && s.armRepCount !== this.prevArmRepCount) {
        this.prevArmRepCount = s.armRepCount;
        this.idleFrom = t;
      }
      if (!s.lastRep || s.lastRep === this.prevRep) return;
      this.prevRep = s.lastRep;
      // 카메라로 다가오며 센 반복(세트 끝에 폰으로 걸어옴)은 버린다
      if (!this.approach.acceptRep()) return;
      this.reps.push(s.lastRep);
      if (s.lastArmPair) {
        const idx = this.reps.length;
        for (const a of [s.lastArmPair.first, s.lastArmPair.second]) this.armReps.push(armTiming(a.rep, a.side, idx));
      }
      this.idleFrom = t;
      const count = this.reps.length;
      out.push({ type: 'rep', count });
      if (target.kind === 'reps' && count >= target.reps) {
        out.push({ type: 'goalReached' });
        this.finish(t, 'target', out);
      }
      return;
    }
    this.holdPause.onFrame(s.heldMs);
    const held = this.holdPause.net(s.heldMs);
    const secs = Math.floor(held / 1000);
    while (this.holdSecs < secs) {
      this.holdSecs += 1;
      out.push({ type: 'hold', seconds: this.holdSecs });
      if (!this.goalSent && target.kind === 'seconds' && this.holdSecs >= target.seconds) {
        this.goalSent = true;
        out.push({ type: 'goalReached' });
      }
    }
    if (s.state === 'ended') this.finish(t, 'released', out);
  }

  private finish(t: number, reason: EndReason, out: SetEvent[]): void {
    this.res = {
      exercise: this.cfg.exercise,
      target: this.cfg.target,
      count: this.count,
      heldMs: this.heldMs,
      negativeDescentMs: this.def.id === 'negative' ? this.reps.map((r) => r.outMs) : [],
      startT: this.startT,
      endT: t,
      endReason: reason,
      reps: this.reps.map((r, i) => repTiming(r, i + 1)),
      ...(this.alternating ? { armReps: this.armReps.map((x) => ({ ...x })) } : {}),
    };
    this.ph = 'finished';
    out.push({ type: 'finished', reason, result: cloneSetResult(this.res) });
  }

  /**
   * 첫 반복 없이 시간이 지났다: 트래커를 새로 만들고 준비 자세부터 다시. 서 있기(매달려 있기)만 해서는
   * 다시 시작하지 않도록, 준비 자세가 한 번 흐트러질 때까지 시작 판정을 막는다(10.1(c)).
   */
  private toWaitingReady(t: number): void {
    this.resetTracker();
    this.ph = 'waitingReady';
    this.poseSince = null;
    this.reps = [];
    this.armReps = [];
    this.prevRep = null;
    this.hints.enterReady(t);
    this.hints.clearDiag();
    this.breakGate.arm();
  }

  /**
   * 준비 자세가 흐트러진 프레임인가(BREAK_MS 연속이어야 인정).
   * calibrate: 신호가 안 보임(null·NaN), ready가 true가 아님(false 또는 null: 몸통이 안 보임),
   *   또는 신호가 rest 쪽 minBaseline보다 안쪽(스쿼트면 무릎 150° 미만: 앉거나 스쿼트를 시작함).
   * pose: 시작 자세(pullup startPose, deadHang holding)가 true가 아님.
   */
  private isBreak(f: PoseFrame): boolean {
    const def = this.def;
    if (def.kind === 'hold') return def.holding(f) !== true;
    if (def.start === 'pose') return (def.startPose ? def.startPose(f) : null) !== true;
    const v = def.signal(f);
    if (v === null || !Number.isFinite(v)) return true;
    if (def.mode !== 'adaptive') return false;
    if (def.ready(f) !== true) return true;
    const k = restSign(def.adaptive.restSide);
    return k * v < k * def.adaptive.minBaseline;
  }
}

function repTiming(r: RepEvent, index: number): RepTiming {
  return { index, startT: r.startT, bottomT: r.valleyT, endT: r.endT, bottomSignal: r.valley };
}

function armTiming(r: RepEvent, side: ArmRepTiming['side'], index: number): ArmRepTiming {
  return { ...repTiming(r, index), side };
}
