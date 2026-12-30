import { analyzeAlternatingSet, computeRepItems, computeSquatRepMetrics, judgeSet, judgeSquat, refineRepTimings, registerBuiltinSpecs, specFor, type FindingKind, type Kp2, type KpFrame, type RepTiming, type SquatRepMetrics, type WorkoutSession } from '@wom/core';
import type { FormPoseModel } from '../ports/formPose';
import type { MediaStore } from '../ports/mediaStore';
import type { VideoFrameReader } from '../ports/videoFrameReader';
import type { Storage } from '../ports/storage';
import { repsForSet } from './setReps';
import { setEquipment, setVariant } from './setEquipment';
import { FORM_MODEL, isDevOnlyKey, sessionIdOfKey, setKey, type Box, type SetAnalysis, type SetKey, type SetVideo } from './types';

export type AnalysisQueue = {
  enqueue(key: SetKey): void;
  /** 영상은 있는데 분석이 없거나 일시 오류로 실패한(시도 3회 미만) key를 대기열에 넣는다(분석이 끝나길 기다리지 않는다) */
  resumePending(): Promise<void>;
  /** 세트 진행 중이면 true. true인 동안은 프레임 사이에서 멈춘다 */
  setBusy(busy: boolean): void;
  /** 세트를 대기열에 넣었거나 분석 결과를 저장했을 때 그 세션 id로 부른다 */
  onProgress(cb: (sessionId: string) => void): () => void;
  /** 대기열이 비었고 지금 분석 중이 아니며 세트 진행 중(setBusy(true))도 아니면 true */
  isIdle(): boolean;
  /** 쉬는 중이면 자세 모델을 내리고 다음 분석 때 다시 불러온다. 일하는 중이면 아무것도 하지 않는다 */
  releaseModel(): Promise<void>;
  /**
   * 바깥(코치)이 잡는 잠금. 잡혀 있는 동안 분석은 자세 모델을 만들거나 불러오기 전에 기다린다
   * (코치 모델과 자세 모델이 동시에 메모리에 오르지 않게). 돌려준 함수로 푼다(여러 번 불러도 한 번만 푼다)
   */
  hold(): () => void;
  dispose(): void;
};

export type AnalysisQueueDeps = {
  store: MediaStore;
  storage: Storage;
  model: () => Promise<FormPoseModel>;
  reader: VideoFrameReader;
  now: () => number;
  /** 세션에서 세트 기록을 못 찾았을 때 다시 시도하기 전 기다리는 ms(기본 1000) */
  retryDelayMs?: number;
  /** 판정 항목 켜기/끄기(기본 core의 SQUAT_ENABLED). 꺼 둔 항목의 연결을 시험할 때 주입한다 */
  findingsEnabled?: Record<FindingKind, boolean>;
  /** 할 일을 다 끝내고 이만큼(ms) 새 일이 없으면 자세 모델을 스스로 내린다(기본 IDLE_RELEASE_MS) */
  idleReleaseMs?: number;
};

/** 분석 프레임 간격(15fps) */
const FPS = 15;
/**
 * 첫 반복 시작 앞·마지막 반복 끝 뒤로 이만큼만 분석한다(ms). 반복 시각 다듬기(refine)가 시작 앞 3초,
 * 복귀 뒤 3초까지 들여다보므로 그만큼 남긴다. 그 밖(세트 끝을 늦게 누른 시간 등)은 읽지 않는다
 */
const REP_MARGIN_MS = 3000;
/** 프레임 시각과 상자 시각이 이 안이면 그 상자를 쓴다 */
const BOX_TOLERANCE_MS = 200;
/** 세트 기록(SetLog)을 찾는 최대 시도 횟수(엔진의 중간 저장이 늦을 수 있다) */
const MAX_LOOKUP_TRIES = 5;
/** 기준 기록으로 참고할 이전 세션 수 */
const RECENT_SESSIONS = 5;
/** 일시적 오류(reason 'error')로 실패한 세트를 다시 분석하는 최대 시도 횟수 */
export const MAX_ERROR_ATTEMPTS = 3;
/**
 * 할 일이 없는 채로 이만큼 지나면 자세 모델(Heavy, 그래픽 메모리 약 152MB)을 내린다.
 * 세트 사이 쉬는 동안 다음 세트 영상이 바로 오면 다시 불러오지 않게 조금 기다린다
 */
