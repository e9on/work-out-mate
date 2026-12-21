import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COACH_SYSTEM, buildCoachFacts, coachPrompt, coachUserMessage, factsKey, renderTemplate, type CoachFacts, type SetLog, type WorkoutSession } from '@wom/core';
import { COACH_MODEL_FILE, COACH_MODEL_PATH, COACH_RULES_VERSION } from '../src/coach/coachModel';
import { createCoachQueue, noteKey, type CoachQueue } from '../src/coach/coachQueue';
import { findLastSummary, summarizeExercise } from '../src/coach/summarize';
import { createAnalysisQueue, type AnalysisQueue } from '../src/form/analysisQueue';
import { setKey, type SetAnalysis, type SetVideo } from '../src/form/types';
import type { LlmEngine, LlmTimings } from '../src/platform/llm';
import type { Storage } from '../src/ports/storage';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { makeSession, makeSetLog } from './fixtures';

/** M3: checkAnswer가 예외를 던지는 경우를 만들려고 켜고 끄는 스위치 */
const checkThrows = vi.hoisted(() => ({ on: false }));
vi.mock('@wom/core', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@wom/core')>();
  return {
    ...orig,
    checkAnswer: (...args: Parameters<typeof orig.checkAnswer>) => {
      if (checkThrows.on) throw new Error('check boom');
      return orig.checkAnswer(...args);
    },
  };
});

const TIMINGS: LlmTimings = { promptTokens: 0, promptMs: 0, genTokens: 0, genMs: 0, device: 'npu' };

const setLog = (exerciseIndex: number, setIndex: number, o: Partial<SetLog> = {}): SetLog =>
  makeSetLog({ weightKg: 60, exerciseIndex, setIndex, ...o });

const at = (d: number) => new Date(2026, 11, d, 10, 0).getTime();

const session = (id: string, startedAt: number, sets: SetLog[], o: Partial<WorkoutSession> = {}): WorkoutSession =>
  makeSession({ id, startedAt, endedAt: startedAt + 1000, sets, ...o });

/** 블록 둘: 바벨 스쿼트(0)와 푸시업(1) */
const twoBlocks = (id = 's1', startedAt = at(10)) =>
  session(id, startedAt, [
    setLog(0, 0),
    setLog(0, 1, { count: 8 }),
    setLog(1, 0, { exercise: 'pushup', weightKg: undefined, count: 12 }),
  ]);
const oneBlock = (id = 's1', startedAt = at(10), o: Partial<WorkoutSession> = {}) => session(id, startedAt, [setLog(0, 0)], o);

/** 대기열과 같은 방식으로 만든 입력(분석 없음) */
async function factsFor(storage: Storage, sessionId: string, exerciseIndex: number): Promise<CoachFacts> {
  const s = (await storage.getSession(sessionId))!;
  const today = summarizeExercise(s, exerciseIndex, []);
  const last = findLastSummary(await storage.listSessions(), s, today.exercise, () => [], exerciseIndex);
  return buildCoachFacts(today, last);
}
const promptOf = (f: CoachFacts) => coachPrompt(COACH_SYSTEM, coachUserMessage(f));

