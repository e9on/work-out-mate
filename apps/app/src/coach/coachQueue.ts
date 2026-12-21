import { sessionAnalysisMissing, type AnalysisQueue } from '../form/analysisQueue';
import { updateSettings } from '../form/updateSettings';
import type { LlmEngine } from '../platform/llm';
import type { MediaStore } from '../ports/mediaStore';
import type { Storage } from '../ports/storage';
import { COACH_ANALYSIS_WAIT_MS, COACH_NOTE_RETRIES, COACH_TIMEOUT_MS } from './coachModel';
import { createModelSlot } from './queue/modelSlot';
import { createSpeaker, noteKey, retryReasonOf, type CoachInput } from './queue/speaker';
import { blockKey, createQueueState, loadExhausted, nap, wake, warn, type Block } from './queue/state';

export { noteKey };

type CoachQueueDeps = {
  storage: Storage;
  store: MediaStore;
  analysis: AnalysisQueue;
  engine: () => LlmEngine;
  now: () => number;
  /** 블록 하나의 생성 시간 한도(기본 60000) */
  timeoutMs?: number;
  /**
   * 기다리는 동안 알림 없이도 다시 확인하는 간격(기본 1000).
   * 분석 대기열은 마지막 저장을 알린 뒤 잠깐 동안 isIdle()이 false라서, 알림만 믿으면 깨어날 때를 놓칠 수 있다.
   */
  recheckMs?: number;
};

export type CoachQueue = {
  /** 세션의 블록마다 저장된 말을 확인하고, 없거나 factsKey가 다르면 지우고 대기열에 넣는다 */
  ensure(sessionId: string): Promise<void>;
  /** 앱을 켤 때: coachSince 뒤에 끝난, 세트가 하나 이상 있는 세션마다 ensure */
  resumePending(): Promise<void>;
  /** 블록 말을 저장했거나 대기열에 넣었을 때 세션 id로 부른다 */
  onProgress(cb: (sessionId: string) => void): () => void;
  dispose(): void;
};

/** 브라우저 화면이 숨겨졌나(백그라운드). document가 없으면 false */
const pageHidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/**
 * 열쇠에서 모델·규칙 판을 뺀 facts 부분. 판 번호가 없던 옛 열쇠도 같은 꼴이 된다. 읽을 수 없으면 null.
 * 재검토 Minor: 모델·규칙 판만 바뀐 말은 사실이 틀린 것이 아니므로 지우지 않고 다시 만들어 덮어쓴다
 */
const factsPartOf = (key: string): string | null => {
  try {
    const o = JSON.parse(key) as Record<string, unknown>;
    if (o === null || typeof o !== 'object') return null;
    delete o['모델'];
    delete o['규칙판'];
    return JSON.stringify(o);
  } catch {
    return null;
  }
};

