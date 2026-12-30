import { EXERCISES, isExerciseId, normalizeWeightKg, resolveItem, RoutineRunner, registerBuiltinSpecs, routineSetWeightKg, specFor, stepWeightKg, type PoseFrame, type Routine, type RoutineEvent, type RoutineSnapshot, type ShortEnd, type WorkoutSession } from '@wom/core';
import { CameraError, type PoseSource } from '../ports/pose';
import type { Speech } from '../ports/speech';
import type { KeepAwake } from '../ports/keepAwake';
import type { Storage } from '../ports/storage';
import { phraseFor } from '../domain/phrases';
import type { SetCapture } from '../form/setCapture';
import { setEquipment, setVariant } from '../form/setEquipment';
import { showsWeightField } from '../domain/weightField';

export type EngineDeps = {
  routine: Routine;
  pose: PoseSource;
  speech: Speech;
  keepAwake: KeepAwake;
  storage: Storage;
  /** PoseFrame.t와 같은 시계(브라우저에서는 performance.now) */
  now: () => number;
  /** now 시계를 epoch ms로 바꾸는 차이값(Date.now() - performance.now()) */
  epochOffset: number;
  newId: () => string;
  setInterval: (cb: () => void, ms: number) => unknown;
  clearInterval: (h: unknown) => void;
  /** 운동 설정이 있는 운동의 세트 영상 녹화·사람 상자 수집(없으면 아무것도 하지 않는다) */
  capture?: SetCapture;
};

export type EngineView = RoutineSnapshot & {
  /** 이 알림을 만든 호출에서 나온 이벤트(없으면 []) */
  lastEvents: RoutineEvent[];
  cameraError: CameraError['kind'] | null;
  ended: WorkoutSession | null;
  /** 쉬는 시간(쪽 바꾸기 대기는 아님)이고 다음 세트 운동에 무게 칸이 있을 때 그 세트의 무게(kg). 그 밖에는 null */
  nextWeightKg: number | null;
  /** 쉬는 시간(쪽 바꾸기 대기 포함)에 방금 끝난 세트가 목표 전에 끝났으면 그 기록 번호와 고른 값. 그 밖에는 null */
  shortEndAsk: ReturnType<RoutineRunner['restShortEnd']>;
};

const captureWarn = (e: unknown): void => {
  console.warn('세트 녹화 실패', e);
};

/** 쉬는 시간 화면의 "+30초" 버튼이 늘리는 시간 */
export const REST_EXTEND_MS = 30_000;
/** +30초로 늘릴 수 있는 남은 쉬는 시간 상한(ms). 루틴 편집의 쉬는 시간 최대(600초)와 같다 */
export const REST_MAX_MS = 600_000;

/** 프레임이 없을 때도 시간을 흘리는 tick 간격 */
const TICK_MS = 200;

/**
 * 카메라 자세 프레임을 RoutineRunner에 흘려 넣고, 음성·저장·화면 켜짐·일시정지를 묶는다.
 * - start: keepAwake.on → pose.start. 성공하면 프레임 구독과 TICK_MS interval을 시작한다.
 *   실패하면 cameraError에 담고 keepAwake.off. 예외는 밖으로 내보내지 않고, 다시 start할 수 있다.
 * - 한 호출(push·tick·버튼)에서 나온 문구를 ", "로 이어 speak 한 번으로 말한다(기다리지 않고 실패는 무시).
 *   음성 구현은 새 문구가 이전 문구를 끊으므로, 묶음 안의 문구가 서로 끊기지 않게 한다. 문구가 없으면 말하지 않는다.
 * - 반복이 있는 세트가 끝나면 sessionSoFar를 중간 저장하고, routineEnd면 정리한다.
 *   최종 세션은 기록된 세트가 있을 때만 저장한다(0세트로 그만하면 빈 미완료 세션을 남기지 않는다).
 *   저장은 순서대로 이어서 하고, 실패는 console.warn만 남긴다.
 * - dispose: 저장 없이 정리만 한다(앱 꺼짐 흉내. 중간 저장은 세트마다 이미 했다).
 */
export class WorkoutEngine {
  private readonly d: EngineDeps;
  private readonly runner: RoutineRunner;
  private readonly sessionId: string;
  private readonly subs = new Set<(v: EngineView) => void>();

  private lastEvents: RoutineEvent[] = [];
  private cameraError: CameraError['kind'] | null = null;
  private ended: WorkoutSession | null = null;
  private disposed = false;
  /** 운동 중에 바꾼 세트 무게(열쇠 `${exerciseIndex}/${setIndex}`). 루틴은 바꾸지 않는다 */
  private readonly weightOverrides = new Map<string, number>();

