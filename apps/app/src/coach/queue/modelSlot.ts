import type { AnalysisQueue } from '../../form/analysisQueue';
import type { LlmEngine } from '../../platform/llm';
import { COACH_LOAD_RETRY_MAX_MS, COACH_LOAD_RETRY_MS, COACH_UNLOAD_TIMEOUT_MS } from '../coachModel';
import { loadExhausted, sleep, TIMEOUT, wake, warn, type QueueState } from './state';

type ModelSlotDeps = {
  engine: () => LlmEngine;
  analysis: AnalysisQueue;
  now: () => number;
};

export type ModelSlot = {
  unload(): Promise<void>;
  waitLoadRetry(): Promise<void>;
  countLoadTimeout(): boolean;
  watchStalled(p: Promise<void>): void;
  dropHold(): void;
  expireWaits(): void;
};

/** 코치 모델 내리기·불러오기 재시도·멈춘 약속 지켜보기와 분석 잠금. 불러오기 자체는 speak 안에 둔다(약속 단계를 늘리지 않게). 모든 상태는 state에 둔다 */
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
   * dispose용(동기). 기다리는 불러오기·내리기 시간 한도가 있으면 타이머를 지우고 바로 시간 초과로 끝낸다
   */
  const expireWaits = (): void => {
    // 불러오는 중이면 30초 타이머를 남기지 않는다: 바로 시간 초과로 끝내 잠금을 풀고, 늦게 성공하면 내린다
    const w = state.loadWait;
    state.loadWait = null;
    if (w) {
      clearTimeout(w.timer);
      w.expire();
    }
    // 내리기를 기다리는 중이면 30초 타이머를 남기지 않는다: 바로 시간 초과로 끝내 잠금을 푼다
    const u = state.unloadWait;
    state.unloadWait = null;
    if (u) {
      clearTimeout(u.timer);
      u.expire();
    }
  };

  return { unload, waitLoadRetry, countLoadTimeout, watchStalled, dropHold, expireWaits };
}
