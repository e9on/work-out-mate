import type { AnalysisQueue } from '../../form/analysisQueue';
import type { LlmEngine } from '../../platform/llm';
import { COACH_LOAD_RETRY_MAX_MS, COACH_LOAD_RETRY_MS, COACH_LOAD_TIMEOUT_MS, COACH_MODEL_PATH, COACH_UNLOAD_TIMEOUT_MS } from '../coachModel';
import { loadExhausted, sleep, TIMEOUT, wake, warn, type QueueState } from './state';

type ModelSlotDeps = {
  engine: () => LlmEngine;
  analysis: AnalysisQueue;
  now: () => number;
};

/**
 * 불러오기 결과. 'loaded'면 모델이 올랐으니 이어서 만든다.
 * 'stop'이면 저장하지 않고 끝낸다(dispose). 'retry'·'loadRetry'는 그대로 대기열에 돌려준다.
 * 'loadFailed'·'loadTimeout'은 그 사유로 템플릿을 저장한다
 */
export type AcquireResult = 'loaded' | 'stop' | 'retry' | 'loadRetry' | 'loadFailed' | 'loadTimeout';

export type ModelSlot = {
  unload(): Promise<void>;
  waitLoadRetry(): Promise<void>;
  countLoadTimeout(): boolean;
  watchStalled(p: Promise<void>): void;
  acquire(engine: LlmEngine): Promise<AcquireResult>;
};

/** 코치 모델 불러오기·내리기와 분석 잠금. 모든 상태는 state에 둔다 */
export function createModelSlot(state: QueueState, deps: ModelSlotDeps): ModelSlot {
  const { analysis, now } = deps;

  const dropHold = (): void => {
    const r = state.releaseHold;
    state.releaseHold = null;
    r?.();
  };

  /** 시간 한도를 넘긴 내리기를 지켜본다. 끝나기(성공·실패) 전에는 load를 다시 부르지 않는다 */
  const watchStalledUnload = (p: Promise<void>): void => {
    const watched = p.then(
      () => undefined,
      (e: unknown) => warn('시간을 넘긴 코치 모델 내리기가 실패로 끝남', e),
    );
    state.stalledLoad = watched;
    void watched.finally(() => {
      if (state.stalledLoad === watched) state.stalledLoad = null;
      wake(state);
    });
  };

  /**
   * 코치 모델을 내리고 분석 잠금을 푼다(불러오는 중이면 잠금은 불러오기 쪽이 푼다).
   * 최종 검토 I3: 생성이 멈추면 내리기도 그 뒤에 줄을 서서 끝나지 않는다. 불러오기처럼 시간 한도와 경주시켜,
   * 넘기면 잠금을 풀고 그 약속을 지켜본다. dispose 뒤에는 기다리지 않고 바로 잠금을 푼다(타이머를 남기지 않게)
   */
  const unload = async (): Promise<void> => {
    try {
      if (!state.loaded) return;
      state.loaded = false;
      let p: Promise<void>;
      try {
        p = deps.engine().unload();
      } catch (e) {
        warn('코치 모델 내리기 실패', e);
        return;
      }
      if (state.disposed) {
        watchStalledUnload(p);
        return;
      }
      let res: void | typeof TIMEOUT;
      try {
        res = await Promise.race([
          p,
          new Promise<typeof TIMEOUT>((r) => {
            const expire = () => r(TIMEOUT);
            state.unloadWait = { timer: setTimeout(expire, COACH_UNLOAD_TIMEOUT_MS), expire };
          }),
        ]);
      } catch (e) {
        warn('코치 모델 내리기 실패', e);
        return;
      } finally {
        if (state.unloadWait) clearTimeout(state.unloadWait.timer);
        state.unloadWait = null;
      }
      if (res === TIMEOUT) {
        warn('코치 모델 내리기 시간 초과', COACH_UNLOAD_TIMEOUT_MS);
        watchStalledUnload(p);
      }
    } finally {
      if (!state.loading) dropHold();
    }
  };

  /** 불러오기 재시도 때까지 기다린다(dispose면 바로 끝) */
  const waitLoadRetry = async (): Promise<void> => {
    while (!state.disposed && state.loadRetryAt !== null && now() < state.loadRetryAt) {
      await sleep(state, state.loadRetryAt - now());
    }
  };

  /** 불러오기 시간 초과를 한 번 센다. 남은 기회가 있으면 다음 재시도 때를 정한다. 기회를 다 썼으면 true */
  const countLoadTimeout = (): boolean => {
    state.loadTimeouts++;
    if (loadExhausted(state)) {
      state.loadRetryAt = null;
      return true;
    }
    state.loadRetryAt = now() + Math.min(COACH_LOAD_RETRY_MS * 2 ** (state.loadTimeouts - 1), COACH_LOAD_RETRY_MAX_MS);
    return false;
  };

  /** 시간 한도를 넘긴 불러오기를 지켜본다. 나중에 성공하면 바로 내려 메모리를 비우고, 실패하면 그대로 둔다 */
  const watchStalled = (p: Promise<void>): void => {
    state.stalledLoad = p;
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
      if (state.stalledLoad === p) state.stalledLoad = null;
      wake(state);
    });
  };

  /**
   * 코치 모델을 불러온다(모델이 아직 없을 때만 부른다). 옛 speak 안의 불러오기 부분을 그대로 옮겼다.
   * 템플릿 저장은 말 만들기 쪽이 결과를 보고 한다
   */
  const acquire = async (engine: LlmEngine): Promise<AcquireResult> => {
    // 코치 모델과 자세 모델은 동시에 메모리에 오르지 않는다.
    // 자세 모델을 내리기 전에 잠금을 잡아, 코치 모델이 내려갈 때까지 분석이 자세 모델을 다시 불러오지 못하게 한다
    if (!state.releaseHold) state.releaseHold = analysis.hold();
    state.loading = true;
    try {
      await analysis.releaseModel();
      if (state.disposed) {
        dropHold();
        return 'stop';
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
          watchStalled(loadP);
          dropHold();
          timedOut = true;
        } else {
          state.loaded = true;
          state.loadTimeouts = 0;
          state.loadRetryAt = null;
        }
      } catch (e) {
        warn('코치 모델 불러오기 실패', e);
        dropHold();
        return 'loadFailed';
      }
      if (timedOut) {
        if (state.disposed) return 'stop';
        // 이 블록은 저장하지 않고 대기열에 남긴다. 기회를 다 썼을 때만 템플릿으로
        if (countLoadTimeout()) return 'loadTimeout';
        return 'loadRetry';
      }
      return 'loaded';
    } catch (e) {
      dropHold();
      throw e;
    } finally {
      state.loading = false;
    }
  };

  return { unload, waitLoadRetry, countLoadTimeout, watchStalled, acquire };
}