  /** 카메라·루프가 돌고 있다(keepAwake.on·pose.start 성공 뒤) */
  private live = false;
  private starting = false;
  private interval: unknown = null;
  private unsubFrame: (() => void) | null = null;
  /** 저장을 순서대로 잇는 사슬(늘 resolve한다) */
  private saving: Promise<void> = Promise.resolve();
  /** capture.beginSession을 불렀다 */
  private captureSessionBegun = false;
  /** capture에 열려 있는 세트(`${exerciseIndex}/${setIndex}`, 운동 설정이 있는 운동만). 없으면 null */
  private captureOpenKey: string | null = null;
  /** 개발용 기록: 이번 runner.push에서 트래커가 프레임을 받았다 */
  private trackerFed = false;

  constructor(d: EngineDeps) {
    registerBuiltinSpecs(); // 멱등. 녹화할 운동(설정이 있는 운동)을 알아내는 데 쓴다
    this.d = d;
    this.sessionId = d.newId();
    this.runner = new RoutineRunner(d.routine, {
      startT: d.now(),
      sessionId: this.sessionId,
      toEpoch: (t) => t + d.epochOffset,
      // 세트는 목표 도달이나 세트 끝 버튼으로만 끝낸다(마지막 반복 뒤 멈춤으로 끝내지 않는다. 2026-11-24 실기기 확인 뒤 결정)
      set: {
        idleEndMs: Infinity,
        // 개발용 관절 기록이 켜져 있을 때만 트래커 입력을 받는다
        ...(d.capture?.tracing && {
          onTrackerFrame: (f: PoseFrame) => this.captureTrackerFrame(f),
          onTrackerReset: () => this.captureTrackerReset(),
        }),
      },
    });
  }

  /** 지금 화면용 상태 */
  view(): EngineView {
    return {
      ...this.runner.snapshot(this.d.now()),
      lastEvents: this.lastEvents,
      cameraError: this.cameraError,
      ended: this.ended,
      nextWeightKg: this.nextWeightKg(),
      shortEndAsk: this.runner.restShortEnd(),
    };
  }

  /** 쉬는 시간에 다음 세트 무게(kg)를 ±5kg 바꾼다. 그 세트 하나에만 적용한다. 쉬는 시간이 아니거나 무게 칸이 없으면 아무 일도 없다 */
  adjustNextWeight(delta: 1 | -1): void {
    if (!this.canControl()) return;
    const w = this.nextWeightInfo();
    if (!w) return;
    this.weightOverrides.set(w.key, stepWeightKg(this.weightOverrides.get(w.key) ?? w.planned ?? 0, delta));
    this.notify([]);
  }

  /** 목표 전에 끝난 세트에 사용자가 고른 것을 남기고 바로 저장한다. 대상이 아니면 아무 일도 없다 */
  setShortEnd(logIndex: number, shortEnd: ShortEnd): void {
    if (!this.canControl() || !this.runner.setShortEnd(logIndex, shortEnd)) return;
    this.saveSoFar();
    this.notify([]);
  }

  private nextWeightKg(): number | null {
    const w = this.nextWeightInfo();
    if (!w) return null;
    return this.weightOverrides.get(w.key) ?? w.planned ?? 0;
  }

  /** 루틴 운동의 세트 번호: 한쪽 운동의 하위 세트 번호(왼쪽 2n−2, 오른쪽 2n−1)는 루틴 세트 번호(n−1)로 바꾼다 */
  private routineSetIndex(exerciseIndex: number, setIndex: number): number {
    const re = this.d.routine.exercises[exerciseIndex];
    return re && isExerciseId(re.exercise) && resolveItem(re).unilateral ? Math.floor(setIndex / 2) : setIndex;
  }

  /** 쉬는 시간 다음 세트의 바꾼 값 열쇠·루틴 무게. 쉬는 시간이 아니거나 쪽 바꾸기 대기이거나 무게 칸이 없으면 null */
  private nextWeightInfo(): { key: string; planned: number | undefined } | null {
    const rest = this.runner.snapshot(this.d.now()).rest;
    if (!rest || rest.switchSide) return null;
    const { exerciseIndex, setIndex, exercise } = rest.next;
    const re = this.d.routine.exercises[exerciseIndex];
    if (!re || re.exercise !== exercise) return null;
    const n = this.routineSetIndex(exerciseIndex, setIndex);
    const planned = routineSetWeightKg(re, n);
    const shows = showsWeightField({
      hold: EXERCISES[re.exercise]?.kind === 'hold',
      exercise: re.exercise,
      equipment: isExerciseId(re.exercise) ? resolveItem(re).equipment : re.equipment,
      keepsLegacy: re.equipment === undefined && re.weightKg !== undefined,
    });
    return shows ? { key: `${exerciseIndex}/${n}`, planned } : null;
  }

