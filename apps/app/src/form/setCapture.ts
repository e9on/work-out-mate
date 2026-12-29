import type { PoseFrame } from '@wom/core';
import type { MediaStore } from '../ports/mediaStore';
import { DEV_TRACE_ENABLED, MAX_TRACE_FRAMES, toTraceFrame, type TraceFrame } from './devTrace';
import { setKey, type Box, type CaptureMeta, type SetKey } from './types';

export interface Recorder {
  /** 시작 못 하면 false */
  start(): boolean;
  /** 녹화를 멈추고 영상을 돌려준다. 영상이 없으면 null */
  stop(): Promise<{ blob: Blob; mimeType: string; startedAt: number } | null>;
}

export interface SetCapture {
  /** 개발용 관절 기록이 켜져 있다 */
  readonly tracing: boolean;
  /** 설정을 읽어 녹화 메타를 저장한다. 끝나기 전에 beginSet이 와도 안전하다 */
  beginSession(s: { sessionId: string; routineId: string }): Promise<void>;
  /** startT는 세트 start 이벤트의 epoch ms */
  beginSet(exerciseIndex: number, setIndex: number, startT: number): void;
  /** lite 관절점 → 정규화 사람 상자. 사람이 없으면 건너뛴다. epochT는 epoch ms */
  addFrame(f: PoseFrame, epochT: number): void;
  /**
   * 개발용 기록: 반복 세기에 넣은 프레임. 세트 시작(beginSet) 전의 준비·카운트다운 프레임도 오므로
   * 어느 세트의 것인지 함께 받는다. 기록이 꺼져 있으면 아무것도 하지 않는다
   */
  addTraceFrame(f: PoseFrame, epochT: number, exerciseIndex: number, setIndex: number): void;
  /** 개발용 기록: 세트의 트래커를 새로 만들었다. 그 세트에 지금까지 모은 프레임을 버린다 */
  resetTrace(exerciseIndex: number, setIndex: number): void;
  /** 세트를 끝내고 저장한다. keep=false면 저장하지 않고 버린다. 저장된 key(없으면 null) */
  endSet(keep?: boolean): Promise<SetKey | null>;
}

/** 상자에 쓸 관절점의 최소 visibility와 최소 개수 */
const MIN_VISIBILITY = 0.5;
const MIN_POINTS = 4;

/**
 * 정규화 관절점에서 사람 상자를 만든다. 보이는 점이 모자라면 null.
 * 설계 4.2 [확정]: 관절점 최소/최대 상자를 그대로 쓴다(분석 프레임을 고를 때만 쓴다).
 * 상자를 더 넓히면 빠른 반복이 무릎 모임으로 잘못 나왔다.
 */
export function boxFromFrame(f: PoseFrame): Box | null {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  let n = 0;
  for (const p of f.image) {
    if (!(p.visibility >= MIN_VISIBILITY)) continue;
    n++;
    if (p.x < x1) x1 = p.x;
    if (p.x > x2) x2 = p.x;
    if (p.y < y1) y1 = p.y;
    if (p.y > y2) y2 = p.y;
  }
  if (n < MIN_POINTS) return null;
  const c = (v: number) => Math.min(1, Math.max(0, v));
  return [c(x1), c(y1), c(x2), c(y2)];
}

type Active = { exerciseIndex: number; setIndex: number; started: boolean; boxes: { t: number; box: Box }[]; devFrames?: TraceFrame[]; devStartT?: number };