function fakeAnalysis(log: string[]) {
  const listeners = new Set<(id: string) => void>();
  let idle = true;
  let holds = 0;
  const releaseModel = vi.fn(async () => {
    log.push('releaseModel');
  });
  const queue: AnalysisQueue = {
    enqueue() {},
    async resumePending() {},
    setBusy() {},
    onProgress(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    isIdle: () => idle,
    releaseModel,
    hold() {
      holds++;
      let done = false;
      return () => {
        if (done) return;
        done = true;
        holds--;
      };
    },
    dispose() {},
  };
  return {
    queue,
    releaseModel,
    /** 지금 잡혀 있는 잠금 수 */
    holds: () => holds,
    setIdle(v: boolean) {
      idle = v;
    },
    emit(id: string) {
      for (const cb of [...listeners]) cb(id);
    },
  };
}

type GenImpl = (prompt: string) => Promise<{ text: string; timings: LlmTimings }>;

function fakeEngine(log: string[], gen: GenImpl, o: { exists?: boolean; loadFails?: boolean } = {}) {
  const engine = {
    load: vi.fn(async (path: string, device: string) => {
      log.push('load');
      if (o.loadFails) throw new Error('load failed');
      void path;
      void device;
    }),
    generate: vi.fn(async () => ({ text: '', timings: TIMINGS })),
    generateRaw: vi.fn(async (prompt: string, opts: { maxTokens: number; temperature: number; stop: string[] }) => {
      log.push('generateRaw');
      void opts;
      return gen(prompt);
    }),
    fileExists: vi.fn(async () => o.exists ?? true),
    unload: vi.fn(async () => {
      log.push('unload');
    }),
  } satisfies LlmEngine;
  return engine;
}

let queues: CoachQueue[] = [];
afterEach(() => {
  for (const q of queues) q.dispose();
  queues = [];
  vi.useRealTimers();
  checkThrows.on = false;
});

async function setup(opts: { gen?: GenImpl; exists?: boolean; loadFails?: boolean; timeoutMs?: number; recheckMs?: number; now?: number; clock?: () => number } = {}) {
  const log: string[] = [];
  const storage = createMemoryStorage();
  const store = createMemoryMediaStore();
  const putCoachNote = store.putCoachNote.bind(store);
  store.putCoachNote = async (n) => {
    log.push(`save:${n.exerciseIndex}`);
    await putCoachNote(n);
  };
  // 기본 답: 같은 입력의 템플릿(검사 통과가 보장된다)
  const answers = new Map<string, string>();
  const gen: GenImpl = opts.gen ?? (async (p) => ({ text: answers.get(p) ?? '?', timings: TIMINGS }));
  const engine = fakeEngine(log, gen, opts);
  const analysis = fakeAnalysis(log);
  const queue = createCoachQueue({
    storage,
    store,
    analysis: analysis.queue,
    engine: () => engine,
    now: opts.clock ?? (() => opts.now ?? 7777),
    timeoutMs: opts.timeoutMs,
    recheckMs: opts.recheckMs ?? 60_000,
  });
  queues.push(queue);
  /** 세션을 저장하고 블록마다 통과하는 답을 준비한다 */
  const addSession = async (s: WorkoutSession) => {
    await storage.saveSession(s);
    for (const i of new Set(s.sets.map((x) => x.exerciseIndex))) {
      const f = await factsFor(storage, s.id, i);
      answers.set(promptOf(f), renderTemplate(f));
    }
  };
  const notes = (sessionId = 's1') => store.listCoachNotes(sessionId);
  return { log, storage, store, engine, analysis, queue, addSession, notes };
}

const video = (sessionId: string, exerciseIndex: number, setIndex: number): SetVideo => ({
  key: setKey(sessionId, exerciseIndex, setIndex),
  sessionId,
  routineId: 'r1',
  exerciseIndex,
  setIndex,
  startedAt: 0,
  mimeType: 'video/webm',
  blob: new NodeBlob(['x']) as unknown as Blob,
  boxes: [],
});

const doneAnalysis = (sessionId: string, exerciseIndex: number, setIndex: number): SetAnalysis => ({
  key: setKey(sessionId, exerciseIndex, setIndex),
  sessionId,
  status: 'done',
  reason: null,
  metrics: [],
  findings: [],
  notes: [],
  uncertain: [],
  frames: [],
  model: 'rtmpose-m-halpe26',
  analyzedAt: 0,
});

describe('createCoachQueue', () => {
  /** 답을 만든 세션 순서를 적는 대기열: 세션마다 통과하는 답을 준비한다 */
  async function orderSetup(gate?: Promise<void>) {
    const answers = new Map<string, { text: string; id: string }>();
    const order: string[] = [];
    let first = true;
    const t = await setup({
      gen: async (p) => {
        if (first && gate) {
          first = false;
          await gate;
        }
        const a = answers.get(p);
        order.push(a?.id ?? '?');
        return { text: a?.text ?? '?', timings: TIMINGS };
      },
    });
    /** 세션을 모두 저장한 뒤 답을 준비한다(뒤에 저장한 세션이 앞 세션의 "지난번"을 바꾸지 않게) */
    const add = async (...list: Array<[string, number]>) => {
      for (const [id, day] of list) await t.storage.saveSession(oneBlock(id, at(day)));
      for (const [id] of list) {
        const f = await factsFor(t.storage, id, 0);
        answers.set(promptOf(f), { text: renderTemplate(f), id });
      }
    };
    return { t, order, add };
  }

  it('newest_session_first: 밀린 옛 세션 말을 만드는 중에 막 끝난 세션이 들어오면, 남은 옛 세션보다 먼저 만든다', async () => {
    let openGate!: () => void;
    const gate = new Promise<void>((r) => (openGate = r));
    const { t, order, add } = await orderSetup(gate);
    await add(['old3', 12], ['old2', 11], ['old1', 10], ['new', 20]);
    // 앱을 켤 때처럼 최근 것부터 넣는다: old3은 만드는 중, old2·old1은 기다리는 중
    await t.queue.ensure('old3');
    await vi.waitFor(() => expect(t.engine.generateRaw).toHaveBeenCalledTimes(1));
    await t.queue.ensure('old2');
    await t.queue.ensure('old1');
    await t.queue.ensure('new');
    openGate();
    await vi.waitFor(async () => expect(await t.store.listCoachNotes('old1')).toHaveLength(1));
    expect(order).toEqual(['old3', 'new', 'old2', 'old1']);
  });

  it('newest_while_waiting: 앞 블록이 분석을 기다리는 동안 더 새 세션이 들어오면 그 세션을 먼저 만들고 앞 블록도 빠뜨리지 않는다', async () => {
    const { t, order, add } = await orderSetup();
    await add(['old', 10], ['new', 20]);
    t.analysis.setIdle(false);
    await t.queue.ensure('old');
    await new Promise((r) => setTimeout(r, 10));
    await t.queue.ensure('new');
    t.analysis.setIdle(true);
    t.analysis.emit('new');
    await vi.waitFor(async () => expect(await t.store.listCoachNotes('old')).toHaveLength(1));
    expect(order).toEqual(['new', 'old']);
    expect(await t.store.listCoachNotes('new')).toHaveLength(1);
  });

  it('llm_pass_saves_llm: 검사를 통과한 답은 llm으로 저장하고, 프롬프트는 학습과 같은 대화 문자열이다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const facts = await factsFor(t.storage, 's1', 0);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const [n] = await t.notes();
    expect(n).toMatchObject({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, source: 'llm', model: 'lora_v4-Q4_0.gguf', reasons: [], factsKey: noteKey(facts), createdAt: 7777 });
    expect(n!.text).toBe(renderTemplate(facts));
    expect(t.engine.generateRaw.mock.calls[0]![0]).toBe(coachPrompt(COACH_SYSTEM, coachUserMessage(facts)));
    expect(t.engine.generateRaw.mock.calls[0]![1]).toEqual({ temperature: 0.3, maxTokens: 500, stop: ['<|eot_id|>'] });
    expect(t.engine.load).toHaveBeenCalledWith(COACH_MODEL_PATH, 'npu');
  });

  it('check_fail_saves_template: 입력에 없는 숫자가 든 답은 템플릿으로 바꾼다', async () => {
    const t = await setup({ gen: async () => ({ text: '오늘 987654회 하셨습니다.', timings: TIMINGS }) });
    await t.addSession(oneBlock());
    const facts = await factsFor(t.storage, 's1', 0);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const [n] = await t.notes();
    expect(n!.source).toBe('template');
    expect(n!.model).toBeNull();
    expect(n!.reasons).toContain('madeUpNumber');
    expect(n!.text).toBe(renderTemplate(facts));
  });

  it('model_missing_saves_template: 모델 파일이 없으면 불러오지 않고 noModel로 템플릿', async () => {
    const t = await setup({ exists: false });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const [n] = await t.notes();
    expect(t.engine.load).not.toHaveBeenCalled();
    expect(n).toMatchObject({ source: 'template', reasons: ['noModel'] });
  });

  it('load_fail_no_cpu_retry: 불러오기가 실패하면 CPU로 다시 시도하지 않고 loadFailed', async () => {
    const t = await setup({ loadFails: true });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(t.engine.load.mock.calls[0]![1]).toBe('npu');
    expect(t.engine.generateRaw).not.toHaveBeenCalled();
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['loadFailed'] });
  });

  it('timeout_saves_template: 시간 한도를 넘기면 timeout으로 템플릿', async () => {
    const t = await setup({ gen: () => new Promise(() => {}), timeoutMs: 10 });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['timeout'] });
  });

  it('생성 오류는 error로 템플릿', async () => {
    const t = await setup({ gen: async () => Promise.reject(new Error('boom')) });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['error'] });
  });

  it('모르는 운동 id 블록은 모델 없이 템플릿(reasons 없음)', async () => {
    const t = await setup();
    await t.addSession(session('s1', at(10), [setLog(0, 0, { exercise: 'notAnExercise' as never })]));
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: [] });
    expect(t.engine.fileExists).not.toHaveBeenCalled();
    expect(t.engine.load).not.toHaveBeenCalled();
  });

  it('waits_for_pending_analysis: 세션 분석이 남아 있으면 기다렸다가 분석 알림에 깨어난다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.store.putVideo(video('s1', 0, 0));
    const listKeys = vi.spyOn(t.store, 'listVideoKeys');
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(listKeys).toHaveBeenCalled());
    // 넣기 알림 1번뿐이고 저장 알림은 없다. 분석 알림 없이 다른 깨움(재확인)이 와도 그대로 기다린다
    await vi.waitFor(() => {
      t.analysis.emit('other');
      expect(listKeys.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
    expect(seen).toEqual(['s1']);
    expect(await t.notes()).toHaveLength(0);
    expect(t.engine.fileExists).not.toHaveBeenCalled();
    expect(t.engine.generateRaw).not.toHaveBeenCalled();
    await t.store.putAnalysis(doneAnalysis('s1', 0, 0));
    // 위에서 깨운 확인이 아직 도는 중일 수 있어, 저장 뒤 알림이 닿을 때까지 알린다(재확인 간격은 60초라 알림으로만 깨어난다)
    await vi.waitFor(async () => {
      t.analysis.emit('s1');
      expect(await t.notes()).toHaveLength(1);
    });
  });

  it('failed_video_does_not_block: 영상 하나가 error(attempts 1)로 실패해도 기다리지 않고 저장하며, 나중에 done이 되면 사실이 달라져 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(session('s1', at(10), [setLog(0, 0), setLog(0, 1)]));
    await t.store.putVideo(video('s1', 0, 0));
    await t.store.putVideo(video('s1', 0, 1));
    await t.store.putAnalysis(doneAnalysis('s1', 0, 0));
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 1), status: 'failed', reason: 'error', attempts: 1 });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const first = (await t.notes())[0]!;
    // 나중에 재시도가 성공해 판정이 생긴다
    const cr = { id: 'depth', tier: 'judge' as const, value: null, hit: true, hitIndexes: [1], judged: 5, total: 5, skipped: null };
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 0), judgement: { exercise: 'squat', view: 'side', checks: [cr] } });
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 1), judgement: { exercise: 'squat', view: 'side', checks: [cr] } });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]!.factsKey).not.toBe(first.factsKey));
    expect(await t.notes()).toHaveLength(1);
  });

  it('분석이 쉬지 않으면 기다리고, 알림이 없어도 짧은 재확인으로 깨어난다', async () => {
    const t = await setup({ recheckMs: 5 });
    await t.addSession(oneBlock());
    t.analysis.setIdle(false);
    await t.queue.ensure('s1');
    expect(t.engine.load).not.toHaveBeenCalled();
    t.analysis.setIdle(true); // onProgress 없이 idle이 된다(분석 pump finally)
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
  });

  it('yields_to_analysis: 생성 중 분석이 일을 받으면 그 블록을 저장한 뒤 모델을 내리고, 다시 쉬면 다음 블록을 만든다', async () => {
    const answers = new Map<string, string>();
    let first = true;
    let t!: Awaited<ReturnType<typeof setup>>;
    t = await setup({
      gen: async (p) => {
        if (first) {
          first = false;
          t.analysis.setIdle(false);
        }
        return { text: answers.get(p) ?? '?', timings: TIMINGS };
      },
    });
    await t.storage.saveSession(twoBlocks());
    for (const i of [0, 1]) {
      const f = await factsFor(t.storage, 's1', i);
      answers.set(promptOf(f), renderTemplate(f));
    }
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.log).toEqual(['releaseModel', 'load', 'generateRaw', 'save:0', 'unload']));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
    t.analysis.setIdle(true);
    t.analysis.emit('s1');
    await vi.waitFor(() =>
      expect(t.log).toEqual(['releaseModel', 'load', 'generateRaw', 'save:0', 'unload', 'releaseModel', 'load', 'generateRaw', 'save:1', 'unload']),
    );
    expect((await t.notes()).map((n) => n.source)).toEqual(['llm', 'llm']);
  });

  it('stale_facts_regenerates: factsKey가 다르면 지우고 다시 만들고, 같으면 엔진을 부르지 않는다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: 'old', text: '옛 말', source: 'template', reasons: [], model: null, createdAt: 1 });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.source).toBe('llm'));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(t.engine.unload).toHaveBeenCalled());
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    expect(seen).toEqual([]); // enqueue는 notify를 동기로 부르므로 넣었다면 여기서 보인다
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
    expect(await t.notes()).toHaveLength(1);
  });

  it('rule_change_regenerates: 기록이 같아도 결론이 달라졌으면(규칙 바뀜) 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.source).toBe('llm'));
    await vi.waitFor(() => expect(t.engine.unload).toHaveBeenCalled());
    const first = (await t.notes())[0]!;
    const facts = JSON.parse(first.factsKey) as CoachFacts;
    // 옛 규칙이 만든 말: 기록(core factsKey)은 같고 결론만 다르다
    const old = noteKey({ ...facts, 결론: '지난번과 비슷하게 운동했습니다. 다음 운동도 같은 자세와 속도를 지키십시오' });
    expect(factsKey(JSON.parse(old) as CoachFacts)).toBe(factsKey(facts));
    await t.store.putCoachNote({ ...first, factsKey: old, text: '옛 말' });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.factsKey).toBe(first.factsKey));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(2);
  });

  it('dedupes_same_block: ensure를 연달아 불러도 블록마다 한 번만 만든다', async () => {
    const t = await setup();
    await t.addSession(twoBlocks());
    const queued: string[] = [];
    const off = t.queue.onProgress((id) => queued.push(id));
    await Promise.all([t.queue.ensure('s1'), t.queue.ensure('s1')]);
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(2));
    off();
    expect(queued).toHaveLength(4); // 블록 둘 × (넣기 1 + 저장 1)
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(2));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(t.engine.unload).toHaveBeenCalled());
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    expect(seen).toEqual([]);
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(2);
  });

  it('releases_pose_before_load: 코치 모델을 불러오기 전에 자세 모델을 내린다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.engine.load).toHaveBeenCalled());
    expect(t.log.indexOf('releaseModel')).toBeGreaterThanOrEqual(0);
    expect(t.log.indexOf('releaseModel')).toBeLessThan(t.log.indexOf('load'));
  });

  it('unload_when_drained: 모든 블록을 마치면 모델을 한 번 내린다(블록 사이에는 내리지 않는다)', async () => {
    const t = await setup();
    await t.addSession(twoBlocks());
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.log.at(-1)).toBe('unload'));
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(t.log).toEqual(['releaseModel', 'load', 'generateRaw', 'save:0', 'generateRaw', 'save:1', 'unload']);
  });

  it('onProgress: 대기열에 넣을 때와 저장할 때 세션 id로 부른다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect(seen).toEqual(['s1', 's1']);
  });

  it('화면이 숨은 동안은 멈추고, 다시 보이면 이어서 만든다', async () => {
    let state: DocumentVisibilityState = 'hidden';
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    try {
      const t = await setup();
      await t.addSession(oneBlock());
      await t.queue.ensure('s1');
      expect(t.engine.load).not.toHaveBeenCalled();
      state = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
      if (desc) Object.defineProperty(Document.prototype, 'visibilityState', desc);
    }
  });

  it('ensure: coachSince 앞에 끝났고 말이 없는 옛 세션은 만들지 않는다', async () => {
    const t = await setup();
    await t.store.putSettings({ ...(await t.store.getSettings()), coachSince: at(20) });
    await t.addSession(oneBlock('old', at(10)));
    await t.queue.ensure('old');
    expect(await t.notes('old')).toHaveLength(0);
    expect(t.engine.fileExists).not.toHaveBeenCalled();
  });

  it('resume_skips_before_coachSince: coachSince 앞 세션과 세트 0개 세션은 건너뛰고, 안 끝난(completed false) 세션은 만든다', async () => {
    const t = await setup();
    await t.store.putSettings({ ...(await t.store.getSettings()), coachSince: at(15) });
    await t.addSession(oneBlock('old', at(10)));
    await t.addSession(session('empty', at(16), []));
    await t.addSession(oneBlock('partial', at(17), { completed: false }));
    await t.queue.resumePending();
    await vi.waitFor(async () => expect(await t.notes('partial')).toHaveLength(1));
    expect(await t.notes('old')).toHaveLength(0);
    expect(await t.notes('empty')).toHaveLength(0);
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
  });

  it('resume_sets_coachSince_first_time: coachSince가 없으면 now()로 저장하고 그 앞 세션은 건너뛴다', async () => {
    const t = await setup({ now: at(15) });
    await t.addSession(oneBlock('before', at(10)));
    await t.addSession(oneBlock('after', at(20)));
    await t.queue.resumePending();
    expect((await t.store.getSettings()).coachSince).toBe(at(15));
    await vi.waitFor(async () => expect(await t.notes('after')).toHaveLength(1));
    expect(await t.notes('before')).toHaveLength(0);
  });

  it('releaseModel과 불러오기 사이에 분석이 일을 받으면 불러오지 않고, 다시 쉬면 이어서 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    t.analysis.releaseModel.mockImplementationOnce(async () => {
      t.log.push('releaseModel');
      t.analysis.setIdle(false); // 확인 뒤에 새 세트가 분석에 들어갔다(일하는 중이라 내리지 못함)
    });
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.analysis.releaseModel).toHaveBeenCalledTimes(1));
    t.analysis.emit('other'); // 깨워도 idle이 아니면 다시 기다린다
    await new Promise((r) => setTimeout(r, 0));
    expect(t.engine.load).not.toHaveBeenCalled();
    expect(await t.notes()).toHaveLength(0);
    t.analysis.setIdle(true);
    t.analysis.emit('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]!.source).toBe('llm');
    expect(t.log).toEqual(['releaseModel', 'releaseModel', 'load', 'generateRaw', 'save:0', 'unload']);
  });

  it('세트 진행 중(busy)인 동안 불러오기·생성을 하지 않는다(실제 분석 대기열)', async () => {
    const storage = createMemoryStorage();
    const store = createMemoryMediaStore();
    const analysis = createAnalysisQueue({
      store,
      storage,
      model: async () => ({ estimate: async () => [], dispose() {}, backend: 'wasm' as const }),
      reader: { open: async () => { throw new Error('unused'); } },
      now: () => 0,
    });
    const log: string[] = [];
    const answers = new Map<string, string>();
    const engine = fakeEngine(log, async (p) => ({ text: answers.get(p) ?? '?', timings: TIMINGS }));
    const queue = createCoachQueue({ storage, store, analysis, engine: () => engine, now: () => 1, recheckMs: 5 });
    queues.push(queue);
    try {
      await storage.saveSession(oneBlock());
      const f = await factsFor(storage, 's1', 0);
      answers.set(promptOf(f), renderTemplate(f));
      analysis.setBusy(true);
      const listSessions = vi.spyOn(storage, 'listSessions');
      await queue.ensure('s1');
      await new Promise((r) => setTimeout(r, 30)); // 재확인(5ms)이 여러 번 돌 시간
      expect(engine.load).not.toHaveBeenCalled();
      expect(engine.generateRaw).not.toHaveBeenCalled();
      expect(listSessions).not.toHaveBeenCalled();
      analysis.setBusy(false);
      await vi.waitFor(async () => expect(await store.listCoachNotes('s1')).toHaveLength(1));
      expect(engine.generateRaw).toHaveBeenCalledTimes(1);
    } finally {
      analysis.dispose();
    }
  });

  it('입력 만들기가 실패하면 빈 말을 factsError로 저장한다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    vi.spyOn(t.store, 'listAnalyses').mockRejectedValue(new Error('db broken'));
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ key: 's1/0', text: '', source: 'template', reasons: ['factsError'], model: null });
    expect(t.engine.generateRaw).not.toHaveBeenCalled();
  });

  it('dispose 뒤에는 저장하지 않는다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    t.analysis.setIdle(false);
    await t.queue.ensure('s1');
    t.queue.dispose();
    t.analysis.setIdle(true);
    t.analysis.emit('s1');
    await t.queue.ensure('s1');
    expect(await t.notes()).toHaveLength(0);
    expect(t.engine.load).not.toHaveBeenCalled();
  });

  it('hold_blocks_pose_load_until_unload: 코치가 불러오는 중에 분석 일이 들어오면, 자세 모델은 코치 모델을 내린 뒤에 불러온다(실제 분석 대기열)', async () => {
    const storage = createMemoryStorage();
    const store = createMemoryMediaStore();
    const log: string[] = [];
    const analysis = createAnalysisQueue({
      store,
      storage,
      model: async () => {
        log.push('poseLoad');
        return { estimate: async () => [], dispose() {}, backend: 'wasm' as const };
      },
      reader: { open: async () => ({ durationMs: 100, width: 1, height: 1, frameAt: async () => ({}) as CanvasImageSource, close() {} }) },
      now: () => 0,
    });
    let openGate!: () => void;
    const gate = new Promise<void>((r) => (openGate = r));
    const engine = fakeEngine(log, async () => ({ text: '?', timings: TIMINGS }));
    engine.load.mockImplementationOnce(async () => {
      log.push('load');
      await gate; // 약 4초 걸리는 불러오기
    });
    const queue = createCoachQueue({ storage, store, analysis, engine: () => engine, now: () => 1, recheckMs: 5 });
    queues.push(queue);
    try {
      const rep = { index: 1, startT: 200, bottomT: 1000, endT: 1800 };
      await storage.saveSession(session('s1', at(10), [setLog(0, 0, { reps: [rep] }), setLog(0, 1, { reps: [rep] })]));
      // 앞 세트는 분석이 끝났고, 마지막 세트 영상은 아직 저장 중이다(키 없음)
      await store.putVideo(video('s1', 0, 0));
      await store.putAnalysis(doneAnalysis('s1', 0, 0));
      await queue.ensure('s1');
      await vi.waitFor(() => expect(log).toContain('load'));
      // 불러오는 사이 마지막 세트 영상이 저장되고 분석 대기열에 들어간다
      await store.putVideo(video('s1', 0, 1));
      analysis.enqueue(setKey('s1', 0, 1));
      expect(analysis.isIdle()).toBe(false);
      await new Promise((r) => setTimeout(r, 20));
      expect(log).not.toContain('poseLoad');
      openGate();
      await vi.waitFor(async () => expect(await store.getAnalysis(setKey('s1', 0, 1))).not.toBeNull());
      // 이미 시작한 블록은 마치고, 내린 뒤에 자세 모델을 불러온다
      expect(log.slice(0, 4)).toEqual(['load', 'generateRaw', 'unload', 'poseLoad']);
    } finally {
      queue.dispose();
      analysis.dispose();
    }
  });

  it('analysis_saved_refreshes_note: 분석이 저장되면 그 세션의 저장된 말을 새 factsKey로 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const first = (await t.notes())[0]!;
    // 마지막 세트 분석이 늦게 저장된다
    const cr = { id: 'depth', tier: 'judge' as const, value: null, hit: true, hitIndexes: [1], judged: 5, total: 5, skipped: null };
    await t.store.putVideo(video('s1', 0, 0));
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 0), judgement: { exercise: 'squat', view: 'side', checks: [cr] } });
    t.analysis.emit('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]!.factsKey).not.toBe(first.factsKey));
    expect(await t.notes()).toHaveLength(1);
    // 말이 없는 세션은 분석 알림만으로 새로 만들지 않는다
    await t.addSession(oneBlock('s2', at(11)));
    t.analysis.emit('s2');
    await new Promise((r) => setTimeout(r, 20));
    expect(await t.notes('s2')).toHaveLength(0);
  });

  it('hold_released_on_error: 잠금은 코치 모델이 오른 동안 잡혀 있고, 예외·불러오기 실패·dispose에도 풀린다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // 정상: 생성하는 동안 잡혀 있고 내린 뒤 풀린다
    let heldDuringGen = -1;
    let t!: Awaited<ReturnType<typeof setup>>;
    t = await setup({
      gen: async () => {
        heldDuringGen = t.analysis.holds();
        return { text: '?', timings: TIMINGS };
      },
    });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.log.at(-1)).toBe('unload'));
    expect(heldDuringGen).toBe(1);
    expect(t.analysis.holds()).toBe(0);

    // releaseModel이 예외를 던진다
    const a = await setup();
    a.analysis.releaseModel.mockRejectedValueOnce(new Error('release boom'));
    await a.addSession(oneBlock());
    await a.queue.ensure('s1');
    await vi.waitFor(() => expect(a.analysis.releaseModel).toHaveBeenCalled());
    await vi.waitFor(() => expect(a.analysis.holds()).toBe(0));

    // 불러오기 실패
    const b = await setup({ loadFails: true });
    await b.addSession(oneBlock());
    await b.queue.ensure('s1');
    await vi.waitFor(async () => expect(await b.notes()).toHaveLength(1));
    expect(b.analysis.holds()).toBe(0);

    // 내리기가 예외를 던져도 풀린다
    const c = await setup();
    c.engine.unload.mockRejectedValueOnce(new Error('unload boom'));
    await c.addSession(oneBlock());
    await c.queue.ensure('s1');
    await vi.waitFor(() => expect(c.engine.unload).toHaveBeenCalled());
    await vi.waitFor(() => expect(c.analysis.holds()).toBe(0));

    // 불러오는 중에 dispose
    let openGate!: () => void;
    const gate = new Promise<void>((r) => (openGate = r));
    const d = await setup();
    d.engine.load.mockImplementationOnce(async () => {
      await gate;
    });
    await d.addSession(oneBlock());
    await d.queue.ensure('s1');
    await vi.waitFor(() => expect(d.engine.load).toHaveBeenCalled());
    expect(d.analysis.holds()).toBe(1);
    d.queue.dispose();
    expect(d.analysis.holds()).toBe(1); // dispose 자체는 동기로 잠금을 풀지 않는다(시간 초과 처리가 곧바로 이어서 푼다)
    openGate();
    await vi.waitFor(() => expect(d.analysis.holds()).toBe(0));
    expect(d.engine.unload).toHaveBeenCalled();
  });
});