  async start(video: HTMLVideoElement): Promise<void> {
    if (this.disposed || this.ended || this.live || this.starting) return;
    this.starting = true;
    this.cameraError = null;
    try {
      try {
        await this.d.keepAwake.on();
      } catch {
        // 화면 켜짐은 있으면 좋은 것. 실패해도 운동은 한다.
      }
      if (this.gone()) {
        // keepAwake.on을 기다리는 동안 dispose되거나 루틴이 끝났다: 카메라는 켜지 않는다.
        this.starting = false;
        await this.safeOff();
        return;
      }
      await this.d.pose.start(video);
    } catch (e) {
      this.starting = false;
      if (this.gone()) {
        void this.safeOff();
        return;
      }
      this.cameraError = e instanceof CameraError ? e.kind : 'other';
      await this.safeOff();
      this.notify([]);
      return;
    }
    this.starting = false;
    if (this.gone()) {
      // start를 기다리는 동안 dispose되거나 루틴이 끝났다(stop·마지막 skipSet): 켜 둔 것을 끄고 루프는 시작하지 않는다.
      this.d.pose.stop();
      void this.safeOff();
      return;
    }
    this.live = true;
    this.beginCaptureSession();
    this.unsubFrame = this.d.pose.onFrame((f) => {
      this.captureFrame(f);
      const at = this.d.capture?.tracing ? this.captureWaiting() : null;
      this.trackerFed = false;
      const evs = this.runner.push(f);
      // 트래커에 들어가지 않은 프레임도 남긴다(준비 자세를 왜 못 잡았는지 다시 돌려 보려고)
      if (at && !this.trackerFed) this.captureTraceFrame(f, at, false);
      if (evs.length > 0) void this.handle(evs);
    });
    this.interval = this.d.setInterval(() => {
      void this.handle(this.runner.tick(this.d.now()));
    }, TICK_MS);
    this.notify([]);
  }

  pause(): void {
    if (!this.canControl()) return;
    this.runner.pause(this.d.now());
    this.notify([]);
  }

  resume(): void {
    if (!this.canControl()) return;
    this.runner.resume(this.d.now());
    this.notify([]);
  }

  skipRest(): void {
    if (!this.canControl()) return;
    void this.handle(this.runner.skipRest(this.d.now()));
  }

  /** 쉬는 시간을 ms만큼 늘린다(쉬는 시간이 아니거나, 남은 시간이 REST_MAX_MS를 넘게 되면 아무 일도 없다) */
  extendRest(ms: number): void {
    if (!this.canControl()) return;
    const rest = this.runner.snapshot(this.d.now()).rest;
    if (rest && rest.remainingMs + ms > REST_MAX_MS) return;
    void this.handle(this.runner.extendRest(this.d.now(), ms));
  }

  /** 세트 끝 버튼: 진행 중 세트를 끝내고 쉬는 시간(마지막 세트면 루틴 끝)으로 간다 */
  endSet(): void {
    if (!this.canControl()) return;
    void this.handle(this.runner.endSet(this.d.now()));
  }

  /** 건너뛰기 버튼: 지금 세트 하나만 넘기고 쉬는 시간(마지막 세트면 루틴 끝)으로 간다 */
  skipSet(): void {
    if (!this.canControl()) return;
    void this.handle(this.runner.skipSet(this.d.now()));
  }

  /** 루틴을 그만한다. routineEnd를 처리하고 저장이 끝날 때까지 기다린다 */
  async stop(): Promise<void> {
    if (!this.canControl()) {
      await this.saving;
      return;
    }
    await this.handle(this.runner.stop(this.d.now()));
  }

  /** hidden=true면 세트·쉬는 시간 중이고 아직 일시정지가 아닐 때 pause. false는 아무것도 하지 않는다(자동 재개 금지) */
  onVisibilityChange(hidden: boolean): void {
    if (!hidden || !this.live || !this.canControl()) return;
    const phase = this.runner.phase;
    if ((phase === 'set' || phase === 'rest') && !this.runner.paused) this.pause();
  }

  subscribe(cb: (v: EngineView) => void): () => void {
    this.subs.add(cb);
    return () => {
      this.subs.delete(cb);
    };
  }