export function createCoachQueue(deps: CoachQueueDeps): CoachQueue {
  const { storage, store, analysis, now } = deps;
  const timeoutMs = deps.timeoutMs ?? COACH_TIMEOUT_MS;
  const recheckMs = deps.recheckMs ?? 1000;

  const state = createQueueState();
  const slot = createModelSlot(state, { engine: deps.engine, analysis, now });
  const listeners = new Set<(sessionId: string) => void>();

  const onVisibility = () => {
    if (!pageHidden()) wake(state);
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  const offAnalysis = analysis.onProgress((sessionId) => {
    wake(state);
    // 분석이 저장되면, 이미 말이 저장된 세션은 입력이 바뀌었는지 다시 본다(마지막 세트 분석 없이 만든 말을 고친다)
    void (async () => {
      if (state.disposed) return;
      if ((await store.listCoachNotes(sessionId)).length > 0) await ensure(sessionId);
    })().catch((e) => warn('분석 뒤 코치 말 다시 확인 실패', e));
  });

  const notify = (sessionId: string): void => {
    for (const cb of [...listeners]) {
      try {
        cb(sessionId);
      } catch (e) {
        warn('코치 진행 알림 실패', e);
      }
    }
  };
  const speaker = createSpeaker(state, slot, { storage, store, analysis, engine: deps.engine, now, timeoutMs, notify });

  /**
   * 화면이 보이고, 분석 대기열이 쉬고, 그 세션의 분석이 빠진 영상이 없을 때까지 기다린다. 기다려야 하면 코치 모델은 먼저 내린다.
   * 분석 없는 영상 때문에 기다린 시간(화면 숨김·분석 바쁨으로 기다린 시간은 빼고)이 세션마다 COACH_ANALYSIS_WAIT_MS를 넘기면
   * 그 영상 없이 만든다. 나중에 분석이 저장되면 onProgress → ensure가 말을 다시 만든다
   */
  const waitReady = async (sessionId: string): Promise<void> => {
    while (!state.disposed) {
      let blocked = pageHidden() || !analysis.isIdle();
      let missingOnly = false;
      if (!blocked && (state.missingWaited.get(sessionId) ?? 0) < COACH_ANALYSIS_WAIT_MS) {
        try {
          missingOnly = await sessionAnalysisMissing(store, sessionId);
        } catch (e) {
          warn('세션 분석 상태 읽기 실패', e);
        }
        blocked = missingOnly;
      }
      if (!blocked || state.disposed) return;
      await slot.unload();
      const t0 = now();
      await nap(state, recheckMs);
      if (missingOnly) {
        const waited = (state.missingWaited.get(sessionId) ?? 0) + (now() - t0);
        state.missingWaited.set(sessionId, waited);
        if (waited >= COACH_ANALYSIS_WAIT_MS) warn('분석 없는 영상을 기다리다 한도를 넘겨 그 영상 없이 만든다', sessionId);
      }
    }
  };

  const pump = async (): Promise<void> => {
    if (state.running) return;
    state.running = true;
    try {
      while (!state.disposed && state.pending.length > 0) {
        const b = state.pending[0]!;
        // 기다릴 게 없으면 부르지 않는다(괜히 한 박자 늦어 깨우기 알림보다 늦게 nap에 들어가지 않게)
        if (state.loadRetryAt !== null) {
          await slot.waitLoadRetry();
          if (state.disposed) break;
        }
        await waitReady(b.sessionId);
        if (state.disposed) break;
        // 기다리는 동안 더 새 세션 블록이 앞에 들어왔으면 그 블록부터 다시 고른다(b는 대기열에 그대로 남는다)
        if (state.pending[0] !== b) continue;
        state.pending.shift();
        let result: void | 'retry' | 'loadRetry' = undefined;
        try {
          result = await speaker.processOne(b);
        } catch (e) {
          warn('코치 대기열 처리 실패', e);
        }
        if ((result === 'retry' || result === 'loadRetry') && !state.disposed) {
          state.pending.unshift(b); // 대기열 앞으로 되돌려 분석이 쉴 때까지 다시 기다린다
          continue;
        }
        state.known.delete(blockKey(b));
        state.retryCount.delete(blockKey(b));
        // 대기열이 비었거나 분석이 일을 받았으면 지금 블록을 마친 뒤 모델을 내리고 양보한다
        if (state.pending.length === 0 || !analysis.isIdle()) await slot.unload();
      }
    } finally {
      try {
        // 예외나 dispose로 빠져나와도 모델을 내리고 잠금을 푼다(running을 풀기 전에 해서 새 pump와 겹치지 않게)
        if (state.disposed || state.pending.length === 0) await slot.unload();
      } finally {
        state.running = false;
      }
    }
    if (!state.disposed && state.pending.length > 0) void pump();
  };

  /** 세션이 끝난 시각. 대기열은 최근에 끝난 세션부터 만든다(같은 세션 안에서는 넣은 순서) */
  const endedAtOf = new Map<string, number>();
  const enqueue = (b: Block, endedAt: number): void => {
    const k = blockKey(b);
    if (state.disposed || state.known.has(k)) return;
    state.known.add(k);
    endedAtOf.set(b.sessionId, endedAt);
    // 모델을 바꾼 뒤 옛 세션 말을 한꺼번에 다시 만드는 중에도, 막 끝난 세션이 맨 뒤로 밀리지 않게 더 옛 세션 앞에 끼운다
    const at = state.pending.findIndex((p) => (endedAtOf.get(p.sessionId) ?? -Infinity) < endedAt);
    if (at < 0) state.pending.push(b);
    else state.pending.splice(at, 0, b);
    notify(b.sessionId);
    void pump();
  };

  const ensure = async (sessionId: string): Promise<void> => {
    if (state.disposed) return;
    const session = await storage.getSession(sessionId);
    if (!session || session.sets.length === 0) return;
    const notes = await store.listCoachNotes(sessionId);
    // 옛 세션(이 기능을 켜기 전에 끝났고 말이 하나도 없는 세션)은 거슬러 만들지 않는다.
    // coachSince가 아직 없으면 막 끝난 세션을 놓치지 않도록 옛 세션으로 보지 않는다(정하는 것은 resumePending)
    if (notes.length === 0) {
      const since = (await store.getSettings()).coachSince;
      if (since !== undefined && session.endedAt < since) return;
    }
    const blocks = [...new Set(session.sets.map((s) => s.exerciseIndex))].sort((x, y) => x - y);
    for (const exerciseIndex of blocks) {
      const b = { sessionId, exerciseIndex };
      if (state.known.has(blockKey(b))) continue;
      const note = notes.find((n) => n.exerciseIndex === exerciseIndex);
      if (note) {
        let input: CoachInput;
        try {
          input = await speaker.factsOf(session, exerciseIndex);
        } catch (e) {
          warn('코치 입력 만들기 실패', e);
          continue; // 지금 입력을 만들 수 없으면 저장된 말을 그대로 둔다
        }
        if (input && noteKey(input.facts) === note.factsKey) {
          // loadTimeout·생성 timeout·error 템플릿은 영구한 말이 아니다: 실행 한 번에 한 번, 사유별 한도까지 다시 만든다
          // (불러오기 기회를 다 써 엔진이 멈췄다고 본 실행 안에서는 loadTimeout을 다시 넣지 않는다). 다른 사유는 다시 만들지 않는다.
          // 최종 검토 M1: 지우지 않고 대기열에만 넣는다. 다시 만드는 동안에도 보이던 말이 그대로 보이고, 새 말이 덮어쓴다
          const k = blockKey(b);
          const r = retryReasonOf(note);
          const tried = note.retries ?? 0;
          const retry = r !== undefined && !state.retriedThisRun.has(k) && tried < COACH_NOTE_RETRIES[r]! && !(r === 'loadTimeout' && loadExhausted(state));
          if (!retry) continue;
          state.retriedThisRun.add(k);
          state.retryCount.set(k, tried + 1);
        } else if (input && factsPartOf(noteKey(input.facts)) === factsPartOf(note.factsKey)) {
          // facts는 같고 모델·규칙 판만 다르다: 지우지 않고 대기열에만 넣는다(보이던 말이 "살펴보는 중"으로 돌아가지 않게, 새 말이 덮어쓴다)
        } else {
          // facts가 바뀌었다: 옛 말은 틀린 사실이므로 지운다
          await store.deleteCoachNote(note.key);
        }
      }
      if (state.disposed) return;
      enqueue(b, session.endedAt);
    }
  };

  return {
    ensure,
    async resumePending() {
      let since = (await store.getSettings()).coachSince;
      if (since === undefined) {
        const t = now();
        since = (await updateSettings(store, (s) => (s.coachSince === undefined ? { ...s, coachSince: t } : s))).coachSince ?? t;
      }
      for (const s of await storage.listSessions()) {
        if (state.disposed) return;
        if (s.sets.length === 0 || s.endedAt < since) continue;
        await ensure(s.id);
      }
    },
    onProgress(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    dispose() {
      state.disposed = true;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      offAnalysis();
      state.pending.length = 0;
      state.known.clear();
      endedAtOf.clear();
      listeners.clear();
      wake(state);
      slot.expireWaits(); // 기다리는 불러오기·내리기 시간 한도를 바로 끝낸다(동기)
      void slot.unload();
    },
  };
}
