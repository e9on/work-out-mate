import { COACH_SYSTEM, buildCoachFacts, checkAnswer, coachPrompt, coachRoute, coachUserMessage, renderTemplate, type CoachFacts, type CoachRoute, type WorkoutSession } from '@wom/core';
import { sessionAnalysisMissing, type AnalysisQueue } from '../form/analysisQueue';
import type { CoachNote, SetAnalysis } from '../form/types';
import { updateSettings } from '../form/updateSettings';
import type { LlmEngine } from '../platform/llm';
import type { MediaStore } from '../ports/mediaStore';
import type { Storage } from '../ports/storage';
import {
  COACH_ANALYSIS_WAIT_MS,
  COACH_GEN_OPTS,
  COACH_LOAD_RETRIES,
  COACH_LOAD_RETRY_MAX_MS,
  COACH_LOAD_RETRY_MS,
  COACH_LOAD_TIMEOUT_MS,
  COACH_MODEL_FILE,
  COACH_MODEL_PATH,
  COACH_NOTE_RETRIES,
  COACH_RULES_VERSION,
  COACH_TIMEOUT_MS,
  COACH_UNLOAD_TIMEOUT_MS,
} from './coachModel';
import { findLastSummary, summarizeExercise } from './summarize';

export type CoachQueueDeps = {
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

const warn = (what: string, e: unknown) => console.warn(what, e);

const TIMEOUT = Symbol('timeout');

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

/** 다음 실행에서 다시 시도할 수 있는 템플릿 사유(COACH_NOTE_RETRIES에 있는 것). 없으면 undefined */
const retryReasonOf = (n: CoachNote): string | undefined =>
  n.source === 'template' ? n.reasons.find((r) => Object.prototype.hasOwnProperty.call(COACH_NOTE_RETRIES, r)) : undefined;

type Block = { sessionId: string; exerciseIndex: number };
const blockKey = (b: Block): string => `${b.sessionId}/${b.exerciseIndex}`;

export function createCoachQueue(deps: CoachQueueDeps): CoachQueue {
  const { storage, store, analysis, now } = deps;
  const timeoutMs = deps.timeoutMs ?? COACH_TIMEOUT_MS;
  const recheckMs = deps.recheckMs ?? 1000;

  const pending: Block[] = [];
  /** 대기열에 있거나 만드는 중인 블록 key */
  const known = new Set<string>();
  const listeners = new Set<(sessionId: string) => void>();
  let running = false;
  let disposed = false;
  /** 코치 모델이 메모리에 올라 있나 */
  let loaded = false;
  /** 코치 모델을 불러오는 중인가(이때는 잠금을 풀지 않는다) */
  let loading = false;
  /** 분석 대기열에 잡은 잠금의 풀기 함수. 코치 모델이 오르기 전부터 내린 뒤까지 잡는다 */
  let releaseHold: (() => void) | null = null;
  let waiters: (() => void)[] = [];
  /**
   * 시간 한도를 넘기고도 아직 끝나지 않은 불러오기·내리기 약속("끝 대기").
   * 네이티브는 스레드가 하나라 이 뒤에 부른 load·unload도 함께 멈추므로, 끝나기 전에는 load를 다시 부르지 않는다
   */
  let stalledLoad: Promise<void> | null = null;
  /** 기다리는 중인 내리기 시간 한도. dispose가 타이머를 지우고 바로 시간 초과로 끝낸다 */
  let unloadWait: { timer: ReturnType<typeof setTimeout>; expire: () => void } | null = null;
  /** 이번 실행에서 다시 시도할 수 있는 템플릿을 만들었거나 다시 시도하려고 넣은 블록 key(실행 한 번에 블록마다 한 번) */
  const retriedThisRun = new Set<string>();
  /** 다시 시도 중인 블록 key → 저장할 때 적을 시도 횟수 */
  const retryCount = new Map<string, number>();
  /** 이번 앱 실행에서 불러오기가 시간 한도를 넘긴 횟수(시간 안에 불러오면 0으로) */
  let loadTimeouts = 0;
  /** 불러오기를 다시 시도해도 되는 때(deps.now 기준). null이면 기다리지 않는다 */
  let loadRetryAt: number | null = null;
  /** 기다리는 중인 불러오기 시간 한도. dispose가 타이머를 지우고 바로 시간 초과로 끝낸다 */
  let loadWait: { timer: ReturnType<typeof setTimeout>; expire: () => void } | null = null;
  /** 첫 시도와 재시도를 모두 시간 초과로 써서, 이번 실행에서는 엔진이 멈췄다고 본다 */
  const loadExhausted = (): boolean => loadTimeouts > COACH_LOAD_RETRIES;
  /** 세션마다 "분석이 쉬는데도 분석 없는 영상이 남아" 기다린 시간(ms) */
  const missingWaited = new Map<string, number>();

  const wake = () => {
    const w = waiters;
    waiters = [];
    for (const f of w) f();
  };
  const onVisibility = () => {
    if (!pageHidden()) wake();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  const offAnalysis = analysis.onProgress((sessionId) => {
    wake();
    // 분석이 저장되면, 이미 말이 저장된 세션은 입력이 바뀌었는지 다시 본다(마지막 세트 분석 없이 만든 말을 고친다)
    void (async () => {
      if (disposed) return;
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

  const dropHold = (): void => {
    const r = releaseHold;
    releaseHold = null;
    r?.();
  };

  /** 시간 한도를 넘긴 내리기를 지켜본다. 끝나기(성공·실패) 전에는 load를 다시 부르지 않는다 */
  const watchStalledUnload = (p: Promise<void>): void => {
    const watched = p.then(
      () => undefined,
      (e: unknown) => warn('시간을 넘긴 코치 모델 내리기가 실패로 끝남', e),
    );
    stalledLoad = watched;
    void watched.finally(() => {
      if (stalledLoad === watched) stalledLoad = null;
      wake();
    });
  };

  /**
   * 코치 모델을 내리고 분석 잠금을 푼다(불러오는 중이면 잠금은 불러오기 쪽이 푼다).
   * 최종 검토 I3: 생성이 멈추면 내리기도 그 뒤에 줄을 서서 끝나지 않는다. 불러오기처럼 시간 한도와 경주시켜,
   * 넘기면 잠금을 풀고 그 약속을 지켜본다. dispose 뒤에는 기다리지 않고 바로 잠금을 푼다(타이머를 남기지 않게)
   */
  const unload = async (): Promise<void> => {
    try {
      if (!loaded) return;
      loaded = false;
      let p: Promise<void>;
      try {
        p = deps.engine().unload();
      } catch (e) {
        warn('코치 모델 내리기 실패', e);
        return;
      }
      if (disposed) {
        watchStalledUnload(p);
        return;
      }
      let res: void | typeof TIMEOUT;
      try {
        res = await Promise.race([
          p,
          new Promise<typeof TIMEOUT>((r) => {
            const expire = () => r(TIMEOUT);
            unloadWait = { timer: setTimeout(expire, COACH_UNLOAD_TIMEOUT_MS), expire };
          }),
        ]);
      } catch (e) {
        warn('코치 모델 내리기 실패', e);
        return;
      } finally {
        if (unloadWait) clearTimeout(unloadWait.timer);
        unloadWait = null;
      }
      if (res === TIMEOUT) {
        warn('코치 모델 내리기 시간 초과', COACH_UNLOAD_TIMEOUT_MS);
        watchStalledUnload(p);
      }
    } finally {
      if (!loading) dropHold();
    }
  };

  /**
   * ms가 지나거나 알림(분석 진행·화면 보임·dispose)이 오면 돌아온다.
   * 최종 검토 M12: 타이머로 끝나면 waiters에서 자기를 빼, 다음 wake까지 쌓이지 않게 한다
   */
  const sleep = (ms: number): Promise<void> =>
    new Promise<void>((r) => {
      let t: ReturnType<typeof setTimeout> | undefined;
      const done = () => {
        clearTimeout(t);
        waiters = waiters.filter((f) => f !== done);
        r();
      };
      t = setTimeout(done, ms);
      waiters.push(done);
    });

  /** 알림(분석 진행·화면 보임·dispose)이나 recheckMs가 지나면 돌아온다 */
  const nap = (): Promise<void> => sleep(recheckMs);

  /**
   * 화면이 보이고, 분석 대기열이 쉬고, 그 세션의 분석이 빠진 영상이 없을 때까지 기다린다. 기다려야 하면 코치 모델은 먼저 내린다.
   * 분석 없는 영상 때문에 기다린 시간(화면 숨김·분석 바쁨으로 기다린 시간은 빼고)이 세션마다 COACH_ANALYSIS_WAIT_MS를 넘기면
   * 그 영상 없이 만든다. 나중에 분석이 저장되면 onProgress → ensure가 말을 다시 만든다
   */
  const waitReady = async (sessionId: string): Promise<void> => {
    while (!disposed) {
      let blocked = pageHidden() || !analysis.isIdle();
      let missingOnly = false;
      if (!blocked && (missingWaited.get(sessionId) ?? 0) < COACH_ANALYSIS_WAIT_MS) {
        try {
          missingOnly = await sessionAnalysisMissing(store, sessionId);
        } catch (e) {
          warn('세션 분석 상태 읽기 실패', e);
        }
        blocked = missingOnly;
      }
      if (!blocked || disposed) return;
      await unload();
      const t0 = now();
      await nap();
      if (missingOnly) {
        const waited = (missingWaited.get(sessionId) ?? 0) + (now() - t0);
        missingWaited.set(sessionId, waited);
        if (waited >= COACH_ANALYSIS_WAIT_MS) warn('분석 없는 영상을 기다리다 한도를 넘겨 그 영상 없이 만든다', sessionId);
      }
    }
  };

  /** 불러오기 재시도 때까지 기다린다(dispose면 바로 끝) */
  const waitLoadRetry = async (): Promise<void> => {
    while (!disposed && loadRetryAt !== null && now() < loadRetryAt) {
      await sleep(loadRetryAt - now());
    }
  };

  /** 불러오기 시간 초과를 한 번 센다. 남은 기회가 있으면 다음 재시도 때를 정한다. 기회를 다 썼으면 true */
  const countLoadTimeout = (): boolean => {
    loadTimeouts++;
    if (loadExhausted()) {
      loadRetryAt = null;
      return true;
    }
    loadRetryAt = now() + Math.min(COACH_LOAD_RETRY_MS * 2 ** (loadTimeouts - 1), COACH_LOAD_RETRY_MAX_MS);
    return false;
  };

  /** 시간 한도를 넘긴 불러오기를 지켜본다. 나중에 성공하면 바로 내려 메모리를 비우고, 실패하면 그대로 둔다 */
  const watchStalled = (p: Promise<void>): void => {
    stalledLoad = p;
    p.then(
      async () => {
        try {
          await deps.engine().unload();
        } catch (e) {
          warn('늦게 끝난 코치 모델 내리기 실패', e);
        }
      },
      (e: unknown) => warn('시간을 넘긴 코치 모델 불러오기가 실패로 끝남', e),
    ).finally(() => {
      if (stalledLoad === p) stalledLoad = null;
      wake();
    });
  };

  /** 블록의 입력. 세트가 없는 블록이면 null */
  const factsOf = async (session: WorkoutSession, exerciseIndex: number): Promise<{ facts: CoachFacts; route: CoachRoute } | null> => {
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
    if (disposed) return;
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
      note.retries = retryCount.get(note.key) ?? 0;
      retriedThisRun.add(note.key);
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
    if (!loaded && loadExhausted()) return template(['loadTimeout']);
    // 시간을 넘긴 앞 불러오기가 재시도 때까지도 안 끝났다: load를 다시 부르지 않고 기회 하나를 쓴다
    if (!loaded && stalledLoad) {
      if (countLoadTimeout()) return template(['loadTimeout']);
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
    if (!loaded) {
      // 코치 모델과 자세 모델은 동시에 메모리에 오르지 않는다.
      // 자세 모델을 내리기 전에 잠금을 잡아, 코치 모델이 내려갈 때까지 분석이 자세 모델을 다시 불러오지 못하게 한다
      if (!releaseHold) releaseHold = analysis.hold();
      loading = true;
      try {
        await analysis.releaseModel();
        if (disposed) {
          dropHold();
          return;
        }
        // 확인과 releaseModel 사이에 분석이 일을 받았으면 자세 모델이 그대로 있으므로 불러오지 않고 양보한다
        if (!analysis.isIdle()) {
          dropHold();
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
                loadWait = { timer: setTimeout(expire, COACH_LOAD_TIMEOUT_MS), expire };
              }),
            ]);
          } finally {
            if (loadWait) clearTimeout(loadWait.timer);
            loadWait = null;
          }
          if (res === TIMEOUT) {
            // 잠금을 영영 쥐고 있으면 자세 분석까지 멈춘다. 잠금은 풀고, 늦게 끝나면 바로 내린다
            warn('코치 모델 불러오기 시간 초과', COACH_LOAD_TIMEOUT_MS);
            watchStalled(loadP);
            dropHold();
            timedOut = true;
          } else {
            loaded = true;
            loadTimeouts = 0;
            loadRetryAt = null;
          }
        } catch (e) {
          warn('코치 모델 불러오기 실패', e);
          dropHold();
          return template(['loadFailed']);
        }
        if (timedOut) {
          if (disposed) return;
          // 이 블록은 저장하지 않고 대기열에 남긴다. 기회를 다 썼을 때만 템플릿으로
          if (countLoadTimeout()) return template(['loadTimeout']);
          return 'loadRetry';
        }
      } catch (e) {
        dropHold();
        throw e;
      } finally {
        loading = false;
      }
    }
    // 불러오는 동안 dispose됐으면 dispose의 내리기를 놓쳤으므로 여기서 내린다
    if (disposed) return unload();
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
    let input: Awaited<ReturnType<typeof factsOf>>;
    try {
      input = await factsOf(session, b.exerciseIndex);
    } catch (e) {
      warn('코치 입력 만들기 실패', e);
      // 화면이 "살펴보는 중"에 머물지 않게 빈 말을 남긴다(화면은 text가 빈 블록을 그리지 않는다)
      if (disposed) return;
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

  const pump = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      while (!disposed && pending.length > 0) {
        const b = pending[0]!;
        // 기다릴 게 없으면 부르지 않는다(괜히 한 박자 늦어 깨우기 알림보다 늦게 nap에 들어가지 않게)
        if (loadRetryAt !== null) {
          await waitLoadRetry();
          if (disposed) break;
        }
        await waitReady(b.sessionId);
        if (disposed) break;
        pending.shift();
        let result: void | 'retry' | 'loadRetry' = undefined;
        try {
          result = await processOne(b);
        } catch (e) {
          warn('코치 대기열 처리 실패', e);
        }
        if ((result === 'retry' || result === 'loadRetry') && !disposed) {
          pending.unshift(b); // 대기열 앞으로 되돌려 분석이 쉴 때까지 다시 기다린다
          continue;
        }
        known.delete(blockKey(b));
        retryCount.delete(blockKey(b));
        // 대기열이 비었거나 분석이 일을 받았으면 지금 블록을 마친 뒤 모델을 내리고 양보한다
        if (pending.length === 0 || !analysis.isIdle()) await unload();
      }
    } finally {
      try {
        // 예외나 dispose로 빠져나와도 모델을 내리고 잠금을 푼다(running을 풀기 전에 해서 새 pump와 겹치지 않게)
        if (disposed || pending.length === 0) await unload();
      } finally {
        running = false;
      }
    }
    if (!disposed && pending.length > 0) void pump();
  };

  const enqueue = (b: Block): void => {
    const k = blockKey(b);
    if (disposed || known.has(k)) return;
    known.add(k);
    pending.push(b);
    notify(b.sessionId);
    void pump();
  };

  const ensure = async (sessionId: string): Promise<void> => {
    if (disposed) return;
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
      if (known.has(blockKey(b))) continue;
      const note = notes.find((n) => n.exerciseIndex === exerciseIndex);
      if (note) {
        let input: Awaited<ReturnType<typeof factsOf>>;
        try {
          input = await factsOf(session, exerciseIndex);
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
          const retry = r !== undefined && !retriedThisRun.has(k) && tried < COACH_NOTE_RETRIES[r]! && !(r === 'loadTimeout' && loadExhausted());
          if (!retry) continue;
          retriedThisRun.add(k);
          retryCount.set(k, tried + 1);
        } else if (input && factsPartOf(noteKey(input.facts)) === factsPartOf(note.factsKey)) {
          // facts는 같고 모델·규칙 판만 다르다: 지우지 않고 대기열에만 넣는다(보이던 말이 "살펴보는 중"으로 돌아가지 않게, 새 말이 덮어쓴다)
        } else {
          // facts가 바뀌었다: 옛 말은 틀린 사실이므로 지운다
          await store.deleteCoachNote(note.key);
        }
      }
      if (disposed) return;
      enqueue(b);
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
        if (disposed) return;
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
      disposed = true;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      offAnalysis();
      pending.length = 0;
      known.clear();
      listeners.clear();
      wake();
      // 불러오는 중이면 30초 타이머를 남기지 않는다: 바로 시간 초과로 끝내 잠금을 풀고, 늦게 성공하면 내린다
      const w = loadWait;
      loadWait = null;
      if (w) {
        clearTimeout(w.timer);
        w.expire();
      }
      // 내리기를 기다리는 중이면 30초 타이머를 남기지 않는다: 바로 시간 초과로 끝내 잠금을 푼다
      const u = unloadWait;
      unloadWait = null;
      if (u) {
        clearTimeout(u.timer);
        u.expire();
      }
      void unload();
    },
  };
}
