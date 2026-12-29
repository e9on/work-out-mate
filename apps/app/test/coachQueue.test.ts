import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCoachFacts, factsKey, renderTemplate, type CoachFacts, type SetLog, type WorkoutSession } from '@wom/core';
import { COACH_RULES_VERSION } from '../src/coach/coachModel';
import { createCoachQueue, noteKey, type CoachQueue } from '../src/coach/coachQueue';
import { findLastSummary, summarizeExercise } from '../src/coach/summarize';
import type { AnalysisQueue } from '../src/form/analysisQueue';
import { setKey, type SetAnalysis, type SetVideo } from '../src/form/types';
import type { Storage } from '../src/ports/storage';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { makeSession, makeSetLog } from './fixtures';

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

function fakeAnalysis() {
  const listeners = new Set<(id: string) => void>();
  let idle = true;
  const queue: AnalysisQueue = {
    enqueue() {},
    async resumePending() {},
    setBusy() {},
    onProgress(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    isIdle: () => idle,
    async releaseModel() {},
    hold: () => () => {},
    dispose() {},
  };
  return {
    queue,
    setIdle(v: boolean) {
      idle = v;
    },
    emit(id: string) {
      for (const cb of [...listeners]) cb(id);
    },
  };
}

let queues: CoachQueue[] = [];
afterEach(() => {
  for (const q of queues) q.dispose();
  queues = [];
  vi.useRealTimers();
});

async function setup(opts: { recheckMs?: number; now?: number; clock?: () => number } = {}) {
  /** 말을 저장할 때마다 'save:블록번호' */
  const log: string[] = [];
  const storage = createMemoryStorage();
  const store = createMemoryMediaStore();
  const putCoachNote = store.putCoachNote.bind(store);
  store.putCoachNote = async (n) => {
    log.push(`save:${n.exerciseIndex}`);
    await putCoachNote(n);
  };
  const analysis = fakeAnalysis();
  const queue = createCoachQueue({
    storage,
    store,
    analysis: analysis.queue,
    now: opts.clock ?? (() => opts.now ?? 7777),
    recheckMs: opts.recheckMs ?? 60_000,
  });
  queues.push(queue);
  const addSession = (s: WorkoutSession) => storage.saveSession(s);
  const notes = (sessionId = 's1') => store.listCoachNotes(sessionId);
  return { log, storage, store, analysis, queue, addSession, notes };
}

/** 저장을 시작한 세션 id를 적고, 첫 저장은 open()을 부를 때까지 붙잡는다(만드는 중인 블록을 흉내) */
function gateFirstSave(t: Awaited<ReturnType<typeof setup>>) {
  const calls: string[] = [];
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  const put = t.store.putCoachNote.bind(t.store);
  t.store.putCoachNote = async (n) => {
    calls.push(n.sessionId);
    if (calls.length === 1) await gate;
    await put(n);
  };
  return { calls, open };
}

/** 새 말을 저장하기 직전에 저장돼 있던 말들을 적는다 */
function textsBeforeSave(t: Awaited<ReturnType<typeof setup>>) {
  const seen: string[][] = [];
  const put = t.store.putCoachNote.bind(t.store);
  t.store.putCoachNote = async (n) => {
    seen.push((await t.notes(n.sessionId)).map((x) => x.text));
    await put(n);
  };
  return seen;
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
  it('newest_session_first: 밀린 옛 세션 말을 만드는 중에 막 끝난 세션이 들어오면, 남은 옛 세션보다 먼저 만든다', async () => {
    const t = await setup();
    const { calls, open } = gateFirstSave(t);
    for (const [id, day] of [['old3', 12], ['old2', 11], ['old1', 10], ['new', 20]] as const) await t.addSession(oneBlock(id, at(day)));
    // 앱을 켤 때처럼 최근 것부터 넣는다: old3은 만드는 중, old2·old1은 기다리는 중
    await t.queue.ensure('old3');
    await vi.waitFor(() => expect(calls).toEqual(['old3']));
    await t.queue.ensure('old2');
    await t.queue.ensure('old1');
    await t.queue.ensure('new');
    open();
    await vi.waitFor(async () => expect(await t.notes('old1')).toHaveLength(1));
    expect(calls).toEqual(['old3', 'new', 'old2', 'old1']);
  });

  it('newest_while_waiting: 앞 블록이 분석을 기다리는 동안 더 새 세션이 들어오면 그 세션을 먼저 만들고 앞 블록도 빠뜨리지 않는다', async () => {
    const t = await setup();
    const { calls, open } = gateFirstSave(t);
    open();
    await t.addSession(oneBlock('old', at(10)));
    await t.addSession(oneBlock('new', at(20)));
    t.analysis.setIdle(false);
    await t.queue.ensure('old');
    await new Promise((r) => setTimeout(r, 10));
    await t.queue.ensure('new');
    t.analysis.setIdle(true);
    t.analysis.emit('new');
    await vi.waitFor(async () => expect(await t.notes('old')).toHaveLength(1));
    expect(calls).toEqual(['new', 'old']);
    expect(await t.notes('new')).toHaveLength(1);
  });

  it('template_saved: 블록 말은 문장 틀로 저장한다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const facts = await factsFor(t.storage, 's1', 0);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const [n] = await t.notes();
    expect(n).toMatchObject({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, source: 'template', model: null, reasons: [], factsKey: noteKey(facts), createdAt: 7777 });
    expect(n!.text).toBe(renderTemplate(facts));
  });

  it('모르는 운동 id 블록도 템플릿(reasons 없음)', async () => {
    const t = await setup();
    await t.addSession(session('s1', at(10), [setLog(0, 0, { exercise: 'notAnExercise' as never })]));
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ source: 'template', reasons: [] });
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
    await new Promise((r) => setTimeout(r, 20));
    expect(await t.notes()).toHaveLength(0);
    t.analysis.setIdle(true); // onProgress 없이 idle이 된다(분석 pump finally)
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
  });

  it('stale_facts_regenerates: factsKey가 다르면 지우고 다시 만들고, 같으면 다시 만들지 않는다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: 'old', text: '옛 말', source: 'template', reasons: [], model: null, createdAt: 1 });
    const facts = await factsFor(t.storage, 's1', 0);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.text).toBe(renderTemplate(facts)));
    expect(t.log).toEqual(['save:0', 'save:0']); // 심은 옛 말 + 새 말
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    expect(seen).toEqual([]); // enqueue는 notify를 동기로 부르므로 넣었다면 여기서 보인다
    expect(t.log).toEqual(['save:0', 'save:0']);
    expect(await t.notes()).toHaveLength(1);
  });

  it('rule_change_regenerates: 기록이 같아도 결론이 달라졌으면(규칙 바뀜) 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    const first = (await t.notes())[0]!;
    const facts = JSON.parse(first.factsKey) as CoachFacts;
    // 옛 규칙이 만든 말: 기록(core factsKey)은 같고 결론만 다르다
    const old = noteKey({ ...facts, 결론: '지난번과 비슷하게 운동했습니다. 다음 운동도 같은 자세와 속도를 지키십시오' });
    expect(factsKey(JSON.parse(old) as CoachFacts)).toBe(factsKey(facts));
    await t.store.putCoachNote({ ...first, factsKey: old, text: '옛 말' });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.factsKey).toBe(first.factsKey));
    expect((await t.notes())[0]!.text).toBe(first.text);
    expect(t.log).toEqual(['save:0', 'save:0', 'save:0']); // 첫 말 + 심은 옛 말 + 다시 만든 말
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
    expect(t.log).toEqual(['save:0', 'save:1']);
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    expect(seen).toEqual([]);
    expect(t.log).toEqual(['save:0', 'save:1']);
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
      await new Promise((r) => setTimeout(r, 20));
      expect(await t.notes()).toHaveLength(0);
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
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('old');
    expect(seen).toEqual([]);
    expect(await t.notes('old')).toHaveLength(0);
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
    expect(t.log).toEqual(['save:0']);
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

  it('입력 만들기가 실패하면 빈 말을 factsError로 저장한다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    vi.spyOn(t.store, 'listAnalyses').mockRejectedValue(new Error('db broken'));
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect(await t.notes()).toHaveLength(1));
    expect((await t.notes())[0]).toMatchObject({ key: 's1/0', text: '', source: 'template', reasons: ['factsError'], model: null });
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
    await new Promise((r) => setTimeout(r, 20));
    expect(await t.notes()).toHaveLength(0);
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

  it('enqueue_while_pumping: 만드는 중에 다른 세션 블록이 들어오면 pump를 겹쳐 돌리지 않고 이어서 만든다', async () => {
    const t = await setup();
    const { calls, open } = gateFirstSave(t);
    await t.addSession(oneBlock('s1', at(10)));
    await t.addSession(oneBlock('s2', at(11)));
    const seen: string[] = [];
    t.queue.onProgress((id) => seen.push(id));
    await t.queue.ensure('s1');
    await vi.waitFor(() => expect(calls).toEqual(['s1']));
    await t.queue.ensure('s2');
    expect(seen).toEqual(['s1', 's2']);
    await new Promise((r) => setTimeout(r, 10));
    expect(calls).toEqual(['s1']);
    open();
    await vi.waitFor(async () => expect(await t.notes('s2')).toHaveLength(1));
    expect(calls).toEqual(['s1', 's2']);
    expect(await t.notes('s1')).toHaveLength(1);
    expect(seen).toEqual(['s1', 's2', 's1', 's2']);
  });
});

