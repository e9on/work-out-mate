import type { SetVideo } from '../form/types';

export interface ClipCutter {
  /** video 안의 [fromMs, toMs] 구간을 잘라 돌려준다. 이 기기에서 못 자르면 null */
  cut(video: SetVideo, fromMs: number, toMs: number): Promise<{ blob: Blob; mimeType: string } | null>;
}