/** 같은 저장소·엔진으로 새 대기열을 만든다(= 다음 앱 실행) */
function nextRun(t: Awaited<ReturnType<typeof setup>>, timeoutMs?: number): CoachQueue {
  const q = createCoachQueue({ storage: t.storage, store: t.store, analysis: t.analysis.queue, engine: () => t.engine, now: () => 7777, timeoutMs, recheckMs: 60_000 });
  queues.push(q);
  return q;
}

describe('createCoachQueue 최종 검토 수정(I2·M1·M2·M3)', () => {
  it('I2 note_key_has_model_and_rules: 모델 파일이나 검사 규칙 판이 바뀌면 열쇠가 달라져 저장된 말을 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    expect(noteKey(f)).toBe(noteKey(f, { model: COACH_MODEL_FILE, rules: COACH_RULES_VERSION }));
    expect(noteKey(f, { model: 'lora_other.gguf' })).not.toBe(noteKey(f));
    expect(noteKey(f, { rules: COACH_RULES_VERSION + 1 })).not.toBe(noteKey(f));
    // 옛 모델 답이 검사에 걸려 저장된 템플릿: facts가 같아도 모델이 바뀌었으니 다시 만든다
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f, { model: 'lora_old.gguf' }), text: renderTemplate(f), source: 'template', reasons: ['badEnding'], model: null, createdAt: 1 });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'llm', factsKey: noteKey(f) }));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
  });

  it('I2 version_change_keeps_note_while_regenerating: facts가 같고 모델·규칙 판만 다르면 저장된 말을 지우지 않고 대기열에만 넣어 새 말이 덮어쓴다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f, { model: 'lora_old.gguf', rules: 0 }), text: '옛 말', source: 'llm', reasons: [], model: 'lora_old.gguf', createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    let during: string[] = [];
    t.engine.load.mockImplementationOnce(async () => {
      t.log.push('load');
      during = (await t.notes()).map((n) => n.text);
    });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'llm', factsKey: noteKey(f) }));
    expect(during).toEqual(['옛 말']);
    expect(del).not.toHaveBeenCalled();
  });

  it('I2 old_key_without_version_kept: 판 번호가 없던 옛 열쇠(facts 같음)도 지우지 않고 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    const { 모델: _m, 규칙판: _r, ...old } = JSON.parse(noteKey(f)) as Record<string, unknown>;
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: JSON.stringify(old), text: '옛 말', source: 'llm', reasons: [], model: 'lora_old.gguf', createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.factsKey).toBe(noteKey(f)));
    expect(del).not.toHaveBeenCalled();
  });

  it('facts가 바뀐 말은 지금처럼 지우고 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey({ ...f, 결론: '옛 결론입니다' }), text: '옛 말', source: 'llm', reasons: [], model: null, createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.factsKey).toBe(noteKey(f)));
    expect(del).toHaveBeenCalledWith('s1/0');
  });

  it('M1 load_timeout_note_kept_while_retrying: loadTimeout 템플릿은 지우지 않고 대기열에만 넣어, 다시 만드는 동안에도 보이고 새 말이 덮어쓴다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f), text: '템플릿', source: 'template', reasons: ['loadTimeout'], model: null, createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    let during: string[][] = [];
    t.engine.load.mockImplementationOnce(async () => {
      t.log.push('load');
      during = (await t.notes()).map((n) => n.reasons);
    });
    await t.queue.resumePending();
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'llm', reasons: [] }));
    expect(during).toEqual([['loadTimeout']]);
    expect(del).not.toHaveBeenCalled();
  });

  it('M1 load_timeout_note_retry_limit: loadTimeout 템플릿을 이미 2번 다시 시도했으면 더 부르지 않는다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f), text: '템플릿', source: 'template', reasons: ['loadTimeout'], model: null, createdAt: 1, retries: 2 });
    await t.queue.resumePending();
    await t.queue.ensure('s1');
    expect(t.engine.fileExists).not.toHaveBeenCalled();
    expect(t.engine.load).not.toHaveBeenCalled();
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['loadTimeout'], retries: 2 });
  });

  it('M2 gen_timeout_note_retried_once: 생성 timeout 템플릿은 다음 실행에서 한 번만 다시 시도하고, 같은 실행 안에서는 다시 부르지 않는다', async () => {
    const t = await setup({ gen: () => new Promise(() => {}), timeoutMs: 10 });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['timeout'] }));
    expect((await t.notes())[0]!.retries ?? 0).toBe(0);
    await t.queue.ensure('s1'); // 같은 실행: 다시 부르지 않는다
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);

    const run2 = nextRun(t, 10);
    await run2.resumePending();
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['timeout'], retries: 1 }));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(2);
    await run2.ensure('s1');

    const run3 = nextRun(t, 10);
    await run3.resumePending();
    await run3.ensure('s1');
    await new Promise((r) => setTimeout(r, 30));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(2);
  });

  it('M2 gen_error_note_retried_next_run: 생성 error 템플릿은 다음 실행에서 다시 만들어 llm 말이 된다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f), text: '템플릿', source: 'template', reasons: ['error'], model: null, createdAt: 1 });
    await t.queue.resumePending();
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'llm', reasons: [] }));
    expect((await t.notes())[0]!.retries).toBeUndefined();
  });

  it('M3 check_error_saves_template: checkAnswer가 예외를 던지면 checkError로 템플릿을 저장한다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    checkThrows.on = true;
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['checkError'], text: renderTemplate(f) });
  });
});

