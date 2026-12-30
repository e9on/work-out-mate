import type { Recorder } from '../form/setCapture';

const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
const VIDEO_BITS_PER_SECOND = 2_500_000;

/**
 * MediaRecorder로 카메라 스트림을 녹화한다. 지원하지 않거나 스트림이 없으면 null을 돌려준다(세트 진행에는 영향 없음).
 * now는 epoch ms. startedAt은 녹화 시작 시각이다.
 */
export function createMediaRecorder(getStream: () => MediaStream | null, now: () => number): Recorder | null {
  if (typeof MediaRecorder === 'undefined') return null;
  /**
   * 녹화 하나의 상태. stop 뒤 onstop이 늦게 와도 다음 녹화가 바로 시작될 수 있어(개발판은 쉬는 시간 0초·건너뛰기 직후),
   * 조각·시작 시각·형식을 녹화마다 따로 둔다
   */
  type Take = { r: MediaRecorder; chunks: Blob[]; startedAt: number; mimeType: string };
  let take: Take | null = null;

  return {
    start() {
      try {
        const stream = getStream();
        if (!stream || take) return false;
        const picked = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
        const r = new MediaRecorder(stream, {
          ...(picked ? { mimeType: picked } : {}),
          videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
        });
        const t: Take = { r, chunks: [], startedAt: now(), mimeType: r.mimeType || picked || 'video/webm' };
        r.ondataavailable = (e) => {
          if (e.data.size > 0) t.chunks.push(e.data);
        };
        r.start();
        take = t;
        return true;
      } catch {
        take = null;
        return false;
      }
    },
    stop() {
      const t = take;
      take = null;
      if (!t) return Promise.resolve(null);
      const { r } = t;
      return new Promise((resolve) => {
        r.onstop = () => {
          resolve(t.chunks.length > 0 ? { blob: new Blob(t.chunks, { type: t.mimeType }), mimeType: t.mimeType, startedAt: t.startedAt } : null);
        };
        r.onerror = () => resolve(null);
        try {
          if (r.state === 'inactive') r.onstop?.(new Event('stop'));
          else r.stop();
        } catch {
          resolve(null);
        }
      });
    },
  };
}