  /** 저장 없이 정리만 한다. 여러 번 불러도 된다 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.closeCaptureSet(false);
    this.teardown();
    try {
      this.d.speech.cancel();
    } catch {
      // 무시
    }
    this.subs.clear();
  }

  // ---- 내부 ----

  /** dispose됐거나 루틴이 끝났다 */
  private gone(): boolean {
    return this.disposed || this.ended !== null;
  }

  private canControl(): boolean {
    return !this.gone();
  }

  /** 한 호출에서 나온 이벤트를 처리한다: 음성 → 저장 → (끝이면) 정리 → 알림. 이 호출의 저장까지 기다리는 promise */
  private handle(evs: RoutineEvent[]): Promise<void> {
    let end: WorkoutSession | null = null;
    let saveMid = false;
    const texts: string[] = [];
    for (const e of evs) {
      this.captureEvent(e);
      const text = phraseFor(e, { routine: this.d.routine });
      if (text !== null) texts.push(text);
      if (e.type === 'set' && e.event.type === 'finished') {
        const r = e.event.result;
        if (r.count > 0 || r.heldMs > 0) saveMid = true;
      } else if (e.type === 'routineEnd') {
        end = e.session;
      }
    }
    this.closeStaleCapture();
    if (texts.length > 0) this.say(texts.join(', '));
    if (end) {
      end = this.withWeights(end);
      this.ended = end;
      if (end.sets.length > 0) this.save(end);
      this.teardown();
    } else if (saveMid) {
      this.saveSoFar();
    }
    this.notify(evs);
    return this.saving;
  }

  // ---- 세트 녹화(실패해도 운동 흐름을 깨지 않는다) ----

  private beginCaptureSession(): void {
    const c = this.d.capture;
    if (!c || this.captureSessionBegun) return;
    this.captureSessionBegun = true;
    try {
      void c.beginSession({ sessionId: this.sessionId, routineId: this.d.routine.id }).catch(captureWarn);
    } catch (e) {
      captureWarn(e);
    }
  }

  private captureFrame(f: PoseFrame): void {
    if (this.captureOpenKey === null) return;
    try {
      this.d.capture?.addFrame(f, f.t + this.d.epochOffset);
    } catch (e) {
      captureWarn(e);
    }
  }

  /** 개발용 관절 기록: 반복 세기에 넣는 프레임을 지금 세트 번호와 함께 넘긴다 */
  private captureTrackerFrame(f: PoseFrame): void {
    this.trackerFed = true;
    this.captureTraceFrame(f, this.runner.current, true);
  }

  private captureTraceFrame(f: PoseFrame, at: { exerciseIndex: number; setIndex: number }, fed: boolean): void {
    try {
      this.d.capture?.addTraceFrame(f, f.t + this.d.epochOffset, at.exerciseIndex, at.setIndex, fed);
    } catch (e) {
      captureWarn(e);
    }
  }

  private captureTrackerReset(): void {
    const { exerciseIndex, setIndex } = this.runner.current;
    try {
      this.d.capture?.resetTrace(exerciseIndex, setIndex, this.d.now() + this.d.epochOffset);
    } catch (e) {
      captureWarn(e);
    }
  }

  /** 녹화할 운동(운동 설정이 있는 운동)인가 */
  private recordable(exerciseIndex: number): boolean {
    const re = this.d.routine.exercises[exerciseIndex];
    return !!re && !!specFor(re.exercise, setEquipment(re), setVariant(re));
  }

  /**
   * 개발용 관절 기록: 세트 중이면(준비 자세 기다리기 포함) 그 세트를 capture에 열어 녹화를 시작한다.
   * 이 프레임의 세트 번호를 돌려준다. 세트 중이 아니거나 녹화하지 않는 운동이면 null
   */
  private captureWaiting(): { exerciseIndex: number; setIndex: number } | null {
    if (this.runner.phase !== 'set') return null;
    const at = this.runner.current;
    const key = `${at.exerciseIndex}/${at.setIndex}`;
    if (this.captureOpenKey === key) return at;
    if (!this.recordable(at.exerciseIndex)) return null;
    this.closeCaptureSet(true, true);
    this.captureOpenKey = key;
    try {
      this.d.capture?.beginWaiting(at.exerciseIndex, at.setIndex);
    } catch (e) {
      captureWarn(e);
    }
    return at;
  }

  /**
   * 열린 세트가 지금 세트가 아니면(쉬는 시간·건너뛰기·그만하기로 넘어감) 닫는다.
   * 세트가 끝나면 finished에서 이미 닫으므로, 여기 남는 것은 준비 자세를 못 잡고 넘어간 개발용 기록뿐이다
   */
  private closeStaleCapture(): void {
    if (this.captureOpenKey === null) return;
    const { exerciseIndex, setIndex } = this.runner.current;
    if (this.runner.phase === 'set' && this.captureOpenKey === `${exerciseIndex}/${setIndex}`) return;
    this.closeCaptureSet(this.d.capture?.tracing === true, true);
  }