describe('createCoachQueue 나누기 전 고정(Task 11)', () => {
  it('dispose_during_generation: 생성 중에 dispose하면 바로 내리고 잠금을 풀며, 늦게 끝난 답은 저장하지 않는다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let openGate!: () => void;
    const gate = new Promise<void>((r) => (openGate = r));
    const t = await setup({
      gen: async () => {
        await gate;
        return { text: '?', timings: TIMINGS };
      },
    });
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.engine.generateRaw).toHaveBeenCalledTimes(1));
    expect(t.analysis.holds()).toBe(1);
    t.queue.dispose();
    // dispose의 내리기는 동기로 엔진을 부르고(dispose 뒤라 기다리지 않는다) 잠금을 바로 푼다
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(0);
    openGate();
    await new Promise((r) => setTimeout(r, 20));
    expect(await t.notes()).toHaveLength(0);
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.log).toEqual(['releaseModel', 'load', 'generateRaw', 'unload']);
    expect(t.analysis.holds()).toBe(0);
  });

  it('enqueue_while_pumping: 만드는 중에 다른 세션 블록이 들어오면 pump를 겹쳐 돌리지 않고, 모델을 내리지 않은 채 이어서 만든다', async () => {
    let openGate!: () => void;
    const gate = new Promise<void>((r) => (openGate = r));
    const answers = new Map<string, string>();
    let first = true;
    const t = await setup({
      gen: async (p) => {
        if (first) {
          first = false;
          await gate;
        }
        return { text: answers.get(p) ?? '?', timings: TIMINGS };
      },
    });
    await t.storage.saveSession(oneBlock('s1', at(10)));
    await t.storage.saveSession(oneBlock('s2', at(11)));
    for (const id of ['s1', 's2']) {
      const f = await factsFor(t.storage, id, 0);
      answers.set(promptOf(f), renderTemplate(f));
    }
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.engine.generateRaw).toHaveBeenCalledTimes(1));
    await t.queue.ensure('s2');
    expect(seen).toEqual(['s1', 's2']);
    await new Promise((r) => setTimeout(r, 10));
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
    openGate();
    await vi.waitFor(async () => expect(await t.notes('s2')).toHaveLength(1));
    await vi.waitFor(() => expect(t.log.at(-1)).toBe('unload'));
    expect(t.log).toEqual(['releaseModel', 'load', 'generateRaw', 'save:0', 'generateRaw', 'save:0', 'unload']);
    expect((await t.notes('s1'))[0]!.source).toBe('llm');
    expect((await t.notes('s2'))[0]!.source).toBe('llm');
    expect(seen).toEqual(['s1', 's2', 's1', 's2']);
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(0);
  });

  it('retry_twice_in_a_row: releaseModel 뒤 분석이 일을 받아 retry가 연달아 두 번 나와도, 잠금을 매번 풀고 세 번째에 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const busyAfterRelease = async () => {
      t.log.push('releaseModel');
      t.analysis.setIdle(false);
    };
    t.analysis.releaseModel.mockImplementationOnce(busyAfterRelease).mockImplementationOnce(busyAfterRelease);
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(t.analysis.releaseModel).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(t.analysis.holds()).toBe(0));
    expect(t.engine.load).not.toHaveBeenCalled();
    t.analysis.setIdle(true);
    await vi.waitFor(() => {
      t.analysis.emit('s1');
      expect(t.analysis.releaseModel).toHaveBeenCalledTimes(2);
    });
    await vi.waitFor(() => expect(t.analysis.holds()).toBe(0));
    expect(t.engine.load).not.toHaveBeenCalled();
    t.analysis.setIdle(true);
    await vi.waitFor(async () => {
      t.analysis.emit('s1');
      expect(await t.notes()).toHaveLength(1);
    });
    await vi.waitFor(() => expect(t.log.at(-1)).toBe('unload'));
    expect((await t.notes())[0]!.source).toBe('llm');
    expect(t.log).toEqual(['releaseModel', 'releaseModel', 'releaseModel', 'load', 'generateRaw', 'save:0', 'unload']);
    expect(seen).toEqual(['s1', 's1']);
    expect(t.analysis.holds()).toBe(0);
  });
});