export const IDLE_RELEASE_MS = 15000;

/** 다시 분석해야 하는 분석인가: 없거나, 오류로 실패했고 시도 횟수가 남았다 */
export const needsAnalysis = (a: SetAnalysis | null): boolean =>
  !a || (a.status === 'failed' && a.reason === 'error' && (a.attempts ?? 1) < MAX_ERROR_ATTEMPTS);

/** 브라우저 화면이 숨겨졌나(백그라운드). document가 없으면 false */
const pageHidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

const warn = (what: string, e: unknown) => console.warn(what, e);

type TimedBox = SetVideo['boxes'][number];

/** 가장 가까운 상자. 허용 범위 안에 없으면 null. boxes는 시간순 */
function nearestBox(boxes: TimedBox[], t: number): Box | null {
  let lo = 0;
  let hi = boxes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (boxes[mid]!.t < t) lo = mid + 1;
    else hi = mid;
  }
  let best: TimedBox | null = null;
  for (const i of [lo - 1, lo]) {
    const b = boxes[i];
    if (b && (best === null || Math.abs(b.t - t) < Math.abs(best.t - t))) best = b;
  }
  return best && Math.abs(best.t - t) <= BOX_TOLERANCE_MS ? best.box : null;
}

/** 너비·높이가 0보다 큰 유한한 상자만 쓴다 */
const usableBox = (b: Box): boolean => {
  const w = b[2] - b[0];
  const h = b[3] - b[1];
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0;
};

/**
 * 그 세션에 분석이 아직 없는(null) 영상이 하나라도 있나. 실패한 분석은 시도 횟수와 상관없이 세지 않는다
 * (실패한 것은 다음 앱 시작 때만 다시 분석하므로, 기다리면 이번 실행 내내 멈춘다)
 */
export async function sessionAnalysisMissing(store: MediaStore, sessionId: string): Promise<boolean> {
  const prefix = `${sessionId}/`;
  for (const key of await store.listVideoKeys()) {
    if (key.startsWith(prefix) && !(await store.getAnalysis(key))) return true;
  }
  return false;
}