describe('createCoachQueue 저장된 말 다시 만들기(I2)', () => {
  it('I2 note_key_has_rules: 문장 틀 규칙 판이 바뀌면 열쇠가 달라져 저장된 말을 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    expect(noteKey(f)).toBe(noteKey(f, { rules: COACH_RULES_VERSION }));
    expect(noteKey(f, { rules: COACH_RULES_VERSION + 1 })).not.toBe(noteKey(f));
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f, { rules: COACH_RULES_VERSION - 1 }), text: '옛 말', source: 'template', reasons: [], model: null, createdAt: 1 });
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ factsKey: noteKey(f), text: renderTemplate(f), createdAt: 7777 }));
  });

  it('I2 version_change_keeps_note_while_regenerating: facts가 같고 규칙 판만 다르면 저장된 말을 지우지 않고 대기열에만 넣어 새 말이 덮어쓴다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey(f, { rules: 0 }), text: '옛 말', source: 'template', reasons: [], model: null, createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    const before = textsBeforeSave(t);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ factsKey: noteKey(f), text: renderTemplate(f) }));
    expect(before).toEqual([['옛 말']]);
    expect(del).not.toHaveBeenCalled();
  });

  it('I2 old_key_without_version_kept: 판 번호가 없던 옛 열쇠(facts 같음)도 지우지 않고 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    const { 규칙판: _r, ...old } = JSON.parse(noteKey(f)) as Record<string, unknown>;
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: JSON.stringify(old), text: '옛 말', source: 'llm', reasons: [], model: 'lora_old.gguf', createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.factsKey).toBe(noteKey(f)));
    expect(del).not.toHaveBeenCalled();
  });

  it('I2 old_llm_key_overwritten: 모델 칸이 든 옛 LLM 열쇠는 facts가 같으면 지우지 않고 문장 틀로 덮어쓴다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    const old = JSON.stringify({ ...(JSON.parse(noteKey(f, { rules: 2 })) as Record<string, unknown>), 모델: 'lora_v4-Q4_0.gguf' });
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: old, text: '옛 LLM 말', source: 'llm', reasons: [], model: 'lora_v4-Q4_0.gguf', createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    const before = textsBeforeSave(t);
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]).toMatchObject({ source: 'template', model: null, reasons: [], factsKey: noteKey(f), text: renderTemplate(f) }));
    expect(before).toEqual([['옛 LLM 말']]);
    expect(del).not.toHaveBeenCalled();
  });

  it('facts가 바뀐 말은 지금처럼 지우고 다시 만든다', async () => {
    const t = await setup();
    await t.addSession(oneBlock());
    const f = await factsFor(t.storage, 's1', 0);
    await t.store.putCoachNote({ key: 's1/0', sessionId: 's1', exerciseIndex: 0, factsKey: noteKey({ ...f, 결론: '옛 결론입니다' }), text: '옛 말', source: 'template', reasons: [], model: null, createdAt: 1 });
    const del = vi.spyOn(t.store, 'deleteCoachNote');
    await t.queue.ensure('s1');
    await vi.waitFor(async () => expect((await t.notes())[0]?.factsKey).toBe(noteKey(f)));
    expect(del).toHaveBeenCalledWith('s1/0');
  });
});