describe('createCoachQueue 시간 상한(가짜 시계)', () => {
  /** 가짜 시계에서 약속 사슬이 끝까지 돌게 한다 */
  const flush = async () => {
    for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(0);
  };
  /** 시험이 끝날 때 남아도 되는 타이머 수(기본 0). 지금 동작상 남는 시험만 바꾼다 */
  let leftTimers = 0;
  afterEach(async () => {
    const expected = leftTimers;
    leftTimers = 0;
    if (!vi.isFakeTimers()) return;
    for (const q of queues) q.dispose();
    queues = [];
    await flush();
    expect(vi.getTimerCount()).toBe(expected);
  });
  /** ms만큼 시계를 돌리고 약속 사슬을 비운다 */
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await flush();
  };
  /** 늦게 끝나는 불러오기: 부를 때마다 lateMs 뒤에 성공한다(null이면 영영 끝나지 않는다) */
  const slowLoad = (t: Awaited<ReturnType<typeof setup>>, lateMs: number | null) =>
    t.engine.load.mockImplementation(async () => {
      t.log.push('load');
      await new Promise<void>((r) => {
        if (lateMs !== null) setTimeout(r, lateMs);
      });
    });
  const judged = { id: 'depth', tier: 'judge' as const, value: null, hit: true, hitIndexes: [1], judged: 5, total: 5, skipped: null };

  it('load_timeout_releases_hold_then_retries: 불러오기가 30초를 넘기면 잠금을 풀고 저장하지 않으며, 늦게 성공하면 바로 내리고, 1분 뒤 다시 불러와 llm 말을 저장한다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock());
    let finishLoad!: () => void;
    t.engine.load.mockImplementationOnce(() => {
      t.log.push('load');
      return new Promise<void>((r) => (finishLoad = r));
    });
    await t.queue.ensure('s1');
    await flush();
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(1);
    await advance(29_999);
    expect(t.analysis.holds()).toBe(1);
    await advance(1); // 30초: 시간 초과
    expect(t.analysis.holds()).toBe(0);
    expect(await t.notes()).toHaveLength(0);
    expect(t.engine.unload).not.toHaveBeenCalled();
    await advance(10_000); // 40초에 늦게 성공한다
    finishLoad();
    await flush();
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(await t.notes()).toHaveLength(0);
    await advance(49_999); // 시간 초과 뒤 1분이 되기 직전
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    const [n] = await t.notes();
    expect(n).toMatchObject({ source: 'llm', reasons: [] });
    expect(t.log).toEqual(['releaseModel', 'load', 'unload', 'releaseModel', 'load', 'generateRaw', 'save:0', 'unload']);
    expect(t.analysis.holds()).toBe(0);
  });

  it('load_timeout_three_times_saves_template: 첫 시도와 재시도 3번(1분·2분·4분 뒤)을 모두 넘기면 load는 4번이고 loadTimeout 템플릿을 저장한다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(twoBlocks());
    slowLoad(t, 40_000);
    await t.queue.ensure('s1');
    await flush();
    expect(t.engine.load).toHaveBeenCalledTimes(1); // 0초
    await advance(89_000);
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    await advance(1_000); // 30초 초과 + 1분 = 90초
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    await advance(149_000);
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    await advance(1_000); // 120초 초과 + 2분 = 240초
    expect(t.engine.load).toHaveBeenCalledTimes(3);
    await advance(269_000);
    expect(t.engine.load).toHaveBeenCalledTimes(3);
    await advance(1_000); // 270초 초과 + 4분 = 510초
    expect(t.engine.load).toHaveBeenCalledTimes(4);
    expect(await t.notes()).toHaveLength(0);
    await advance(30_000); // 540초: 네 번째(재시도 세 번째) 초과
    const notes = await t.notes();
    // 불러오기 기회를 다 썼으므로 남은 블록도 다시 불러오지 않고 템플릿으로
    expect(notes.map((n) => [n.exerciseIndex, n.source, n.reasons])).toEqual([
      [0, 'template', ['loadTimeout']],
      [1, 'template', ['loadTimeout']],
    ]);
    expect(t.engine.load).toHaveBeenCalledTimes(4);
    expect(t.engine.generateRaw).not.toHaveBeenCalled();
    await advance(20_000); // 늦게 끝난 네 번째 불러오기도 내린다
    expect(t.engine.unload).toHaveBeenCalledTimes(4);
    expect(t.analysis.holds()).toBe(0);
  });

  it('no_reload_while_stalled: 앞 불러오기 약속이 끝나기 전에는 재시도 때가 와도 load를 다시 부르지 않는다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock());
    slowLoad(t, null);
    await t.queue.ensure('s1');
    await advance(30_000);
    expect(t.analysis.holds()).toBe(0);
    await advance(60_000); // 첫 재시도 때(90초): 앞 약속이 안 끝나 기회만 쓴다
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(await t.notes()).toHaveLength(0);
    await advance(120_000); // 두 번째 재시도 때(210초)
    expect(await t.notes()).toHaveLength(0);
    await advance(239_000);
    expect(await t.notes()).toHaveLength(0);
    await advance(1_000); // 세 번째 재시도 때(450초): 기회를 다 써서 템플릿
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(t.engine.unload).not.toHaveBeenCalled(); // 멈춘 불러오기 뒤에 줄 세우지 않는다
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['loadTimeout'] });
  });

  it('late_load_failure_retries_without_unload: 멈춘 불러오기가 늦게 실패로 끝나면 unload를 부르지 않고, 다음 재시도에서 다시 불러 만든다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock());
    t.engine.load.mockImplementationOnce(async () => {
      t.log.push('load');
      await new Promise<void>((_, reject) => setTimeout(() => reject(new Error('late fail')), 40_000));
    });
    await t.queue.ensure('s1');
    await advance(40_000); // 30초 초과, 40초 늦은 실패
    expect(t.engine.unload).not.toHaveBeenCalled();
    expect(await t.notes()).toHaveLength(0);
    await advance(50_000); // 90초: 재시도
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    expect((await t.notes())[0]).toMatchObject({ source: 'llm', reasons: [] });
    expect(t.log).toEqual(['releaseModel', 'load', 'releaseModel', 'load', 'generateRaw', 'save:0', 'unload']);
  });

  it('dispose_while_waiting_retry_leaves_no_timer: 재시도를 기다리는 중에 dispose하면 남는 타이머가 없다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock());
    slowLoad(t, null); // 영영 끝나지 않아 타이머를 만들지 않는다
    await t.queue.ensure('s1');
    await advance(30_000);
    expect(vi.getTimerCount()).toBeGreaterThan(0); // 재시도 기다림
    t.queue.dispose();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    expect(t.engine.load).toHaveBeenCalledTimes(1);
  });

  it('dispose_during_load_releases_hold: 불러오는 중에 dispose하면 30초 타이머를 지우고, 30초가 지나면 잠금이 풀려 있다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock());
    slowLoad(t, null);
    await t.queue.ensure('s1');
    await flush();
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(1);
    t.queue.dispose();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    await advance(30_000);
    expect(t.analysis.holds()).toBe(0);
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(await t.notes()).toHaveLength(0);
  });

  it('load_timeout_note_retried_next_run: loadTimeout 템플릿이 있는 세션은 다음 실행의 resumePending에서 다시 만들어 llm 말로 바뀌고, 다른 템플릿 이유는 그대로 둔다', async () => {
    const t = await setup();
    await t.addSession(oneBlock('s1', at(10)));
    await t.addSession(oneBlock('s2', at(11)));
    const base = { exerciseIndex: 0, text: '템플릿', source: 'template' as const, model: null, createdAt: 1 };
    await t.store.putCoachNote({ ...base, key: 's1/0', sessionId: 's1', factsKey: noteKey(await factsFor(t.storage, 's1', 0)), reasons: ['loadTimeout'] });
    await t.store.putCoachNote({ ...base, key: 's2/0', sessionId: 's2', factsKey: noteKey(await factsFor(t.storage, 's2', 0)), reasons: ['loadFailed'] });
    await t.queue.resumePending(); // 새 대기열 = 다음 앱 실행
    await vi.waitFor(async () => expect((await t.notes('s1'))[0]).toMatchObject({ source: 'llm', reasons: [] }));
    expect((await t.notes('s2'))[0]).toMatchObject({ source: 'template', reasons: ['loadFailed'] });
    expect(t.engine.load).toHaveBeenCalledTimes(1);
  });

  it('load_timeout_note_not_retried_when_exhausted: 같은 실행에서 재시도 3번까지 다 쓴 뒤에는 ensure를 불러도 load를 다시 부르지 않는다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock());
    slowLoad(t, 40_000);
    await t.queue.ensure('s1');
    await advance(600_000); // 0·90·240·510초에 load, 540초에 네 번째 초과
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['loadTimeout'] });
    expect(t.engine.load).toHaveBeenCalledTimes(4);
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1'); // 기록 화면을 연다
    await advance(600_000);
    expect(seen).toEqual([]);
    expect(t.engine.load).toHaveBeenCalledTimes(4);
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: ['loadTimeout'] });
  });

  it('analysis_wait_limit: 분석이 쉬는데 분석 없는 영상이 3분 넘게 남으면(바쁜 시간은 빼고) 그 영상 없이 만들고, 나중에 분석이 저장되면 말을 다시 만든다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ recheckMs: 1000, clock: () => Date.now() });
    await t.addSession(session('s1', at(10), [setLog(0, 0), setLog(0, 1)]));
    await t.store.putVideo(video('s1', 0, 0));
    await t.store.putVideo(video('s1', 0, 1));
    await t.store.putAnalysis(doneAnalysis('s1', 0, 0)); // 0/1은 분석이 영영 생기지 않는다
    t.analysis.setIdle(false);
    await t.queue.ensure('s1');
    await advance(100_000); // 분석이 바쁜 100초는 세지 않는다
    expect(t.engine.load).not.toHaveBeenCalled();
    t.analysis.setIdle(true);
    await advance(178_000);
    expect(await t.notes()).toHaveLength(0);
    expect(t.engine.load).not.toHaveBeenCalled();
    await advance(5_000); // 쉬면서 기다린 시간이 3분을 넘는다(재확인 1초 단위라 여유를 둔다)
    const first = (await t.notes())[0]!;
    expect(first).toMatchObject({ source: 'llm' });
    // 늦게 분석이 저장되면 이미 있는 onProgress → ensure가 말을 다시 만든다
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 0), judgement: { exercise: 'squat', view: 'side', checks: [judged] } });
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 1), judgement: { exercise: 'squat', view: 'side', checks: [judged] } });
    t.analysis.emit('s1');
    await advance(1_000);
    const notes = await t.notes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.factsKey).not.toBe(first.factsKey);
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(2);
  });
  it('I3 unload_timeout_releases_hold: 내리기가 30초를 넘기면 잠금을 풀고, 그 약속이 끝나기 전에는 load를 다시 부르지 않으며, 끝난 뒤 재시도 때 다시 불러 만든다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock('s1', at(10)));
    let finishUnload!: () => void;
    t.engine.unload.mockImplementationOnce(() => {
      t.log.push('unload');
      return new Promise<void>((r) => (finishUnload = r));
    });
    await t.queue.ensure('s1');
    await flush();
    expect((await t.notes('s1'))[0]).toMatchObject({ source: 'llm' });
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(1);
    await advance(29_999);
    expect(t.analysis.holds()).toBe(1);
    await advance(1); // 30초: 내리기 시간 초과
    expect(t.analysis.holds()).toBe(0);
    // 다음 세션: 멈춘 내리기 뒤에 줄 세우지 않는다
    await t.addSession(oneBlock('s2', at(11)));
    await t.queue.ensure('s2');
    await flush();
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    expect(await t.notes('s2')).toHaveLength(0);
    await advance(10_000);
    finishUnload(); // 40초에 늦게 끝난다
    await flush();
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    await advance(50_000); // 재시도 때(30초 + 1분)
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    expect((await t.notes('s2'))[0]).toMatchObject({ source: 'llm' });
    expect(t.analysis.holds()).toBe(0);
  });

  it('I3 dispose_with_stuck_unload_releases_hold: 생성과 내리기가 모두 멈춘 채 dispose해도 잠금이 풀리고 내리기 타이머를 남기지 않는다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ gen: () => new Promise(() => {}), clock: () => Date.now() });
    await t.addSession(oneBlock());
    t.engine.unload.mockImplementation(() => new Promise<void>(() => {}));
    await t.queue.ensure('s1');
    await flush();
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(1);
    const before = vi.getTimerCount();
    t.queue.dispose();
    await flush();
    expect(t.analysis.holds()).toBe(0);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(before);
    // 지금 동작: dispose는 생성 시간 한도(60초) 타이머를 지우지 않는다. 멈춘 생성이 끝나지 않으면 그 타이머 하나가 남는다
    // dispose가 생성 시간 한도 타이머를 지우지 않음 — 버그 후보, 코드 정리 3단계 장부에 기록, 고치지 않음
    leftTimers = 1;
  });

  it('stalled_unload_then_stalled_load: 멈춘 내리기가 끝난 뒤 다시 부른 불러오기도 멈추면, 멈춘 약속을 새로 지켜보며 기회를 다 쓰고 템플릿을 저장한다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ clock: () => Date.now() });
    await t.addSession(oneBlock('s1', at(10)));
    let finishUnload!: () => void;
    t.engine.unload.mockImplementationOnce(() => {
      t.log.push('unload');
      return new Promise<void>((r) => (finishUnload = r));
    });
    await t.queue.ensure('s1');
    await flush();
    expect((await t.notes('s1'))[0]).toMatchObject({ source: 'llm' });
    await advance(30_000); // 30초: 내리기 시간 초과
    expect(t.analysis.holds()).toBe(0);
    slowLoad(t, null); // 이제부터 불러오기는 영영 끝나지 않는다
    await t.addSession(oneBlock('s2', at(11)));
    await t.queue.ensure('s2'); // 멈춘 내리기 때문에 기회 하나를 쓴다(재시도 90초)
    await flush();
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    await advance(10_000);
    finishUnload(); // 40초에 내리기가 끝난다
    await flush();
    await advance(49_000); // 89초
    expect(t.engine.load).toHaveBeenCalledTimes(1);
    await advance(1_000); // 90초: 다시 불러온다(멈춘다)
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    expect(t.analysis.holds()).toBe(1);
    await advance(30_000); // 120초: 불러오기 시간 초과(재시도 240초)
    expect(t.analysis.holds()).toBe(0);
    await advance(120_000); // 240초: 앞 불러오기가 안 끝나 load 없이 기회만 쓴다(재시도 480초)
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    await advance(239_000); // 479초
    expect(await t.notes('s2')).toHaveLength(0);
    await advance(1_000); // 480초: 기회를 다 써서 템플릿
    expect((await t.notes('s2'))[0]).toMatchObject({ source: 'template', reasons: ['loadTimeout'] });
    expect(t.engine.load).toHaveBeenCalledTimes(2);
    expect(t.engine.unload).toHaveBeenCalledTimes(1);
    expect(t.engine.generateRaw).toHaveBeenCalledTimes(1);
    expect(t.analysis.holds()).toBe(0);
  });

  it('dispose_while_waiting_missing_analysis: 분석 없는 영상을 기다리며 자는 중에 dispose하면 타이머가 남지 않고 만들지 않는다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ recheckMs: 1000, clock: () => Date.now() });
    await t.addSession(oneBlock());
    await t.store.putVideo(video('s1', 0, 0)); // 분석이 영영 생기지 않는다
    await t.queue.ensure('s1');
    await advance(5_000);
    expect(vi.getTimerCount()).toBe(1); // 재확인 nap 하나
    t.queue.dispose();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    await advance(200_000); // 기다림 한도(3분)를 넘겨도 만들지 않는다
    expect(await t.notes()).toHaveLength(0);
    expect(t.engine.fileExists).not.toHaveBeenCalled();
    expect(t.engine.load).not.toHaveBeenCalled();
  });

  it('hidden_during_load_retry_wait: 불러오기 재시도를 기다리는 중에 화면이 숨으면, 재시도 때가 지나도 숨은 동안은 불러오지 않고 다시 보이면 불러온다', async () => {
    let vis: DocumentVisibilityState = 'visible';
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis });
    try {
      vi.useFakeTimers();
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const t = await setup({ clock: () => Date.now() });
      await t.addSession(oneBlock());
      let finishLoad!: () => void;
      t.engine.load.mockImplementationOnce(() => {
        t.log.push('load');
        return new Promise<void>((r) => (finishLoad = r));
      });
      await t.queue.ensure('s1');
      await advance(30_000); // 30초: 시간 초과(재시도 90초)
      expect(t.analysis.holds()).toBe(0);
      await advance(10_000);
      finishLoad(); // 40초에 늦게 성공해 바로 내린다
      await flush();
      expect(t.engine.unload).toHaveBeenCalledTimes(1);
      await advance(10_000); // 50초: 화면이 숨는다
      vis = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      await flush();
      await advance(40_000); // 90초: 재시도 때
      expect(t.engine.load).toHaveBeenCalledTimes(1);
      await advance(110_000); // 200초: 숨은 동안은 그대로
      expect(t.engine.load).toHaveBeenCalledTimes(1);
      expect(t.analysis.releaseModel).toHaveBeenCalledTimes(1);
      vis = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      await flush();
      expect(t.engine.load).toHaveBeenCalledTimes(2);
      expect((await t.notes())[0]).toMatchObject({ source: 'llm', reasons: [] });
      expect(t.log).toEqual(['releaseModel', 'load', 'unload', 'releaseModel', 'load', 'generateRaw', 'save:0', 'unload']);
      expect(t.analysis.holds()).toBe(0);
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
      if (desc) Object.defineProperty(Document.prototype, 'visibilityState', desc);
    }
  });

  it('sleep_waiters_cleaned: 타이머로 끝난 nap은 대기자에서 빠져, 여러 번 잔 뒤 깨워도 지금 자는 하나만 깨운다', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = await setup({ recheckMs: 1000, clock: () => Date.now() });
    await t.addSession(oneBlock());
    t.analysis.setIdle(false);
    await t.queue.ensure('s1');
    await advance(100_000); // 재확인 nap이 100번쯤 타이머로 끝난다
    expect(vi.getTimerCount()).toBe(1);
    const ct = vi.spyOn(globalThis, 'clearTimeout');
    try {
      t.analysis.emit('other'); // wake: 대기자마다 done이 clearTimeout을 한 번 부른다
      expect(ct).toHaveBeenCalledTimes(1);
    } finally {
      ct.mockRestore();
    }
    await flush();
    expect(vi.getTimerCount()).toBe(1); // 다시 nap 하나
    expect(t.engine.load).not.toHaveBeenCalled();
  });
});