export function createAnalysisQueue(deps: AnalysisQueueDeps): AnalysisQueue {
  registerBuiltinSpecs(); // 멱등. 운동 설정이 등록돼 있어야 분석할 운동을 알 수 있다
  const { store, storage, reader, now } = deps;
  const retryDelayMs = deps.retryDelayMs ?? 1000;
  const idleReleaseMs = deps.idleReleaseMs ?? IDLE_RELEASE_MS;
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  const pending: SetKey[] = [];
  /** 대기열에 있거나 분석 중인 key */
  const known = new Set<SetKey>();
  const lookups = new Map<SetKey, number>();
  const listeners = new Set<(sessionId: string) => void>();
  let running = false;
  let busy = false;
  let disposed = false;
  let waiters: (() => void)[] = [];
  /** 바깥에서 잡은 잠금 수 */
  let holds = 0;
  let modelPromise: Promise<FormPoseModel> | null = null;
  let loadedModel: FormPoseModel | null = null;
  let releaseTimer: ReturnType<typeof setTimeout> | null = null;

  /** 처음 필요할 때 한 번만 만든다. 실패하면 다음 key에서 다시 시도한다 */
  const getModel = (): Promise<FormPoseModel> => {
    if (!modelPromise) {
      modelPromise = deps.model().then(
        (m) => {
          loadedModel = m;
          return m;
        },
        (e) => {
          modelPromise = null;
          throw e;
        },
      );
    }
    return modelPromise;
  };

  /** 대기열이 비었고 분석 중이 아니다(세트 진행 중이어도 된다: 분석이 안 도니 모델이 필요 없다) */
  const noWork = (): boolean => pending.length === 0 && !running;
  const dropModel = (): void => {
    loadedModel?.dispose();
    loadedModel = null;
    modelPromise = null;
  };
  const cancelRelease = (): void => {
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = null;
  };
  /** 할 일이 끝났을 때 부른다. idleReleaseMs 동안 새 일이 없으면 모델을 내린다 */
  const scheduleRelease = (): void => {
    cancelRelease();
    if (disposed || !loadedModel) return;
    releaseTimer = setTimeout(() => {
      releaseTimer = null;
      if (!disposed && noWork()) dropModel();
    }, idleReleaseMs);
  };

  const wake = () => {
    const w = waiters;
    waiters = [];
    for (const f of w) f();
  };
  /** 세트 진행 중이거나 앱이 백그라운드면 기다린다(숨겨진 동안 영상 읽기가 멈춰 오류가 나는 것을 막는다) */
  const waitNotBusy = async (): Promise<void> => {
    while ((busy || pageHidden()) && !disposed) await new Promise<void>((r) => waiters.push(r));
  };
  /** 바깥 잠금이 풀릴 때까지 기다린다 */
  const waitNotHeld = async (): Promise<void> => {
    while (holds > 0 && !disposed) await new Promise<void>((r) => waiters.push(r));
  };
  const onVisibility = () => {
    if (!pageHidden()) wake();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

  const notify = (sessionId: string): void => {
    for (const cb of [...listeners]) {
      try {
        cb(sessionId);
      } catch (e) {
        warn('분석 진행 알림 실패', e);
      }
    }
  };

  const finish = async (a: SetAnalysis): Promise<void> => {
    await store.putAnalysis(a);
    notify(a.sessionId);
  };

  const failed = (
    key: SetKey,
    sessionId: string,
    reason: 'noVideo' | 'noPerson' | 'error',
    extra: Pick<SetAnalysis, 'videoStartedAt' | 'attempts'> = {},
  ): SetAnalysis => ({
    key,
    sessionId,
    status: 'failed',
    reason,
    metrics: [],
    findings: [],
    notes: [],
    uncertain: [],
    frames: [],
    model: FORM_MODEL,
    analyzedAt: now(),
    ...extra,
  });

  /** 같은 세션의 앞선 분석 + 최근 세션의 스쿼트 분석 metrics */
  const gatherHistory = async (key: SetKey, session: WorkoutSession, cur: { exerciseIndex: number; setIndex: number }): Promise<SquatRepMetrics[]> => {
    const out: SquatRepMetrics[] = [];
    // 같은 세션은 이번 세트보다 앞선 세트만, 다른 세션은 먼저 시작한 세션만 본다
    const before = (l: { exerciseIndex: number; setIndex: number }) => l.exerciseIndex < cur.exerciseIndex || (l.exerciseIndex === cur.exerciseIndex && l.setIndex < cur.setIndex);
    const take = async (s: WorkoutSession, same: boolean) => {
      const squatKeys = new Set(
        s.sets.filter((l) => l.exercise === 'squat' && (!same || before(l))).map((l) => setKey(s.id, l.exerciseIndex, l.setIndex)),
      );
      for (const a of await store.listAnalyses(s.id)) {
        if (a.key !== key && a.status === 'done' && squatKeys.has(a.key)) out.push(...a.metrics);
      }
    };
    try {
      await take(session, true);
      const others = (await storage.listSessions())
        .filter((s) => s.id !== session.id && s.startedAt < session.startedAt)
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, RECENT_SESSIONS);
      for (const s of others) await take(s, false);
    } catch (e) {
      warn('이전 분석 기록 읽기 실패', e);
    }
    return out;
  };

  /**
   * 반복 구간 앞뒤 REP_MARGIN_MS 안의 프레임만 읽어 관절점을 구한다. 프레임 시각 t는 영상 시작 epoch + 영상 ms.
   * 관절 계산(estimate)은 한 번에 하나씩이고, 그 계산이 도는 동안 다음 프레임 되감기를 미리 시작한다
   * (estimate는 이미지를 첫 await 전에 복사하므로 그 뒤에 영상 위치를 옮겨도 된다. ports/formPose 참고)
   */
  const readFrames = async (video: SetVideo, model: FormPoseModel, reps: RepTiming[]): Promise<KpFrame[]> => {
    const clip = await reader.open(video.blob);
    const frames: KpFrame[] = [];
    let ahead: { ms: number; image: Promise<CanvasImageSource> } | null = null;
    try {
      if (!(Number.isFinite(clip.durationMs) && clip.durationMs > 0)) throw new Error('영상 길이를 알 수 없습니다');
      const from = Math.min(...reps.map((r) => r.startT)) - REP_MARGIN_MS;
      const to = Math.max(...reps.map((r) => r.endT)) + REP_MARGIN_MS;
      const step = 1000 / FPS;
      // 읽을 프레임 목록: 반복 구간 밖은 빼고, 사람 상자가 없거나 못 쓰는 프레임은 관절 없음(null)으로 둔다
      const plan: { ms: number; t: number; box: Box | null }[] = [];
      for (let i = 0; i * step <= clip.durationMs; i++) {
        const ms = i * step;
        const t = video.startedAt + ms;
        if (t < from || t > to) continue;
        const box = nearestBox(video.boxes, t);
        plan.push({ ms, t, box: box && usableBox(box) ? box : null });
      }
      const seekFrom = (i: number) => {
        const next = plan.slice(i).find((p) => p.box);
        if (!next) return null;
        const image = clip.frameAt(next.ms);
        image.catch(() => undefined); // 쓰지 않고 끝나면(중단·오류) 처리 안 된 거부로 남지 않게 한다
        return { ms: next.ms, image };
      };
      for (let i = 0; i < plan.length; i++) {
        const { ms, t, box } = plan[i]!;
        await waitNotBusy();
        if (disposed) break;
        if (!box) {
          frames.push({ t, kps: null });
          continue;
        }
        const image = ahead && ahead.ms === ms ? await ahead.image : await clip.frameAt(ms);
        const kpsP: Promise<Kp2[]> = model.estimate(image, clip.width, clip.height, box);
        ahead = seekFrom(i + 1);
        frames.push({ t, kps: await kpsP });
      }
    } finally {
      // 미리 시작한 되감기가 끝난 뒤 닫는다(되감는 중에 src를 떼면 시간 초과까지 기다리게 된다)
      if (ahead) await ahead.image.catch(() => undefined);
      clip.close();
    }
    return frames;
  };

  /** 'retry'면 세트 기록이 아직 없어 나중에 다시 해야 한다 */
  const processOne = async (key: SetKey): Promise<'done' | 'retry'> => {
    await waitNotBusy();
    if (disposed) return 'done';
    const video = await store.getVideo(key);
    if (!video) {
      await finish(failed(key, sessionIdOfKey(key), 'noVideo'));
      return 'done';
    }
    const session = await storage.getSession(video.sessionId);
    const log = session?.sets.find((l) => l.exerciseIndex === video.exerciseIndex && l.setIndex === video.setIndex);
    if (!session || !log) return 'retry';
    // 옛 기록(반복 시각 없음)이나 운동 설정이 없는 세트는 분석하지 않고 건너뛴다.
    // 반복 시각은 있어도 bottomSignal(3D 최저점)이 없는 세트는 분석은 하되 깊이 조언(notes)은 내지 않는다.
    // 세트 기록의 도구·방식으로 거른 판정 항목을 쓴다(옛 기록은 기본 도구·기본 방식으로 해석한다)
    const spec = specFor(log.exercise, setEquipment(log), setVariant(log));
    // 버티기(매달리기)는 반복이 없고 세트 전체를 가짜 반복 하나로 본다
    const reps = spec ? repsForSet(spec, log) : [];
    if (!spec || reps.length === 0) return 'done';

    let a: SetAnalysis;
    try {
      // 코치가 잠금을 잡고 있으면(코치 모델을 불러오는 중이거나 올려 둔 중) 풀릴 때까지 자세 모델을 불러오지 않는다
      await waitNotHeld();
      if (disposed) return 'done';
      const model = await getModel();
      await waitNotBusy(); // 모델을 불러오는 동안 다음 세트가 시작됐을 수 있다
      if (disposed) return 'done';
      const frames = await readFrames(video, model, reps);
      if (disposed) return 'done';
      if (frames.every((f) => f.kps === null)) {
        a = failed(key, video.sessionId, 'noPerson', { videoStartedAt: video.startedAt });
      } else {
        // 스쿼트는 기존 필드(metrics·findings·notes·uncertain)를 먼저 확정한다. 다른 운동은 빈 배열이다
        // (findingsEnabled·gatherHistory는 스쿼트 판정 전용이라 다른 운동에는 쓰지 않는다)
        const isSquat = log.exercise === 'squat';
        const metrics = isSquat ? computeSquatRepMetrics(frames, reps) : [];
        const judged = isSquat
          ? judgeSquat(metrics, await gatherHistory(key, session, log), deps.findingsEnabled)
          : { findings: [], notes: [], uncertain: [] };
        // 공통 결과: 스쿼트는 덤이라 실패해도 기존 결과를 지키고 생략하며(옛 기록과 같게), 다른 운동은 본체라 예외를 그대로 둔다
        let general: Pick<SetAnalysis, 'items' | 'judgement' | 'view'> = {};
        const computeGeneral = (): Pick<SetAnalysis, 'items' | 'judgement' | 'view'> => {
          const view = spec.defaultView;
          // 스쿼트가 아닌 반복 운동은 카운터 시각(이미 출발한 시각·반환선)을 쉬는 자세 기준으로 다듬어 판정한다.
          // 스쿼트는 결과 불변을 위해 기록된 시각 그대로다(버티기는 refineRepTimings가 그대로 돌려준다)
          // 번갈아 세트(armReps가 있는 기록)는 팔마다 다듬고 분석해 짝 번호로 합친다
          if (log.armReps && log.armReps.length > 0) return { ...analyzeAlternatingSet(spec, view, frames, log.armReps, reps), view };
          const judgedReps = isSquat ? reps : refineRepTimings(spec, frames, reps);
          const items = computeRepItems(spec, view, frames, judgedReps);
          return { items, judgement: judgeSet(spec, view, items, judgedReps), view };
        };
        if (isSquat) {
          try {
            general = computeGeneral();
          } catch (e) {
            warn('공통 판정 계산 실패(스쿼트 기존 결과는 유지)', e);
          }
        } else {
          general = computeGeneral();
        }
        a = {
          key,
          sessionId: video.sessionId,
          status: 'done',
          reason: null,
          metrics,
          findings: judged.findings,
          notes: judged.notes,
          uncertain: judged.uncertain,
          frames,
          model: FORM_MODEL,
          analyzedAt: now(),
          videoStartedAt: video.startedAt,
          ...general,
        };
      }
    } catch (e) {
      warn('세트 분석 실패', e);
      // 일시적 오류일 수 있어 시도 횟수를 세어 두고, 다음 resumePending에서 다시 넣는다
      let prev: SetAnalysis | null = null;
      try {
        prev = await store.getAnalysis(key);
      } catch (e2) {
        warn('이전 분석 읽기 실패', e2);
      }
      const attempts = prev?.status === 'failed' && prev.reason === 'error' ? (prev.attempts ?? 1) + 1 : 1;
      a = failed(key, video.sessionId, 'error', { videoStartedAt: video.startedAt, attempts });
    }
    if (disposed) return 'done';
    await finish(a);
    return 'done';
  };

  const pump = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      while (!disposed && pending.length > 0) {
        const key = pending.shift()!;
        let result: 'done' | 'retry' = 'done';
        try {
          result = await processOne(key);
        } catch (e) {
          warn('분석 대기열 처리 실패', e);
        }
        if (result === 'retry') {
          const tries = (lookups.get(key) ?? 0) + 1;
          if (tries < MAX_LOOKUP_TRIES) {
            lookups.set(key, tries);
            pending.push(key); // 대기열 뒤로 보내 나중에 다시 시도
            await sleep(retryDelayMs);
            continue;
          }
        }
        lookups.delete(key);
        known.delete(key);
      }
    } finally {
      running = false;
      if (!disposed && pending.length === 0) scheduleRelease();
    }
  };

  const enqueue = (key: SetKey): void => {
    if (disposed || known.has(key)) return;
    cancelRelease();
    known.add(key);
    pending.push(key);
    // 영상이 막 저장됐음을 알려 화면이 "영상 없음" 대신 "분석 중"을 보이게 한다
    notify(sessionIdOfKey(key));
    void pump();
  };

  const isIdle = (): boolean => pending.length === 0 && !running && !busy;

  return {
    enqueue,
    isIdle,
    async releaseModel() {
      if (!isIdle()) return;
      cancelRelease();
      dropModel();
    },
    async resumePending() {
      for (const key of await store.listVideoKeys()) {
        if (known.has(key) || isDevOnlyKey(key)) continue;
        if (needsAnalysis(await store.getAnalysis(key))) enqueue(key);
      }
    },
    hold() {
      holds++;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds--;
        if (holds === 0) wake();
      };
    },
    setBusy(b) {
      busy = b;
      // 세트가 시작됐는데 분석할 것이 없으면 기다리지 않고 바로 내린다(운동 중 관절 모델과 메모리를 나눠 쓰지 않게)
      if (b && noWork()) {
        cancelRelease();
        dropModel();
      }
      if (!b) wake();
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
      pending.length = 0;
      known.clear();
      listeners.clear();
      wake();
      cancelRelease();
      dropModel();
    },
  };
}
