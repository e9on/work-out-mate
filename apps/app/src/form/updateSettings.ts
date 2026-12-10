import type { MediaStore } from '../ports/mediaStore';
import type { AppSettings } from './types';

/**
 * 설정 쓰기 한 곳: 최신 설정을 다시 읽어 fn으로 바꾼 뒤 저장하고, 저장한 값을 돌려준다.
 * 화면마다 들고 있던 옛 설정 전체로 덮어써서 다른 곳에서 바꾼 값을 잃지 않게 한다.
 */
export async function updateSettings(store: Pick<MediaStore, 'getSettings' | 'putSettings'>, fn: (s: AppSettings) => AppSettings): Promise<AppSettings> {
  const next = fn(await store.getSettings());
  await store.putSettings(next);
  return next;
}