  private captureEvent(e: RoutineEvent): void {
    const c = this.d.capture;
    if (!c || e.type !== 'set') return;
    if (e.event.type === 'start') {
      // 운동 설정이 있는 운동만 녹화한다
      if (!this.recordable(e.exerciseIndex)) return;
      const key = `${e.exerciseIndex}/${e.setIndex}`;
      // 같은 세트를 기다리는 동안부터 열어 두었으면(개발용 관절 기록) 닫지 않고 이어 간다
      if (this.captureOpenKey !== key) this.closeCaptureSet(c.tracing, true);
      this.captureOpenKey = key;
      try {
        c.beginSet(e.exerciseIndex, e.setIndex, this.runner.setStartT + this.d.epochOffset);
      } catch (err) {
        captureWarn(err);
      }
    } else if (e.event.type === 'finished' && this.captureOpenKey !== null) {
      const r = e.event.result;
      // 반복이 있거나(버티기는 반복 0) 버틴 시간이 있으면 세트가 기록되므로 저장한다.
      // 개발용 기록 중에는 하나도 못 센 세트도 저장한다(놓친 반복이 찾으려는 것이다). 기록이 없으니 noSet
      const logged = r.count > 0 || r.heldMs > 0;
      this.closeCaptureSet(logged || c.tracing, !logged);
    }
  }

  /** 열린 세트를 닫는다. keep=false면 저장하지 않는다. noSet: 세트가 기록 없이 넘어갔다(finished 없이 닫음) */
  private closeCaptureSet(keep: boolean, noSet = false): void {
    if (this.captureOpenKey === null) return;
    this.captureOpenKey = null;
    try {
      void this.d.capture?.endSet(keep, noSet ? { noSet } : undefined).catch(captureWarn);
    } catch (e) {
      captureWarn(e);
    }
  }

  private say(text: string): void {
    try {
      Promise.resolve(this.d.speech.speak(text)).catch(() => undefined);
    } catch {
      // 음성이 없어도 운동은 계속한다.
    }
  }

  /**
   * 루틴 운동의 기본 무게와 도구를 그 운동 세트마다 넣는다
   * (무게 없는 운동 세트엔 weightKg를, 도구 없는 루틴 운동 세트엔 equipment를 두지 않는다)
   */
  private withWeights(s: WorkoutSession): WorkoutSession {
    return {
      ...s,
      sets: s.sets.map((set) => {
        const re = this.d.routine.exercises[set.exerciseIndex];
        const n = this.routineSetIndex(set.exerciseIndex, set.setIndex);
        const changed = this.weightOverrides.get(`${set.exerciseIndex}/${n}`);
        // 바꾼 값이 있으면 그 값만 쓴다(0은 무게 없음). 없을 때만 루틴 값
        const w = changed !== undefined ? normalizeWeightKg(changed) : re ? routineSetWeightKg(re, n) : undefined;
        const eq = re?.equipment;
        const v = re?.variant;
        if (w === undefined && eq === undefined && v === undefined) return set;
        return {
          ...set,
          ...(w === undefined ? {} : { weightKg: w }),
          ...(eq === undefined ? {} : { equipment: eq }),
          ...(v === undefined ? {} : { variant: v }),
        };
      }),
    };
  }

  /** 지금까지 기록된 세트를 중간 저장한다 */
  private saveSoFar(): void {
    this.save(this.withWeights(this.runner.sessionSoFar(this.d.now())));
  }

  private save(s: WorkoutSession): void {
    this.saving = this.saving
      .then(() => this.d.storage.saveSession(s))
      .catch((e: unknown) => {
        console.warn('운동 기록 저장 실패', e);
      });
  }

  /** interval·프레임 구독을 끊고 카메라·화면 켜짐을 끈다(켜져 있을 때만) */
  private teardown(): void {
    if (!this.live) return;
    this.live = false;
    if (this.interval !== null) this.d.clearInterval(this.interval);
    this.interval = null;
    this.unsubFrame?.();
    this.unsubFrame = null;
    this.d.pose.stop();
    void this.safeOff();
  }

  private async safeOff(): Promise<void> {
    try {
      await this.d.keepAwake.off();
    } catch {
      // 무시
    }
  }

  private notify(evs: RoutineEvent[]): void {
    if (this.disposed) return;
    this.lastEvents = evs;
    const v = this.view();
    for (const cb of [...this.subs]) cb(v);
  }
}
