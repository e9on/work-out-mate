import type { MediaStore } from '../ports/mediaStore';
import type { SetKey } from './types';

/** 세트마다 영상 → 클립 순서로 지운다. 분석·라벨은 남긴다. 오류는 호출부가 처리한다 */
export async function deleteVideosOf(store: MediaStore, keys: readonly SetKey[]): Promise<void> {
  for (const k of keys) {
    await store.deleteVideo(k);
    await store.deleteClipsOfSet(k);
  }
}
