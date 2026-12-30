import { createElement, StrictMode } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoutineRunner, type PoseFrame, type Routine, type RoutineEvent, type RoutineExercise } from '@wom/core';
import { __resetSpecsForTest } from '../../../packages/core/src/form/spec';
import { buildPose } from '../../../packages/core/test/helpers/poseBuilder';
import { REST_EXTEND_MS, REST_MAX_MS, WorkoutEngine, type EngineDeps, type EngineView } from '../src/workout/engine';
import { useWorkout } from '../src/workout/useWorkout';
import { CameraError, type PoseSource } from '../src/ports/pose';
import type { Speech } from '../src/ports/speech';
import type { Storage } from '../src/ports/storage';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { createSetCapture, type SetCapture } from '../src/form/setCapture';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { setKey } from '../src/form/types';

const DT = 33;
const EPOCH = 1_700_000_000_000;
const T0 = 1000;

// ---- 프레임 열(코어 routineRunner.test.ts와 같은 방식) ----
function lin(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n);
}
function oneRep(rest: number, bottom: number, n = 15): number[] {
  return [...Array(5).fill(rest), ...lin(rest, bottom, n), ...Array(3).fill(bottom), ...lin(bottom, rest, n), ...Array(5).fill(rest)];
}
const hold = (v: number, ms: number): number[] => Array(Math.ceil(ms / DT)).fill(v);
const reps = (k: number): number[] => Array.from({ length: k }, () => oneRep(175, 90)).flat();

function routine(exercises: RoutineExercise[]): Routine {
  return { id: 'r1', name: '루틴 1', order: 0, exercises, createdAt: 0, updatedAt: 0 };
}
const sq = (sets: number, n: number, restSec: number): RoutineExercise => ({
  exercise: 'squat',
  sets,
  target: { kind: 'reps', reps: n },
  restSec,
});
const pu = (sets: number, n: number, restSec: number): RoutineExercise => ({
  exercise: 'pushup',
  sets,
  target: { kind: 'reps', reps: n },
  restSec,
});

const isSetFinished = (e: RoutineEvent) => e.type === 'set' && e.event.type === 'finished';
const isRep = (count: number) => (e: RoutineEvent) => e.type === 'set' && e.event.type === 'rep' && e.event.count === count;

class FakePose implements PoseSource {
  delegate: 'GPU' | 'CPU' | null = null;
  startError: unknown = null;
  /** 설정하면 start가 이 promise를 기다린다 */
  gate: Promise<void> | null = null;
  starts = 0;
  stops = 0;
  private readonly cbs = new Set<(f: PoseFrame) => void>();
  constructor(private readonly calls: string[]) {}
  async start(_video: HTMLVideoElement): Promise<void> {
    this.calls.push('pose.start');
    this.starts++;
    if (this.gate) await this.gate;
    if (this.startError) throw this.startError;
  }
  stop(): void {
    this.calls.push('pose.stop');
    this.stops++;
  }
  onFrame(cb: (f: PoseFrame) => void): () => void {
    this.cbs.add(cb);
    return () => {
      this.cbs.delete(cb);
    };
  }
  get listeners(): number {
    return this.cbs.size;
  }
  emit(f: PoseFrame): void {
    for (const cb of [...this.cbs]) cb(f);
  }
}

type Interval = { cb: () => void; ms: number; next: number };

function makeRig(exercises: RoutineExercise[], opts: { speech?: Speech; storage?: Storage } = {}) {
  let t = T0;
  const calls: string[] = [];
  const spoken: string[] = [];
  const speech: Speech = opts.speech ?? {
    speak: async (s) => {
      spoken.push(s);
      return 'ok';
    },
    cancel() {},
  };
  const intervals = new Map<number, Interval>();
  let nextH = 1;
  const keepAwake = {
    on: vi.fn(async () => {
      calls.push('keepAwake.on');
    }),
    off: vi.fn(async () => {
      calls.push('keepAwake.off');
    }),
  };
  const pose = new FakePose(calls);
  const storage = opts.storage ?? createMemoryStorage();
  let idN = 0;
  const deps: EngineDeps = {
    routine: routine(exercises),
    pose,
    speech,
    keepAwake,
    storage,
    now: () => t,
    epochOffset: EPOCH,
    newId: () => `s${++idN}`,
    setInterval: (cb, ms) => {
      const h = nextH++;
      intervals.set(h, { cb, ms, next: t + ms });
      return h;
    },
    clearInterval: (h) => {
      intervals.delete(h as number);
    },
  };
  /** 엔진이 알린 모든 view와, 그 lastEvents를 이어 붙인 이벤트 기록 */
  const views: EngineView[] = [];
  const events: RoutineEvent[] = [];
  const rig = {
    deps,
    pose,
    spoken,
    keepAwake,
    storage,
    intervals,
    calls,
    views,
    events,
    get t() {
      return t;
    },
    get last(): EngineView {
      return views.at(-1)!;
    },
    attach(e: WorkoutEngine) {
      return e.subscribe((v) => {
        views.push(v);
        events.push(...v.lastEvents);
      });
    },
    /** 시계를 ms만큼 흘리며 때가 된 interval을 부른다 */
    advance(ms: number) {
      const end = t + ms;
      for (;;) {
        let due: Interval | null = null;
        for (const iv of intervals.values()) if (iv.next <= end && (!due || iv.next < due.next)) due = iv;
        if (!due) break;
        t = due.next;
        due.next += due.ms;
        due.cb();
      }
      t = end;
    },
    /** DT만큼 시계를 흘린 뒤 무릎 각도 knee인 프레임을 보낸다 */
    frame(knee: number) {
      rig.advance(DT);
      pose.emit(buildPose({ t, knee }));
    },
    /** 각도 열을 넣다가 stopOn 이벤트가 나오면 멈춘다. 나왔는지 돌려준다 */
    frames(values: number[], stopOn?: (e: RoutineEvent) => boolean): boolean {
      const mark = events.length;
      for (const v of values) {
        rig.frame(v);
        if (stopOn && events.slice(mark).some(stopOn)) return true;
      }
      return false;
    },
    /** 준비 자세 1초 + 카운트다운 3초 + k회, 세트가 끝날 때까지 */
    doSet(k: number): boolean {
      return rig.frames([...hold(175, 1000), ...hold(175, 3500), ...reps(k), ...hold(175, 7000)], isSetFinished);
    },
  };
  return rig;
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const video = () => document.createElement('video');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WorkoutEngine: 음성 안내', () => {
  it('가짜 프레임으로 squat 1세트를 하면 "삼", "이", "일", "시작", "하나", "둘" 순서로(카운트다운은 한자어, 반복은 고유어) 말한다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    expect(r.spoken[0]).toBe('맨몸 스쿼트, 1세트');
    // 한 호출의 문구는 ", "로 이어 한 번에 말하므로 나눠서 본다
    const words = r.spoken.flatMap((s) => s.split(', ')).filter((s) => ['삼', '이', '일', '셋', '둘', '하나', '시작'].includes(s));
    expect(words).toEqual(['삼', '이', '일', '시작', '하나', '둘']);
  });

  it('목표 도달 묶음(한 번의 push)은 speak 한 번으로 "둘, 목표 달성, 세트 끝, 쉬는 시간 60초"를 말한다', async () => {
    const r = makeRig([sq(2, 2, 60)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    expect(r.spoken).toContain('둘, 목표 달성, 세트 끝, 쉬는 시간 60초');
    expect(r.spoken).not.toContain('쉬는 시간 60초');
  });

  it('마지막 세트의 목표 도달은 "둘, 목표 달성, 세트 끝, 루틴 완료, 수고했습니다"를 한 번에 말한다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.spoken.at(-1)).toBe('둘, 목표 달성, 세트 끝, 루틴 완료, 수고했습니다');
  });

  it('문구가 없는 호출(이벤트 없는 tick)에서는 speak를 부르지 않는다', async () => {
    const speak = vi.fn(async () => 'ok' as const);
    const r = makeRig([sq(1, 2, 0)], { speech: { speak, cancel() {} } });
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.frame(175); // exerciseStart
    expect(speak).toHaveBeenCalledTimes(1);
    r.advance(200 - DT); // 이벤트 없는 tick
    expect(r.last.lastEvents).toEqual([]);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['unsupported를 돌려줄 때', (): Speech => ({ speak: async () => 'unsupported', cancel() {} })],
    ['reject할 때', (): Speech => ({ speak: () => Promise.reject(new Error('tts 실패')), cancel() {} })],
    [
      '동기로 throw할 때',
      (): Speech => ({
        speak: () => {
          throw new Error('tts 없음');
        },
        cancel() {},
      }),
    ],
  ])('speech.speak가 %s도 세트가 끝까지 진행된다', async (_name, mk) => {
    const r = makeRig([sq(1, 2, 0)], { speech: mk() });
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    await flush();
    expect(r.last.ended?.completed).toBe(true);
    expect(r.last.ended?.sets[0]?.count).toBe(2);
  });
});