describe('createCoachQueue 시간 상한(가짜 시계)', () => {
  /** 가짜 시계에서 약속 사슬이 끝까지 돌게 한다 */
  const flush = async () => {
    for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(0);
  };
  afterEach(async () => {
    if (!vi.isFakeTimers()) return;
    for (const q of queues) q.dispose();
    queues = [];
    await flush();
    expect(vi.getTimerCount()).toBe(0); // 시험이 끝나면 타이머가 남지 않는다
  });
  /** ms만큼 시계를 돌리고 약속 사슬을 비운다 */
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await flush();
  };
  const judged = { id: 'depth', tier: 'judge' as const, value: null, hit: true, hitIndexes: [1], judged: 5, total: 5, skipped: null };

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
    expect(await t.notes()).toHaveLength(0);
    t.analysis.setIdle(true);
    await advance(178_000);
    expect(await t.notes()).toHaveLength(0);
    await advance(5_000); // 쉬면서 기다린 시간이 3분을 넘는다(재확인 1초 단위라 여유를 둔다)
    const first = (await t.notes())[0]!;
    expect(first).toMatchObject({ source: 'template', reasons: [] });
    // 늦게 분석이 저장되면 이미 있는 onProgress → ensure가 말을 다시 만든다
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 0), judgement: { exercise: 'squat', view: 'side', checks: [judged] } });
    await t.store.putAnalysis({ ...doneAnalysis('s1', 0, 1), judgement: { exercise: 'squat', view: 'side', checks: [judged] } });
    t.analysis.emit('s1');
    await advance(1_000);
    const notes = await t.notes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.factsKey).not.toBe(first.factsKey);
    expect(t.log).toEqual(['save:0', 'save:0']);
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
    expect(await t.notes()).toHaveLength(0);
  });
});