export function createSetCapture(deps: {
  store: MediaStore;
  recorder: Recorder | null;
  onSaved: (key: SetKey) => void;
  /** 개발용 관절 기록을 켤지. 기본은 DEV_TRACE_ENABLED(테스트에서 바꾼다) */
  trace?: boolean;
}): SetCapture {
  const { store, recorder, onSaved, trace = DEV_TRACE_ENABLED } = deps;
  let session: { sessionId: string; routineId: string } | null = null;
  /** null이면 설정을 아직 읽는 중(또는 세션 시작 전) */
  let enabled: boolean | null = null;
  let ready: Promise<void> = Promise.resolve();
  let cur: Active | null = null;
  /** 가장 최근에 프레임이 온 세트의 기록. 시작하지 않고 넘어간 세트의 것은 다음 세트 프레임이 오면 버려진다 */
  let traced: { key: string; frames: TraceFrame[] } = { key: '', frames: [] };

  const traceOf = (exerciseIndex: number, setIndex: number): TraceFrame[] => {
    const key = `${exerciseIndex}/${setIndex}`;
    if (traced.key !== key) traced = { key, frames: [] };
    return traced.frames;
  };

  const warn = (what: string, e: unknown) => console.warn(what, e);

  /** 녹화를 시작한다. 못 시작해도 상자는 계속 모은다(저장은 영상이 있을 때만) */
  const startRecording = (a: Active): void => {
    try {
      a.started = recorder?.start() ?? false;
    } catch (e) {
      a.started = false;
      warn('세트 녹화 시작 실패', e);
    }
  };

  const stopRecording = async (a: Active) => {
    if (!a.started || !recorder) return null;
    try {
      return await recorder.stop();
    } catch (e) {
      warn('세트 녹화 종료 실패', e);
      return null;
    }
  };

  return {
    tracing: trace,

    beginSession(s) {
      session = s;
      enabled = null;
      ready = (async () => {
        let on = false;
        try {
          const settings = await store.getSettings();
          on = settings.videoEnabled;
          const meta: CaptureMeta = {
            sessionId: s.sessionId,
            videoEnabled: settings.videoEnabled,
            consentAgreed: settings.consent?.agreed ?? false,
            consentVersion: settings.consent?.version ?? null,
          };
          await store.putCaptureMeta(meta);
        } catch (e) {
          warn('녹화 설정 읽기·저장 실패', e);
        }
        enabled = on;
        // 설정을 읽는 동안 세트가 이미 시작됐다면 이제 녹화를 시작한다
        if (on && cur && !cur.started) startRecording(cur);
      })();
      return ready;
    },

    beginSet(exerciseIndex, setIndex, startT) {
      if (enabled === false) return;
      cur = { exerciseIndex, setIndex, started: false, boxes: [] };
      if (trace) {
        cur.devFrames = traceOf(exerciseIndex, setIndex);
        cur.devStartT = startT;
      }
      if (enabled === true) startRecording(cur);
    },

    addFrame(f, epochT) {
      if (!cur || enabled === false) return;
      try {
        const box = boxFromFrame(f);
        if (box) cur.boxes.push({ t: epochT, box });
      } catch (e) {
        warn('상자 계산 실패', e);
      }
    },

    addTraceFrame(f, epochT, exerciseIndex, setIndex) {
      if (!trace || enabled === false) return;
      const frames = traceOf(exerciseIndex, setIndex);
      frames.push(toTraceFrame(f, epochT));
      if (frames.length > MAX_TRACE_FRAMES) frames.shift();
    },

    resetTrace(exerciseIndex, setIndex) {
      // 열린 세트의 devFrames와 같은 배열이라 그 자리에서 비운다
      traceOf(exerciseIndex, setIndex).length = 0;
    },

    async endSet(keep = true) {
      const a = cur;
      const s = session;
      cur = null;
      if (!a || !s) return null;
      try {
        await ready;
        if (enabled !== true) return null;
        const rec = await stopRecording(a);
        if (!keep || !rec) return null;
        const key = setKey(s.sessionId, a.exerciseIndex, a.setIndex);
        await store.putVideo({
          key,
          sessionId: s.sessionId,
          routineId: s.routineId,
          exerciseIndex: a.exerciseIndex,
          setIndex: a.setIndex,
          startedAt: rec.startedAt,
          mimeType: rec.mimeType,
          blob: rec.blob,
          boxes: a.boxes,
          ...(a.devFrames && { devFrames: a.devFrames, devStartT: a.devStartT }),
        });
        // 저장은 끝났으므로 후속 처리(분석 대기열 등)가 던져도 key를 돌려준다
        try {
          onSaved(key);
        } catch (e) {
          warn('세트 영상 저장 뒤 처리 실패', e);
        }
        return key;
      } catch (e) {
        warn('세트 영상 저장 실패', e);
        return null;
      }
    },
  };
}
