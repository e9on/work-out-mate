/** 대기열과 말 만들기가 함께 쓰는 도우미와 상태. 늘 state.x로 읽고 쓴다(지역 변수로 복사하지 않는다) */

export const warn = (what: string, e: unknown) => console.warn(what, e);

export type Block = { sessionId: string; exerciseIndex: number };
export const blockKey = (b: Block): string => `${b.sessionId}/${b.exerciseIndex}`;

export type QueueState = {
  pending: Block[];
  /** 대기열에 있거나 만드는 중인 블록 key */
  known: Set<string>;
  running: boolean;
  disposed: boolean;
  waiters: (() => void)[];
  /** 세션마다 "분석이 쉬는데도 분석 없는 영상이 남아" 기다린 시간(ms) */
  missingWaited: Map<string, number>;
};

export const createQueueState = (): QueueState => ({
  pending: [],
  known: new Set(),
  running: false,
  disposed: false,
  waiters: [],
  missingWaited: new Map(),
});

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
