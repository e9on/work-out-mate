import { COACH_SYSTEM, buildCoachFacts, checkAnswer, coachPrompt, coachRoute, coachUserMessage, renderTemplate, type CoachFacts, type CoachRoute, type WorkoutSession } from '@wom/core';
import type { AnalysisQueue } from '../../form/analysisQueue';
import type { CoachNote, SetAnalysis } from '../../form/types';
import type { LlmEngine } from '../../platform/llm';
import type { MediaStore } from '../../ports/mediaStore';
import type { Storage } from '../../ports/storage';
import { COACH_GEN_OPTS, COACH_LOAD_TIMEOUT_MS, COACH_MODEL_FILE, COACH_MODEL_PATH, COACH_NOTE_RETRIES, COACH_RULES_VERSION } from '../coachModel';
import { findLastSummary, summarizeExercise } from '../summarize';
import type { ModelSlot } from './modelSlot';
import { blockKey, loadExhausted, TIMEOUT, warn, type Block, type QueueState } from './state';

/**
 * 저장된 말이 지금 입력과 맞는지 가르는 열쇠. core의 factsKey는 학습 데이터 중복을 막으려고
 * 운동·오늘·지난번 기록만 보므로, 규칙이 바뀌어 결론·근거·좋아진 점이 달라져도 같게 나온다.
 * 앱은 말 전체가 입력을 따르므로 날짜만 빼고 facts 전체를 본다.
 * 최종 검토 I2: 모델 파일 이름과 검사 규칙 판 번호도 넣는다. 모델을 바꾸거나 검사를 고치면 facts가 같아도 말을 다시 만든다
 * (옛 모델 답이 검사에 걸려 저장된 템플릿이 영영 남거나, 옛 검사를 통과한 답이 그대로 보이지 않게). ver는 시험용
 */
export function noteKey(f: CoachFacts, ver: { model?: string; rules?: number } = {}): string {
  const noDate = (r: Record<string, string> | null) => {
    if (!r) return null;
    const { 날짜: _d, ...rest } = r;
    return rest;
  };
  return JSON.stringify({
    ...f,
    오늘: noDate(f.오늘),
    지난번: noDate(f.지난번),
    모델: ver.model ?? COACH_MODEL_FILE,
    규칙판: ver.rules ?? COACH_RULES_VERSION,
  });
}

/** 다음 실행에서 다시 시도할 수 있는 템플릿 사유(COACH_NOTE_RETRIES에 있는 것). 없으면 undefined */
export const retryReasonOf = (n: CoachNote): string | undefined =>
  n.source === 'template' ? n.reasons.find((r) => Object.prototype.hasOwnProperty.call(COACH_NOTE_RETRIES, r)) : undefined;

/** 블록의 입력과 갈 길. 세트가 없는 블록이면 null */
export type CoachInput = { facts: CoachFacts; route: CoachRoute } | null;

type SpeakerDeps = {
  storage: Storage;
  store: MediaStore;
  analysis: AnalysisQueue;
  engine: () => LlmEngine;
  now: () => number;
  /** 블록 하나의 생성 시간 한도 */
  timeoutMs: number;
  /** 블록 말을 저장했을 때 세션 id로 알린다 */
  notify: (sessionId: string) => void;
};

export type Speaker = {
  factsOf(session: WorkoutSession, exerciseIndex: number): Promise<CoachInput>;
  save(b: Block, facts: CoachFacts, text: string, source: CoachNote['source'], reasons: string[]): Promise<void>;
  speak(b: Block, facts: CoachFacts): Promise<void | 'retry' | 'loadRetry'>;
  processOne(b: Block): Promise<void | 'retry' | 'loadRetry'>;
};

