import { COACH_LOAD_RETRIES } from '../coachModel';

/** 대기열·모델 자리·말 만들기가 함께 쓰는 도우미와 상태. 세 부분은 늘 state.x로 읽고 쓴다(지역 변수로 복사하지 않는다) */

export const warn = (what: string, e: unknown) => console.warn(what, e);

export const TIMEOUT = Symbol('timeout');

export type Block = { sessionId: string; exerciseIndex: number };
export const blockKey = (b: Block): string => `${b.sessionId}/${b.exerciseIndex}`;

type Wait = { timer: ReturnType<typeof setTimeout>; expire: () => void };

export type QueueState = {
  pending: Block[];
  /** 대기열에 있거나 만드는 중인 블록 key */
  known: Set<string>;
  running: boolean;
  disposed: boolean;
  /** 코치 모델이 메모리에 올라 있나 */
  loaded: boolean;
  /** 코치 모델을 불러오는 중인가(이때는 잠금을 풀지 않는다) */
  loading: boolean;
  /** 분석 대기열에 잡은 잠금의 풀기 함수. 코치 모델이 오르기 전부터 내린 뒤까지 잡는다 */
  releaseHold: (() => void) | null;
  waiters: (() => void)[];
  /**
   * 시간 한도를 넘기고도 아직 끝나지 않은 불러오기·내리기 약속("끝 대기").
   * 네이티브는 스레드가 하나라 이 뒤에 부른 load·unload도 함께 멈추므로, 끝나기 전에는 load를 다시 부르지 않는다
   */
  stalledLoad: Promise<void> | null;
  /** 기다리는 중인 내리기 시간 한도. dispose가 타이머를 지우고 바로 시간 초과로 끝낸다 */
  unloadWait: Wait | null;
  /** 이번 실행에서 다시 시도할 수 있는 템플릿을 만들었거나 다시 시도하려고 넣은 블록 key(실행 한 번에 블록마다 한 번) */
  retriedThisRun: Set<string>;
  /** 다시 시도 중인 블록 key → 저장할 때 적을 시도 횟수 */
  retryCount: Map<string, number>;
  /** 이번 앱 실행에서 불러오기가 시간 한도를 넘긴 횟수(시간 안에 불러오면 0으로) */
  loadTimeouts: number;
  /** 불러오기를 다시 시도해도 되는 때(deps.now 기준). null이면 기다리지 않는다 */
  loadRetryAt: number | null;
  /** 기다리는 중인 불러오기 시간 한도. dispose가 타이머를 지우고 바로 시간 초과로 끝낸다 */
  loadWait: Wait | null;
  /** 세션마다 "분석이 쉬는데도 분석 없는 영상이 남아" 기다린 시간(ms) */
  missingWaited: Map<string, number>;
};

export const createQueueState = (): QueueState => ({
  pending: [],
  known: new Set(),
  running: false,
  disposed: false,
  loaded: false,
  loading: false,
  releaseHold: null,
  waiters: [],
  stalledLoad: null,
  unloadWait: null,
  retriedThisRun: new Set(),
  retryCount: new Map(),
  loadTimeouts: 0,
  loadRetryAt: null,
  loadWait: null,
  missingWaited: new Map(),
});

/** 첫 시도와 재시도를 모두 시간 초과로 써서, 이번 실행에서는 엔진이 멈췄다고 본다 */
export const loadExhausted = (state: QueueState): boolean => state.loadTimeouts > COACH_LOAD_RETRIES;

/** 자는 중인 sleep을 모두 깨운다 */
export const wake = (state: QueueState): void => {
  const w = state.waiters;
  state.waiters = [];
  for (const f of w) f();
};

/**
 * ms가 지나거나 알림(분석 진행·화면 보임·dispose)이 오면 돌아온다.
 * 최종 검토 M12: 타이머로 끝나면 waiters에서 자기를 빼, 다음 wake까지 쌓이지 않게 한다
 */
export const sleep = (state: QueueState, ms: number): Promise<void> =>
  new Promise<void>((r) => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(t);
      state.waiters = state.waiters.filter((f) => f !== done);
      r();
    };
    t = setTimeout(done, ms);
    state.waiters.push(done);
  });

/** 알림(분석 진행·화면 보임·dispose)이나 recheckMs가 지나면 돌아온다 */
export const nap = (state: QueueState, recheckMs: number): Promise<void> => sleep(state, recheckMs);
