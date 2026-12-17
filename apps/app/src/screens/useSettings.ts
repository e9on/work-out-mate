import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaStore } from '../ports/mediaStore';
import type { AppSettings } from '../form/types';
import { updateSettings } from '../form/updateSettings';

export type UseSettings = {
  /** 마지막으로 읽거나 저장한 설정. 아직 못 읽었거나 읽기에 실패했으면 null */
  raw: AppSettings | null;
  /** 읽기에 실패했을 때의 오류(없으면 null). 어떻게 처리할지는 화면이 정한다 */
  error: unknown;
  /** 다시 읽는다. 실패하면 null을 돌려준다 */
  reload(): Promise<AppSettings | null>;
  /** 최신 설정을 다시 읽어 fn으로 바꾼 뒤 저장한다(updateSettings 그대로). 화면의 raw도 저장한 값으로 맞춘다 */
  update(fn: (s: AppSettings) => AppSettings): Promise<AppSettings>;
};

/**
 * 화면의 설정 접근. autoRead(기본 true)면 처음 그려질 때 한 번 읽는다.
 * 읽는 시점을 화면이 직접 정해야 하면 autoRead: false로 두고 reload를 원하는 때에 부른다.
 */
export function useSettings(store: MediaStore | undefined, opts: { autoRead?: boolean } = {}): UseSettings {
  const autoRead = opts.autoRead ?? true;
  const [raw, setRaw] = useState<AppSettings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback((): Promise<AppSettings | null> => {
    if (!store) return Promise.resolve(null);
    return store.getSettings().then(
      (s) => {
        if (mounted.current) {
          setRaw(s);
          setError(null);
        }
        return s;
      },
      (e) => {
        if (mounted.current) setError(e ?? true);
        return null;
      },
    );
  }, [store]);

  useEffect(() => {
    if (autoRead) void reload();
  }, [autoRead, reload]);

  const update = useCallback(
    async (fn: (s: AppSettings) => AppSettings): Promise<AppSettings> => {
      if (!store) throw new Error('설정 저장소가 없습니다');
      const next = await updateSettings(store, fn);
      if (mounted.current) setRaw(next);
      return next;
    },
    [store],
  );

  return { raw, error, reload, update };
}