/** 블록마다 코치 말을 만들어 저장한다. 모델 불러오기는 speak 안에 그대로 두고(약속 단계를 늘리지 않게), 내리기·재시도·잠금 도우미는 slot이 맡는다 */
export function createSpeaker(state: QueueState, slot: ModelSlot, deps: SpeakerDeps): Speaker {
  const { storage, store, analysis, now, timeoutMs, notify } = deps;

  /** 블록의 입력. 세트가 없는 블록이면 null */
  const factsOf = async (session: WorkoutSession, exerciseIndex: number): Promise<CoachInput> => {
    if (!session.sets.some((s) => s.exerciseIndex === exerciseIndex)) return null;
    const cache = new Map<string, SetAnalysis[]>();
    cache.set(session.id, await store.listAnalyses(session.id));
    const today = summarizeExercise(session, exerciseIndex, cache.get(session.id)!);
    const sessions = await storage.listSessions();
    // findLastSummary는 분석을 동기로 읽는다. 처음 부를 때 모자란 세션 분석을 모아 읽은 뒤 다시 부른다
    let last = null;
    for (let tries = 0; tries < 2; tries++) {
      const missing: string[] = [];
      last = findLastSummary(
        sessions,
        session,
        today.exercise,
        (id) => {
          const a = cache.get(id);
          if (a) return a;
          missing.push(id);
          return [];
        },
        exerciseIndex,
      );
      if (missing.length === 0) break;
      for (const id of missing) cache.set(id, await store.listAnalyses(id));
    }
    return { facts: buildCoachFacts(today, last), route: coachRoute(today) };
  };

  const save = async (b: Block, facts: CoachFacts, text: string, source: CoachNote['source'], reasons: string[]): Promise<void> => {
    if (state.disposed) return;
    const note: CoachNote = {
      key: blockKey(b),
      sessionId: b.sessionId,
      exerciseIndex: b.exerciseIndex,
      factsKey: noteKey(facts),
      text,
      source,
      reasons,
      model: source === 'llm' ? COACH_MODEL_FILE : null,
      createdAt: now(),
    };
    // 다시 시도할 수 있는 템플릿이면 몇 번째 시도였는지 적는다(다음 실행에서 한도를 본다).
    // 이번 실행에서 이미 모델로 만들어 본 블록이므로 같은 실행 안에서는 다시 시도하지 않는다
    if (retryReasonOf(note) !== undefined) {
      note.retries = state.retryCount.get(note.key) ?? 0;
      state.retriedThisRun.add(note.key);
    }
    await store.putCoachNote(note);
    notify(b.sessionId);
  };

  /**
   * 모델 답을 만들어 검사한다. 통과하지 못하면 템플릿을 저장한다. 'retry'면 분석이 일을 받아 불러오지 않았다(나중에 다시).
   * 'loadRetry'면 불러오기가 시간 한도를 넘겼거나 앞 불러오기가 아직 안 끝났다(재시도 때까지 기다렸다가 다시)
   */
  const speak = async (b: Block, facts: CoachFacts): Promise<void | 'retry' | 'loadRetry'> => {
    const template = (reasons: string[]) => save(b, facts, renderTemplate(facts), 'template', reasons);
    // 이번 실행에서 불러오기 기회를 다 썼다: 영영 "살펴보는 중"이 되지 않게 템플릿으로.
    // 저장한 템플릿은 다시 만들지 않는다(앱을 다시 켜면 resumePending이 저장되지 않고 남은 블록만 다시 시도한다)
    if (!state.loaded && loadExhausted(state)) return template(['loadTimeout']);
    // 시간을 넘긴 앞 불러오기가 재시도 때까지도 안 끝났다: load를 다시 부르지 않고 기회 하나를 쓴다
    if (!state.loaded && state.stalledLoad) {
      if (slot.countLoadTimeout()) return template(['loadTimeout']);
      return 'loadRetry';
    }
    const engine = deps.engine();
    let exists = false;
    try {
      exists = await engine.fileExists(COACH_MODEL_PATH);
    } catch (e) {
      warn('코치 모델 파일 확인 실패', e);
    }
    if (!exists) return template(['noModel']);
    if (!state.loaded) {
      // 코치 모델과 자세 모델은 동시에 메모리에 오르지 않는다.
      // 자세 모델을 내리기 전에 잠금을 잡아, 코치 모델이 내려갈 때까지 분석이 자세 모델을 다시 불러오지 못하게 한다
      if (!state.releaseHold) state.releaseHold = analysis.hold();
      state.loading = true;
      try {
        await analysis.releaseModel();
        if (state.disposed) {
          slot.dropHold();
          return;
        }
        // 확인과 releaseModel 사이에 분석이 일을 받았으면 자세 모델이 그대로 있으므로 불러오지 않고 양보한다
        if (!analysis.isIdle()) {
          slot.dropHold();
          return 'retry';
        }
        let timedOut = false;
        try {
          // NPU 실패 시 CPU로 다시 시도하지 않는다(2.2GB 모델은 CPU에서 너무 느리다)
          const loadP = engine.load(COACH_MODEL_PATH, 'npu');
          let res: void | typeof TIMEOUT;
          try {
            res = await Promise.race([
              loadP,
              new Promise<typeof TIMEOUT>((r) => {
                const expire = () => r(TIMEOUT);
                state.loadWait = { timer: setTimeout(expire, COACH_LOAD_TIMEOUT_MS), expire };
              }),
            ]);
          } finally {
            if (state.loadWait) clearTimeout(state.loadWait.timer);
            state.loadWait = null;
          }
          if (res === TIMEOUT) {
            // 잠금을 영영 쥐고 있으면 자세 분석까지 멈춘다. 잠금은 풀고, 늦게 끝나면 바로 내린다
            warn('코치 모델 불러오기 시간 초과', COACH_LOAD_TIMEOUT_MS);
            slot.watchStalled(loadP);
            slot.dropHold();
            timedOut = true;
          } else {
            state.loaded = true;
            state.loadTimeouts = 0;
            state.loadRetryAt = null;
          }
        } catch (e) {
          warn('코치 모델 불러오기 실패', e);
          slot.dropHold();
          return template(['loadFailed']);
        }
        if (timedOut) {
          if (state.disposed) return;
          // 이 블록은 저장하지 않고 대기열에 남긴다. 기회를 다 썼을 때만 템플릿으로
          if (slot.countLoadTimeout()) return template(['loadTimeout']);
          return 'loadRetry';
        }
      } catch (e) {
        slot.dropHold();
        throw e;
      } finally {
        state.loading = false;
      }
    }
    // 불러오는 동안 dispose됐으면 dispose의 내리기를 놓쳤으므로 여기서 내린다
    if (state.disposed) return slot.unload();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let out: { text: string } | typeof TIMEOUT;
    try {
      out = await Promise.race([
        engine.generateRaw(coachPrompt(COACH_SYSTEM, coachUserMessage(facts)), COACH_GEN_OPTS),
        new Promise<typeof TIMEOUT>((r) => {
          timer = setTimeout(() => r(TIMEOUT), timeoutMs);
        }),
      ]);
    } catch (e) {
      warn('코치 답 만들기 실패', e);
      return template(['error']);
    } finally {
      clearTimeout(timer);
    }
    // 시간 초과 뒤 네이티브 생성은 계속 돌고, 다음 generateRaw는 단일 스레드 executor에서 그 뒤에 줄을 선다(타이머는 줄서기부터 셈)
    if (out === TIMEOUT) return template(['timeout']);
    let checked: ReturnType<typeof checkAnswer>;
    try {
      checked = checkAnswer(facts, out.text);
    } catch (e) {
      // 최종 검토 M3: 검사가 예외를 던져도 블록을 "살펴보는 중"에 버려 두지 않는다
      warn('코치 답 검사 실패', e);
      return template(['checkError']);
    }
    // 검사를 통과하지 못한 모델 답은 저장하지 않는다(화면에 절대 나오지 않는다)
    if (checked.ok) return save(b, facts, checked.text, 'llm', []);
    return template(checked.reasons);
  };

  const processOne = async (b: Block): Promise<void | 'retry' | 'loadRetry'> => {
    const session = await storage.getSession(b.sessionId);
    if (!session) return;
    let input: CoachInput;
    try {
      input = await factsOf(session, b.exerciseIndex);
    } catch (e) {
      warn('코치 입력 만들기 실패', e);
      // 화면이 "살펴보는 중"에 머물지 않게 빈 말을 남긴다(화면은 text가 빈 블록을 그리지 않는다)
      if (state.disposed) return;
      await store.putCoachNote({
        key: blockKey(b),
        sessionId: b.sessionId,
        exerciseIndex: b.exerciseIndex,
        factsKey: '',
        text: '',
        source: 'template',
        reasons: ['factsError'],
        model: null,
        createdAt: now(),
      });
      notify(b.sessionId);
      return;
    }
    if (!input) return;
    const { facts, route } = input;
    // 운동 id를 모르는 블록도 coachRoute가 template으로 보낸다
    if (route === 'template') return save(b, facts, renderTemplate(facts), 'template', []);
    return speak(b, facts);
  };

  return { factsOf, save, speak, processOne };
}