describe('WorkoutEngine: 저장', () => {
  it('세트가 끝날 때마다 같은 id 세션을 덮어쓰고, routineEnd에 completed true로 끝난다', async () => {
    const r = makeRig([sq(2, 2, 1)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    let all = await r.storage.listSessions();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 's1', routineId: 'r1', completed: false, startedAt: T0 + EPOCH });
    expect(all[0]!.sets).toHaveLength(1);

    r.advance(1200); // 쉬는 시간 1초를 tick으로
    r.doSet(2);
    await flush();
    all = await r.storage.listSessions();
    expect(all).toHaveLength(1);
    expect(all[0]!.id).toBe('s1');
    expect(all[0]!.sets).toHaveLength(2);
    expect(all[0]!.completed).toBe(true);
  });

  it('routineEnd면 ended를 설정하고 completed true 세션을 저장한 뒤 interval·프레임 구독·카메라·화면 켜짐을 정리한다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.intervals.size).toBe(1);
    expect(r.pose.listeners).toBe(1);
    r.doSet(2);
    await flush();
    expect(r.last.ended).toMatchObject({ id: 's1', completed: true });
    expect(r.last.phase).toBe('done');
    expect(r.last.lastEvents.some((x) => x.type === 'routineEnd')).toBe(true);
    expect(await r.storage.getSession('s1')).toMatchObject({ completed: true });
    expect(r.intervals.size).toBe(0);
    expect(r.pose.listeners).toBe(0);
    expect(r.pose.stops).toBe(1);
    expect(r.keepAwake.off).toHaveBeenCalledTimes(1);
    expect(r.spoken.at(-1)?.endsWith('루틴 완료, 수고했습니다')).toBe(true);
  });

  it('세트 하나 뒤 dispose(앱 꺼짐 흉내)하면 저장소에 sets 1, completed false 세션이 남는다', async () => {
    const r = makeRig([sq(2, 2, 30)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    e.dispose();
    await flush();
    const all = await r.storage.listSessions();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 's1', completed: false });
    expect(all[0]!.sets).toHaveLength(1);
    // 정리만 했다: interval·구독·카메라·화면 켜짐
    expect(r.intervals.size).toBe(0);
    expect(r.pose.listeners).toBe(0);
    expect(r.pose.stops).toBe(1);
    expect(r.keepAwake.off).toHaveBeenCalledTimes(1);
    // dispose 뒤에는 더 알리지 않는다
    const n = r.views.length;
    r.advance(1000);
    expect(r.views.length).toBe(n);
  });

  it('반복 0으로 끝난 세트로 루틴이 끝나면(기록된 세트 0개) 중간 저장도 최종 저장도 하지 않는다', async () => {
    const r = makeRig([sq(1, 2, 30)]);
    const save = vi.spyOn(r.storage, 'saveSession');
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.frames(hold(175, 500));
    e.skipSet(); // 반복 0인 마지막 세트 → routineEnd
    await flush();
    expect(save).not.toHaveBeenCalled();
    // Summary용 ended는 그대로 설정한다
    expect(r.last.ended).toMatchObject({ completed: false, sets: [] });
  });

  it('카메라를 켜기 전에 그만해도 빈 세션을 저장하지 않는다', async () => {
    const r = makeRig([sq(2, 2, 30)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.stop();
    expect(r.last.ended).not.toBeNull();
    expect(await r.storage.listSessions()).toHaveLength(0);
  });

  it('세트 하나 뒤 그만하면 completed false 세션을 저장한다', async () => {
    const r = makeRig([sq(2, 2, 30)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await e.stop();
    const all = await r.storage.listSessions();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ completed: false });
    expect(all[0]!.sets).toHaveLength(1);
  });

  it('저장이 실패해도 엔진은 멈추지 않고 console.warn만 남긴다', async () => {
    const storage = createMemoryStorage();
    storage.saveSession = () => Promise.reject(new Error('디스크 가득'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = makeRig([sq(2, 2, 1)], { storage });
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    r.advance(1200);
    expect(r.last.phase).toBe('set');
    expect(r.last.setIndex).toBe(1);
    r.doSet(2);
    await flush();
    expect(r.last.ended?.completed).toBe(true);
    expect(warn).toHaveBeenCalled();
    await expect(e.stop()).resolves.toBeUndefined();
  });
});

describe('WorkoutEngine: visibility(10.1 결정)', () => {
  it('세트 중 hidden이면 paused가 되고, visible로 돌아와도 자동 재개하지 않으며, resume 뒤에도 세트가 저절로 끝나지 않는다', async () => {
    const r = makeRig([sq(1, 5, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.frames([...hold(175, 1000), ...hold(175, 3500), ...reps(5)], isRep(1))).toBe(true);
    e.onVisibilityChange(true);
    expect(r.last.paused).toBe(true);
    e.onVisibilityChange(false);
    expect(r.last.paused).toBe(true);
    r.advance(30000); // 앱이 가려진 동안(프레임 없음, tick만)
    expect(r.events.some(isSetFinished)).toBe(false);
    expect(r.last.paused).toBe(true);
    e.resume();
    expect(r.last.paused).toBe(false);
    // 세트는 목표 도달이나 세트 끝 버튼으로만 끝난다(idle 자동 종료 없음)
    expect(r.frames(hold(175, 15000), isSetFinished)).toBe(false);
  });

  it('쉬는 시간 중 hidden이면 남은 시간이 멈춘다', async () => {
    const r = makeRig([sq(2, 2, 10)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.phase).toBe('rest');
    r.advance(2000);
    e.onVisibilityChange(true);
    expect(r.last.paused).toBe(true);
    const before = r.last.rest!.remainingMs;
    expect(before).toBeLessThan(10000);
    r.advance(60000);
    expect(r.last.phase).toBe('rest');
    expect(r.last.rest!.remainingMs).toBe(before);
  });

  it('이미 일시정지면 hidden이 상태를 바꾸지 않고, 카메라 시작 전·끝난 뒤에는 아무것도 하지 않는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    const pause = vi.spyOn(RoutineRunner.prototype, 'pause');
    e.onVisibilityChange(true); // 시작 전
    expect(pause).not.toHaveBeenCalled();
    await e.start(video());
    e.pause();
    expect(pause).toHaveBeenCalledTimes(1);
    e.onVisibilityChange(true);
    expect(pause).toHaveBeenCalledTimes(1);
    e.resume();
    r.doSet(2);
    await flush();
    expect(r.last.ended).not.toBeNull();
    e.onVisibilityChange(true); // 끝난 뒤
    expect(pause).toHaveBeenCalledTimes(1);
  });
});

describe('WorkoutEngine: 카메라 오류', () => {
  it("pose.start가 CameraError('denied')를 던지면 cameraError가 'denied'이고 예외가 새지 않으며, 다시 start하면 null로 돌아간다", async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    r.pose.startError = new CameraError('denied');
    await expect(e.start(video())).resolves.toBeUndefined();
    expect(r.last.cameraError).toBe('denied');
    expect(r.calls).toEqual(['keepAwake.on', 'pose.start', 'keepAwake.off']);
    expect(r.intervals.size).toBe(0);
    expect(r.pose.listeners).toBe(0);

    r.pose.startError = null;
    await e.start(video());
    expect(r.last.cameraError).toBeNull();
    expect(r.intervals.size).toBe(1);
    expect(r.pose.listeners).toBe(1);
    expect(r.doSet(2)).toBe(true);
  });

  it.each([
    [new CameraError('notFound'), 'notFound'],
    [new Error('뭔가 이상함'), 'other'],
    ['문자열 예외', 'other'],
  ])('pose.start 예외 %s → cameraError %s', async (err, kind) => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    r.pose.startError = err;
    await e.start(video());
    expect(r.last.cameraError).toBe(kind);
    expect(r.keepAwake.off).toHaveBeenCalledTimes(1);
  });

  it('start가 끝나기 전에 dispose하면, start가 끝난 뒤 카메라·화면 켜짐을 정리하고 루프를 시작하지 않는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    let open!: () => void;
    r.pose.gate = new Promise<void>((res) => (open = res));
    const p = e.start(video());
    await flush();
    e.dispose();
    open();
    await p;
    expect(r.intervals.size).toBe(0);
    expect(r.pose.listeners).toBe(0);
    expect(r.pose.stops).toBe(1);
    expect(r.calls.at(-1)).toBe('keepAwake.off');
  });

  it.each([
    ['stop', (e: WorkoutEngine) => e.stop()],
    ['마지막 세트의 skipSet', (e: WorkoutEngine) => e.skipSet()],
  ])('start가 끝나기 전에 %s로 루틴이 끝나면, start가 끝난 뒤 카메라·화면 켜짐을 정리하고 루프를 시작하지 않는다', async (_n, end) => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    let open!: () => void;
    r.pose.gate = new Promise<void>((res) => (open = res));
    const p = e.start(video());
    await flush();
    await end(e);
    expect(r.last.ended).not.toBeNull();
    open();
    await p;
    await flush();
    expect(r.intervals.size).toBe(0);
    expect(r.pose.listeners).toBe(0);
    expect(r.pose.stops).toBe(1);
    expect(r.calls.at(-1)).toBe('keepAwake.off');
    const n = r.views.length;
    r.advance(1000);
    expect(r.views.length).toBe(n);
  });

  it.each([
    ['dispose', (e: WorkoutEngine) => e.dispose()],
    ['stop', (e: WorkoutEngine) => void e.stop()],
  ])('keepAwake.on을 기다리는 중에 %s되면 pose.start를 부르지 않고 화면 켜짐만 끈다', async (_n, end) => {
    const r = makeRig([sq(1, 2, 0)]);
    let open!: () => void;
    r.keepAwake.on.mockImplementationOnce(
      () =>
        new Promise<void>((res) => {
          r.calls.push('keepAwake.on');
          open = res;
        }),
    );
    const e = new WorkoutEngine(r.deps);
    const p = e.start(video());
    await flush();
    end(e);
    open();
    await p;
    await flush();
    expect(r.pose.starts).toBe(0);
    expect(r.calls).toEqual(['keepAwake.on', 'keepAwake.off']);
    expect(r.intervals.size).toBe(0);
  });

  it('dispose하면 speech.cancel을 부른다', async () => {
    const cancel = vi.fn();
    const r = makeRig([sq(1, 2, 0)], { speech: { speak: async () => 'ok', cancel } });
    const e = new WorkoutEngine(r.deps);
    await e.start(video());
    e.dispose();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe('WorkoutEngine: 세트 끝 버튼', () => {
  it('마지막 반복 뒤 30초 서 있어도 세트가 끝나지 않고, endSet이면 "세트를 마칩니다, 2회, 쉬는 시간 60초"를 말하고 button으로 중간 저장한다', async () => {
    const r = makeRig([sq(2, 5, 60)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.frames([...hold(175, 1000), ...hold(175, 3500), ...reps(2)], isRep(2))).toBe(true);
    expect(r.frames(hold(175, 30000), isSetFinished)).toBe(false);
    expect(r.last.set?.count).toBe(2);
    e.endSet();
    await flush();
    expect(r.last.phase).toBe('rest');
    expect(r.spoken.at(-1)).toBe('세트를 마칩니다, 2회, 쉬는 시간 60초');
    const saved = await r.storage.getSession('s1');
    expect(saved?.sets.map((x) => [x.count, x.endReason])).toEqual([[2, 'button']]);
    e.dispose();
  });

  it('세트가 시작되기 전에는 endSet이 아무것도 하지 않는다', async () => {
    const r = makeRig([sq(2, 5, 60)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.frames(hold(175, 300));
    e.endSet();
    expect(r.last.phase).toBe('set');
    expect(r.last.set?.setPhase).toBe('waitingReady');
    e.dispose();
  });
});

describe('WorkoutEngine: 진행', () => {
  it('프레임이 없어도 interval tick만으로 쉬는 시간이 끝난다', async () => {
    const r = makeRig([sq(2, 2, 3)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.phase).toBe('rest');
    expect(r.spoken.some((s) => s.split(', ').includes('쉬는 시간 3초'))).toBe(true);
    r.advance(3200);
    expect(r.events.some((x) => x.type === 'restEnd')).toBe(true);
    expect(r.last.phase).toBe('set');
    expect(r.last.setIndex).toBe(1);
  });

  it('skipRest·skipSet·stop이 RoutineRunner의 같은 메서드를 부르고, stop은 저장이 끝날 때까지 기다린다', async () => {
    const skipRest = vi.spyOn(RoutineRunner.prototype, 'skipRest');
    const skipSet = vi.spyOn(RoutineRunner.prototype, 'skipSet');
    const stop = vi.spyOn(RoutineRunner.prototype, 'stop');
    const r = makeRig([sq(2, 2, 30), pu(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.phase).toBe('rest');

    e.skipRest();
    expect(skipRest).toHaveBeenCalledWith(r.t);
    expect(r.last.phase).toBe('set');
    expect(r.last.setIndex).toBe(1);

    e.skipSet(); // 스쿼트 마지막 세트 → 푸시업 앞 쉬는 시간(0초로 둬도 5초)
    expect(skipSet).toHaveBeenCalledWith(r.t);
    expect(r.last.phase).toBe('rest');
    e.skipRest();
    expect(r.last.exerciseIndex).toBe(1);

    await e.stop();
    expect(stop).toHaveBeenCalledWith(r.t);
    expect(r.last.ended).toMatchObject({ id: 's1', completed: false });
    // flush 없이도 저장돼 있다
    expect(await r.storage.getSession('s1')).toMatchObject({ completed: false });
    expect(r.intervals.size).toBe(0);
    expect(r.keepAwake.off).toHaveBeenCalledTimes(1);
    expect(r.spoken.at(-1)).toBe('운동을 마쳤습니다');
  });

  it('extendRest는 쉬는 시간에 runner.extendRest(now, ms)를 부르고 구독자에게 알린다', async () => {
    const extendRest = vi.spyOn(RoutineRunner.prototype, 'extendRest');
    const r = makeRig([sq(2, 2, 30), pu(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());

    // 세트 중에는 아무것도 바꾸지 않는다
    e.extendRest(REST_EXTEND_MS);
    expect(r.last.rest).toBeNull();

    r.doSet(2);
    expect(r.last.phase).toBe('rest');
    const before = r.last.rest!;
    const n = r.views.length;
    expect(REST_EXTEND_MS).toBe(30_000);
    e.extendRest(REST_EXTEND_MS);
    expect(extendRest).toHaveBeenLastCalledWith(r.t, REST_EXTEND_MS);
    expect(r.last.rest!.totalMs).toBe(before.totalMs + REST_EXTEND_MS);
    expect(r.last.rest!.remainingMs).toBeGreaterThan(before.remainingMs);
    expect(r.views.length).toBeGreaterThan(n);
  });

  it('pause·resume 직후 알리고, tick은 이벤트가 없어도 알리며, 이벤트 없는 프레임은 알리지 않는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.frame(175); // 첫 호출: exerciseStart
    expect(r.last.lastEvents.map((x) => x.type)).toEqual(['exerciseStart']);
    let n = r.views.length;
    r.frame(175);
    expect(r.views.length).toBe(n);
    r.advance(200 - DT); // 다음 tick까지
    expect(r.views.length).toBe(n + 1);
    expect(r.last.lastEvents).toEqual([]);
    n = r.views.length;
    e.pause();
    expect(r.views.length).toBe(n + 1);
    expect(r.last.paused).toBe(true);
    e.resume();
    expect(r.views.length).toBe(n + 2);
    expect(r.last.paused).toBe(false);
  });

  it('subscribe가 돌려준 함수로 구독을 끊는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    const cb = vi.fn();
    const off = e.subscribe(cb);
    await e.start(video());
    r.advance(200);
    expect(cb).toHaveBeenCalled();
    cb.mockClear();
    off();
    r.advance(1000);
    expect(cb).not.toHaveBeenCalled();
  });
});

describe('useWorkout', () => {
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(document, 'hidden');
  });

  it('<StrictMode>에서도 살아 있는 엔진을 돌려주고 view가 갱신되며, visibilitychange로 pause하고, unmount하면 정리한다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    let out: ReturnType<typeof useWorkout> | null = null;
    function Probe({ deps }: { deps: EngineDeps }) {
      out = useWorkout(deps);
      return null;
    }
    const ui = render(createElement(StrictMode, null, createElement(Probe, { deps: r.deps })));
    const engine = out!.engine!;
    expect(engine).not.toBeNull();
    expect(out!.view?.phase).toBe('set');

    await act(async () => {
      await engine.start(video());
    });
    // 죽은(첫 mount의) 엔진이 아니라 살아 있는 엔진이 루프를 돌린다
    expect(r.intervals.size).toBe(1);
    expect(r.pose.listeners).toBe(1);
    act(() => r.advance(200));
    expect(out!.view?.lastEvents.map((x) => x.type)).toEqual(['exerciseStart']);
    expect(out!.engine).toBe(engine);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(out!.view?.paused).toBe(true);

    ui.unmount();
    expect(r.intervals.size).toBe(0);
    expect(r.pose.listeners).toBe(0);
    expect(r.keepAwake.off).toHaveBeenCalled();
  });
});

describe('WorkoutEngine: 세트 녹화(capture)', () => {
  function fakeCapture(tracing = false) {
    const log: string[] = [];
    const cap: SetCapture = {
      tracing,
      beginSession: vi.fn(async (s) => {
        log.push(`session:${s.sessionId}:${s.routineId}`);
      }),
      beginWaiting: vi.fn((ex: number, set: number) => {
        log.push(`wait:${ex}:${set}`);
      }),
      beginSet: vi.fn((ex: number, set: number) => {
        log.push(`begin:${ex}:${set}`);
      }),
      addFrame: vi.fn(() => {
        log.push('frame');
      }),
      addTraceFrame: vi.fn(),
      resetTrace: vi.fn(),
      endSet: vi.fn(async (keep?: boolean, opts?: { noSet?: boolean }) => {
        log.push(`end:${keep ?? true}${opts?.noSet ? ':noSet' : ''}`);
        return null;
      }),
    };
    return { cap, log };
  }
  const noFrames = (log: string[]) => log.filter((l) => l !== 'frame');

  it('시작하면 beginSession을 한 번 부르고, 스쿼트 세트 start/finished에서 beginSet/endSet을 한 번씩 부른다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    expect(noFrames(log)).toEqual(['session:s1:r1', 'begin:0:0', 'end:true']);
    // 세트 중 프레임은 epoch ms(t + epochOffset)로 넘어간다
    expect(vi.mocked(cap.addFrame).mock.calls.length).toBeGreaterThan(10);
    const [f, epochT] = vi.mocked(cap.addFrame).mock.calls[0]!;
    expect(epochT).toBe(f.t + EPOCH);
    e.dispose();
  });

  it('세트가 열려 있지 않은 때(카운트다운 전·쉬는 시간)의 프레임은 넘기지 않는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    await e.start(video());
    r.frames(hold(175, 1000));
    expect(log.filter((l) => l === 'frame')).toHaveLength(0);
    e.dispose();
  });

  it('카운터에 넣는 프레임은 세트 시작 전 것부터 세트 번호와 함께 addTraceFrame으로 넘긴다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    await e.start(video());
    r.frames(hold(175, 1000));
    const calls = vi.mocked(cap.addTraceFrame).mock.calls;
    expect(calls).toHaveLength(hold(175, 1000).length);
    const [f, epochT, exerciseIndex, setIndex] = calls[0]!;
    expect([epochT, exerciseIndex, setIndex]).toEqual([f.t + EPOCH, 0, 0]);
    e.dispose();
  });

  it('개발용 기록이 꺼져 있으면 카운터 프레임을 넘기지 않는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    await e.start(video());
    r.frames(hold(175, 1000));
    expect(cap.addTraceFrame).not.toHaveBeenCalled();
    expect(cap.resetTrace).not.toHaveBeenCalled();
    e.dispose();
  });

  it('beginSet에는 세트가 시작한 시각(epoch)을 넘기고, 트래커를 새로 만들면 resetTrace를 부른다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames([...hold(175, 1000), ...hold(175, 3500)], (ev) => ev.type === 'set' && ev.event.type === 'start');
    const startT = vi.mocked(cap.beginSet).mock.calls[0]![2];
    expect(startT).toBe(r.t + EPOCH);
    // 시작하고 20초 동안 반복이 없으면 준비로 돌아간다
    r.frames(hold(175, 21000), (ev) => ev.type === 'set' && ev.event.type === 'backToReady');
    expect(vi.mocked(cap.resetTrace).mock.calls.map((c) => c.slice(0, 2))).toEqual([[0, 0]]);
    expect(vi.mocked(cap.resetTrace).mock.calls[0]![2]).toBe(r.t + EPOCH);
    e.dispose();
  });

  it('개발용 기록이 켜져 있으면 준비 자세를 기다릴 때부터 열고, 시작하면 이어 가며, 끝나면 한 번 닫는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap, log } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    expect(noFrames(log)).toEqual(['session:s1:r1', 'wait:0:0', 'begin:0:0', 'end:true']);
    e.dispose();
  });

  it('준비 자세를 못 잡고 건너뛰면 그 세트를 저장(endSet(true))으로 닫는다', async () => {
    const r = makeRig([sq(1, 2, 0), sq(1, 2, 0)]);
    const { cap, log } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames(hold(90, 2000)); // 앉은 채로는 준비 자세가 잡히지 않는다
    e.skipSet();
    r.advance(6000); // 0초로 둔 쉬는 시간도 5초 쉰다
    r.frames(hold(90, 500));
    expect(noFrames(log)).toEqual(['session:s1:r1', 'wait:0:0', 'end:true:noSet', 'wait:1:0']);
    // 기다리는 동안의 프레임도 넘긴다
    expect(vi.mocked(cap.addTraceFrame).mock.calls.filter((c) => c[2] === 0).length).toBe(hold(90, 2000).length);
    e.dispose();
  });

  it('일시정지 중처럼 트래커에 넣지 않은 프레임은 fed=false로 넘긴다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames(hold(90, 300));
    e.pause();
    r.frames(hold(90, 300));
    const fed = vi.mocked(cap.addTraceFrame).mock.calls.map((c) => c[4]);
    expect(fed).toContain(true);
    expect(fed).toContain(false);
    expect(fed.slice(-hold(90, 300).length).every((x) => x === false)).toBe(true);
    e.dispose();
  });

  it('시작 뒤 반복 없이 준비로 돌아갔다가 다시 시작하면 같은 세트를 닫지 않고 이어 간다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames([...hold(175, 1000), ...hold(175, 3500)], (ev) => ev.type === 'set' && ev.event.type === 'start');
    r.frames(hold(175, 21000), (ev) => ev.type === 'set' && ev.event.type === 'backToReady');
    r.frames(hold(90, 1000)); // 준비 자세를 한 번 흐트러뜨린다
    expect(r.doSet(2)).toBe(true);
    expect(noFrames(log)).toEqual(['session:s1:r1', 'begin:0:0', 'begin:0:0', 'end:true']);
    e.dispose();
  });

  it('개발용 기록에서 시작 뒤 준비로 돌아간 채 건너뛰면 noSet으로 닫는다', async () => {
    const r = makeRig([sq(1, 2, 0), sq(1, 2, 0)]);
    const { cap, log } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames([...hold(175, 1000), ...hold(175, 3500)], (ev) => ev.type === 'set' && ev.event.type === 'start');
    r.frames(hold(175, 21000), (ev) => ev.type === 'set' && ev.event.type === 'backToReady');
    e.skipSet();
    expect(noFrames(log)).toEqual(['session:s1:r1', 'wait:0:0', 'begin:0:0', 'end:true:noSet']);
    e.dispose();
  });

  it('개발용 기록에서 쉬는 시간 뒤 다음 세트도 기다릴 때부터 연다', async () => {
    const r = makeRig([sq(2, 2, 0)]);
    const { cap, log } = fakeCapture(true);
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    r.advance(6000); // 0초로 둔 쉬는 시간도 5초 쉰다
    r.frames(hold(175, 1000));
    expect(noFrames(log)).toEqual(['session:s1:r1', 'wait:0:0', 'begin:0:0', 'end:true', 'wait:0:1']);
    e.dispose();
  });

  it('개발용 기록에서 기다리는 중 그만하면 noSet으로 저장하며 닫고, dispose는 저장하지 않고 닫는다', async () => {
    const r1 = makeRig([sq(1, 2, 0)]);
    const a = fakeCapture(true);
    const e1 = new WorkoutEngine({ ...r1.deps, capture: a.cap });
    r1.attach(e1);
    await e1.start(video());
    r1.frames(hold(90, 500));
    await e1.stop();
    expect(noFrames(a.log)).toEqual(['session:s1:r1', 'wait:0:0', 'end:true:noSet']);
    e1.dispose();

    const r2 = makeRig([sq(1, 2, 0)]);
    const b = fakeCapture(true);
    const e2 = new WorkoutEngine({ ...r2.deps, capture: b.cap });
    r2.attach(e2);
    await e2.start(video());
    r2.frames(hold(90, 500));
    e2.dispose();
    expect(noFrames(b.log)).toEqual(['session:s1:r1', 'wait:0:0', 'end:false']);
  });

  it('개발용 기록이 꺼져 있으면 기다리는 동안 열지 않는다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const { cap } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    await e.start(video());
    r.frames(hold(90, 1000));
    expect(cap.beginWaiting).not.toHaveBeenCalled();
    e.dispose();
  });

  it('푸시업 세트도 운동 설정이 있어 beginSet을 부른다', async () => {
    const r = makeRig([pu(1, 2, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    // 푸시업은 엎드린 자세(몸통 수평)가 준비되면 세트가 시작된다
    for (let i = 0; i < 300 && !noFrames(log).includes('begin:0:0'); i++) {
      r.advance(DT);
      r.pose.emit(buildPose({ t: r.t, elbow: 170, torso: 'flat' }));
    }
    expect(noFrames(log)).toContain('begin:0:0');
    expect(cap.beginSet).toHaveBeenCalledTimes(1);
    e.dispose();
  });

  it('운동 설정이 없는 운동 세트는 capture를 부르지 않는다(beginSession 제외)', async () => {
    const r = makeRig([pu(1, 2, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    // 러너는 내장 운동 id만 받으므로, 엔진을 만든 뒤 설정 등록을 비워 "설정 없는 운동"을 흉내 낸다
    __resetSpecsForTest();
    r.attach(e);
    await e.start(video());
    // 설정이 있었다면 세트가 시작됐을 만큼 엎드린 자세를 충분히 보낸다
    for (let i = 0; i < 300; i++) {
      r.advance(DT);
      r.pose.emit(buildPose({ t: r.t, elbow: 170, torso: 'flat' }));
    }
    expect(r.events.some((ev) => ev.type === 'set' && ev.event.type === 'start')).toBe(true);
    expect(noFrames(log).filter((l) => l.startsWith('begin') || l.startsWith('end'))).toEqual([]);
    expect(cap.beginSet).not.toHaveBeenCalled();
    expect(cap.endSet).not.toHaveBeenCalled();
    expect(cap.addFrame).not.toHaveBeenCalled();
    e.dispose();
  });

  it('매달리기 세트는 반복이 없어도 버틴 시간(heldMs)이 있으면 endSet(true)로 저장한다', async () => {
    const r = makeRig([{ exercise: 'deadHang', sets: 1, target: { kind: 'seconds', seconds: 60 }, restSec: 0 }]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    const hang = (ms: number, on: boolean) => {
      for (let i = 0; i < Math.ceil(ms / DT); i++) {
        r.advance(DT);
        r.pose.emit(buildPose({ t: r.t, elbow: 170, wristAboveNose: on }));
      }
    };
    hang(500, false);
    hang(3000, true);
    expect(noFrames(log)).toContain('begin:0:0');
    e.skipSet();
    await flush();
    expect(noFrames(log).filter((l) => l.startsWith('end'))).toEqual(['end:true']);
    e.dispose();
  });

  it('세트 끝 버튼으로 끝난 반복 0 세트는 endSet(false)로 저장하지 않는다', async () => {
    const r = makeRig([sq(1, 5, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames([...hold(175, 1000), ...hold(175, 3500)], (ev) => ev.type === 'set' && ev.event.type === 'start');
    expect(noFrames(log)).toContain('begin:0:0');
    e.endSet();
    await flush();
    expect(noFrames(log).filter((l) => l.startsWith('end'))).toEqual(['end:false:noSet']);
    e.dispose();
  });

  /** 실제 SetCapture로 반복 0인 스쿼트 세트를 끝내고 저장된 영상 key를 돌려준다 */
  async function endEmptySet(trace: boolean): Promise<string[]> {
    const r = makeRig([sq(1, 5, 0)]);
    const store = createMemoryMediaStore();
    await store.putSettings({ videoEnabled: true, consent: { agreed: true, version: 'v1', at: 1 }, guideSeen: 0 });
    const recorder = { start: () => true, stop: async () => ({ blob: new Blob(), mimeType: 'video/webm', startedAt: 1 }) };
    const e = new WorkoutEngine({ ...r.deps, capture: createSetCapture({ store, recorder, onSaved: () => undefined, trace }) });
    r.attach(e);
    await e.start(video());
    await flush(); // 녹화 설정을 읽은 뒤에 세트가 시작되게 한다
    r.frames([...hold(175, 1000), ...hold(175, 3500)], (ev) => ev.type === 'set' && ev.event.type === 'start');
    e.endSet();
    await flush();
    e.dispose();
    return store.listVideoKeys();
  }

  it('개발용 기록이 켜져 있으면 반복 0으로 끝난 세트도 저장한다(놓친 반복을 다시 돌려 보려고)', async () => {
    // 반복 0인 세트는 기록되지 않으므로 세트 기록 없는 개발용 영상(dev:)으로 저장한다
    expect(await endEmptySet(true)).toEqual([`dev:${setKey('s1', 0, 0)}`]);
  });

  it('개발용 기록이 꺼져 있으면 반복 0으로 끝난 세트는 버린다', async () => {
    expect(await endEmptySet(false)).toEqual([]);
  });

  it('진행 중 세트에서 dispose하면 저장 없이 endSet(false)로 닫는다', async () => {
    const r = makeRig([sq(1, 5, 0)]);
    const { cap, log } = fakeCapture();
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    r.frames([...hold(175, 1000), ...hold(175, 3500)], (ev) => ev.type === 'set' && ev.event.type === 'start');
    e.dispose();
    expect(noFrames(log).filter((l) => l.startsWith('end'))).toEqual(['end:false']);
  });

  it('capture가 던지거나 reject해도 운동은 계속되고 경고만 남긴다', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = makeRig([sq(1, 2, 0)]);
    const cap: SetCapture = {
      tracing: false,
      beginSession: () => Promise.reject(new Error('a')),
      beginWaiting: () => {
        throw new Error('g');
      },
      beginSet: () => {
        throw new Error('b');
      },
      addFrame: () => {
        throw new Error('c');
      },
      addTraceFrame: () => {
        throw new Error('e');
      },
      resetTrace: () => {
        throw new Error('f');
      },
      endSet: () => Promise.reject(new Error('d')),
    };
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    await flush();
    expect(r.last.cameraError).toBeNull();
    expect(warn).toHaveBeenCalled();
    e.dispose();
  });

  it('capture가 없으면 지금과 똑같이 동작한다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.doSet(2)).toBe(true);
    e.dispose();
  });
});

describe('WorkoutEngine: 세트 무게', () => {
  it('루틴 운동의 무게를 그 운동 세트마다 넣어 저장하고, 무게 없는 운동 세트엔 넣지 않는다', async () => {
    const r = makeRig([{ ...sq(1, 2, 1), weightKg: 40 }, sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    expect((await r.storage.getSession('s1'))!.sets[0]!.weightKg).toBe(40);

    r.advance(6000); // 0초로 둔 쉬는 시간도 5초 쉰다
    r.doSet(2);
    await flush();
    const s = (await r.storage.getSession('s1'))!;
    expect(s.sets.map((x) => x.weightKg)).toEqual([40, undefined]);
    expect(s.sets[1]).not.toHaveProperty('weightKg');
    expect(r.last.ended!.sets[0]!.weightKg).toBe(40);
  });

  it('루틴 운동의 equipment를 세트 기록에 넣는다', async () => {
    const r = makeRig([{ ...sq(1, 2, 0), weightKg: 16, equipment: 'dumbbell' }, { ...sq(1, 2, 0), equipment: 'bodyweight' }]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    r.advance(6000); // 0초로 둔 쉬는 시간도 5초 쉰다
    r.doSet(2);
    await flush();
    const s = (await r.storage.getSession('s1'))!;
    expect(s.sets.map((x) => x.equipment)).toEqual(['dumbbell', 'bodyweight']);
    expect(s.sets[1]).not.toHaveProperty('weightKg');
  });

  it('루틴에 equipment가 없으면 세트에도 없다', async () => {
    const r = makeRig([{ ...sq(1, 2, 0), weightKg: 40 }]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    const s = (await r.storage.getSession('s1'))!;
    expect(s.sets[0]!.weightKg).toBe(40);
    expect(s.sets[0]).not.toHaveProperty('equipment');
  });

  it('루틴 운동의 variant를 세트 기록에 넣는다', async () => {
    const r = makeRig([{ ...sq(1, 2, 0), variant: 'standard' }]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    const s = (await r.storage.getSession('s1'))!;
    expect(s.sets[0]!.variant).toBe('standard');
    expect(r.last.ended!.sets[0]!.variant).toBe('standard');
  });

  it('루틴에 variant가 없으면 세트에도 없다', async () => {
    const r = makeRig([sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    await flush();
    const s = (await r.storage.getSession('s1'))!;
    expect(s.sets[0]).not.toHaveProperty('variant');
  });
});

describe('WorkoutEngine: 쉬는 시간 상한', () => {
  it('남은 시간이 REST_MAX_MS를 넘게 되는 연장은 하지 않는다', async () => {
    const r = makeRig([sq(2, 2, 595), sq(1, 2, 0)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.phase).toBe('rest');
    const before = r.last.rest!.remainingMs;
    expect(before + REST_EXTEND_MS).toBeGreaterThan(REST_MAX_MS);
    e.extendRest(REST_EXTEND_MS);
    expect(r.last.rest!.remainingMs).toBeLessThanOrEqual(before);
  });
});

describe('WorkoutEngine: 한쪽 운동 하위 세트(덤벨 컬)', () => {
  const curl = (sets: number, n: number, restSec: number): RoutineExercise => ({
    exercise: 'dumbbellCurl',
    sets,
    target: { kind: 'reps', reps: n },
    restSec,
  });
  const curlReps = (k: number): number[] => Array.from({ length: k }, () => oneRep(170, 50)).flat();

  it('왼쪽·오른쪽 하위 세트가 따로 녹화·기록되고, 쪽 전환 문구를 말하며, setKey가 겹치지 않는다', async () => {
    const r = makeRig([curl(1, 2, 0)]);
    const log: string[] = [];
    const cap: SetCapture = {
      tracing: false,
      beginSession: vi.fn(async () => undefined),
      beginWaiting: vi.fn(),
      beginSet: vi.fn((ex: number, set: number) => {
        log.push(`begin:${ex}:${set}`);
      }),
      addFrame: vi.fn(),
      addTraceFrame: vi.fn(),
      resetTrace: vi.fn(),
      endSet: vi.fn(async (keep?: boolean) => {
        log.push(`end:${keep ?? true}`);
        return null;
      }),
    };
    const e = new WorkoutEngine({ ...r.deps, capture: cap });
    r.attach(e);
    await e.start(video());
    const elbow = (values: number[], stopOn?: (ev: RoutineEvent) => boolean): boolean => {
      const mark = r.events.length;
      for (const v of values) {
        r.advance(DT);
        r.pose.emit(buildPose({ t: r.t, elbow: v }));
        if (stopOn && r.events.slice(mark).some(stopOn)) return true;
      }
      return false;
    };
    const side = (name: 'left' | 'right') => elbow([...hold(170, 1000), ...hold(170, 3500), ...curlReps(2), ...hold(170, 7000)], isSetFinished) && name;
    expect(side('left')).toBe('left');
    await flush();
    const sw = r.events.filter((ev) => ev.type === 'switchSide');
    expect(sw).toHaveLength(1);
    expect(r.spoken.some((s) => s.includes('반대쪽으로 바꾸시길 바랍니다. 오른쪽 팔이 카메라를 향하게 서시길 바랍니다'))).toBe(true);
    // 쪽 전환 대기가 끝나고 오른쪽 하위 세트를 한다
    r.advance(6000);
    expect(side('right')).toBe('right');
    await flush();
    expect(log.filter((l) => l.startsWith('begin'))).toEqual(['begin:0:0', 'begin:0:1']);
    expect(log.filter((l) => l.startsWith('end'))).toEqual(['end:true', 'end:true']);
    const ended = r.last.ended!;
    expect(ended.sets.map((x) => [x.setIndex, x.side, x.count])).toEqual([[0, 'left', 2], [1, 'right', 2]]);
    const keys = ended.sets.map((x) => setKey(ended.id, x.exerciseIndex, x.setIndex));
    expect(new Set(keys).size).toBe(2);
    expect((await r.storage.listSessions()).length).toBe(1);
    e.dispose();
  });
});

describe('WorkoutEngine: 세트별 무게', () => {
  const sqW = (sets: number, restSec: number, extra: Partial<RoutineExercise>): RoutineExercise => ({ ...sq(sets, 2, restSec), equipment: 'barbell', ...extra });
  const other = (exercise: RoutineExercise['exercise'], extra: Partial<RoutineExercise> = {}): RoutineExercise => ({
    exercise,
    sets: 1,
    target: { kind: 'reps', reps: 2 },
    restSec: 30,
    ...extra,
  });

  it('세트별 무게가 세트 기록에 들어간다', async () => {
    const r = makeRig([sqW(2, 3, { weightKg: 23, setWeightsKg: [23, 33] })]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    e.skipRest();
    r.doSet(2);
    await flush();
    expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([23, 33]);
  });

  it('쉬는 시간에 nextWeightKg가 다음 세트 무게다', async () => {
    const r = makeRig([sqW(2, 30, { weightKg: 23, setWeightsKg: [23, 33] })]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.last.nextWeightKg).toBeNull();
    r.doSet(2);
    expect(r.last.phase).toBe('rest');
    expect(r.last.nextWeightKg).toBe(33);
  });

  it('바꾼 무게는 쉬는 시간을 건너뛰어도 그 세트 기록에 남고 루틴은 그대로다', async () => {
    const r = makeRig([sqW(2, 30, { weightKg: 23, setWeightsKg: [23, 33] })]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    const n = r.views.length;
    e.adjustNextWeight(1);
    e.adjustNextWeight(1);
    expect(r.last.nextWeightKg).toBe(43);
    expect(r.views.length).toBeGreaterThan(n);
    e.skipRest();
    expect(r.last.nextWeightKg).toBeNull();
    r.doSet(2);
    await flush();
    expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([23, 43]);
    expect(r.deps.routine.exercises[0]!.setWeightsKg).toEqual([23, 33]);
    expect(r.deps.routine.exercises[0]!.weightKg).toBe(23);
  });

  it('다음 세트가 다른 운동이면 그 운동의 무게를 보이고 바꾼 값이 그 운동 기록에 들어간다', async () => {
    const r = makeRig([sqW(1, 30, { weightKg: 33 }), sqW(1, 30, { weightKg: 20 })]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.nextWeightKg).toBe(20);
    e.adjustNextWeight(-1);
    expect(r.last.nextWeightKg).toBe(15);
    e.skipRest();
    r.doSet(2);
    await flush();
    expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([33, 15]);
  });

  it('0에서 빼면 0에 머물고 더하면 5다', async () => {
    const r = makeRig([sqW(2, 30, {})]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.nextWeightKg).toBe(0);
    e.adjustNextWeight(-1);
    expect(r.last.nextWeightKg).toBe(0);
    e.adjustNextWeight(1);
    expect(r.last.nextWeightKg).toBe(5);
    e.skipRest();
    r.doSet(2);
    await flush();
    expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([undefined, 5]);
  });

  it('무게 칸이 없는 다음 세트는 nextWeightKg가 null이고 adjustNextWeight는 아무 일도 없다', async () => {
    for (const next of [other('plank', { target: { kind: 'seconds', seconds: 20 } }), other('squat', { equipment: 'bodyweight' })]) {
      const r = makeRig([sqW(1, 30, { weightKg: 33 }), next]);
      const e = new WorkoutEngine(r.deps);
      r.attach(e);
      await e.start(video());
      r.doSet(2);
      expect(r.last.phase).toBe('rest');
      expect(r.last.nextWeightKg).toBeNull();
      const n = r.views.length;
      e.adjustNextWeight(1);
      expect(r.last.nextWeightKg).toBeNull();
      expect(r.views.length).toBe(n);
    }
  });

  it('바꾼 값 0은 루틴 값으로 되돌아가지 않고 기록에 무게가 없다', async () => {
    const r = makeRig([sqW(2, 30, { weightKg: 5 })]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    e.adjustNextWeight(-1);
    expect(r.last.nextWeightKg).toBe(0);
    e.skipRest();
    r.doSet(2);
    await flush();
    expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([5, undefined]);
  });

  it('세트 중에는 nextWeightKg가 null이고 adjustNextWeight는 아무 일도 없다', async () => {
    const r = makeRig([sqW(2, 30, { weightKg: 33 })]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    e.adjustNextWeight(1);
    r.doSet(2);
    e.skipRest();
    expect(r.last.nextWeightKg).toBeNull();
    r.doSet(2);
    await flush();
    expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([33, 33]);
  });

  describe('한쪽 운동(덤벨 컬)', () => {
    const curlW = (extra: Partial<RoutineExercise>): RoutineExercise => ({ exercise: 'dumbbellCurl', sets: 2, target: { kind: 'reps', reps: 2 }, restSec: 30, ...extra });
    const curlReps = (k: number): number[] => Array.from({ length: k }, () => oneRep(170, 50)).flat();
    /** 쪽 하나를 팔꿈치 각도 프레임으로 끝까지 한다 */
    const doSide = (r: ReturnType<typeof makeRig>): boolean => {
      const mark = r.events.length;
      for (const v of [...hold(170, 1000), ...hold(170, 3500), ...curlReps(2), ...hold(170, 7000)]) {
        r.advance(DT);
        r.pose.emit(buildPose({ t: r.t, elbow: v }));
        if (r.events.slice(mark).some(isSetFinished)) return true;
      }
      return false;
    };

    it('세트별 무게는 왼쪽·오른쪽 하위 세트에 같이 들어간다', async () => {
      const r = makeRig([curlW({ weightKg: 10, setWeightsKg: [10, 15] })]);
      const e = new WorkoutEngine(r.deps);
      r.attach(e);
      await e.start(video());
      expect(doSide(r)).toBe(true);
      r.advance(6000);
      expect(doSide(r)).toBe(true);
      r.advance(31000);
      expect(doSide(r)).toBe(true);
      r.advance(6000);
      expect(doSide(r)).toBe(true);
      await flush();
      expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([10, 10, 15, 15]);
    });

    it('쪽 바꾸기 대기에는 null이고, 오른쪽이 끝난 쉬는 시간에 다음 세트 무게를 보이며 바꾼 값이 양쪽에 들어간다', async () => {
      const r = makeRig([curlW({ weightKg: 10, setWeightsKg: [10, 15] })]);
      const e = new WorkoutEngine(r.deps);
      r.attach(e);
      await e.start(video());
      expect(doSide(r)).toBe(true);
      expect(r.last.rest?.switchSide).toBe(true);
      expect(r.last.nextWeightKg).toBeNull();
      e.adjustNextWeight(1);
      expect(r.last.nextWeightKg).toBeNull();
      r.advance(6000);
      expect(doSide(r)).toBe(true);
      expect(r.last.rest?.switchSide).toBeUndefined();
      expect(r.last.nextWeightKg).toBe(15);
      e.adjustNextWeight(1);
      expect(r.last.nextWeightKg).toBe(20);
      e.skipRest();
      expect(doSide(r)).toBe(true);
      r.advance(6000);
      expect(doSide(r)).toBe(true);
      await flush();
      expect(r.last.ended!.sets.map((x) => x.weightKg)).toEqual([10, 10, 20, 20]);
    });
  });
});

describe('WorkoutEngine: 목표 전에 끝난 세트의 shortEnd', () => {
  /** 2회만 하고 세트 끝 버튼 */
  const shortSet = (r: ReturnType<typeof makeRig>, e: WorkoutEngine) => {
    r.frames([...hold(175, 1000), ...hold(175, 3500), ...reps(2), ...hold(175, 3000)]);
    e.endSet();
  };

  it('쉬는 시간 view가 방금 끝난 세트를 알리고, setShortEnd를 바로 저장한다', async () => {
    const r = makeRig([sq(2, 5, 30)]);
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    expect(r.last.shortEndAsk).toBeNull();
    shortSet(r, e);
    expect(r.last.shortEndAsk).toEqual({ logIndex: 0, metTarget: false });
    e.setShortEnd(0, 'failure');
    expect(r.last.shortEndAsk).toEqual({ logIndex: 0, metTarget: false, shortEnd: 'failure' });
    await flush();
    expect((await r.storage.getSession('s1'))!.sets[0]!.shortEnd).toBe('failure');
    e.dispose();
  });

  it('목표를 채운 세트도 묻고(metTarget true), 없는 기록 번호는 저장하지 않는다', async () => {
    const storage = createMemoryStorage();
    const save = vi.spyOn(storage, 'saveSession');
    const r = makeRig([sq(2, 2, 30)], { storage });
    const e = new WorkoutEngine(r.deps);
    r.attach(e);
    await e.start(video());
    r.doSet(2);
    expect(r.last.shortEndAsk).toEqual({ logIndex: 0, metTarget: true });
    await flush();
    save.mockClear();
    e.setShortEnd(5, 'failure');
    await flush();
    expect(save).not.toHaveBeenCalled();
    e.dispose();
  });
});
