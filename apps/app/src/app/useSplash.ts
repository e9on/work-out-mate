import { useEffect, useState } from 'react';
import type { Storage } from '../ports/storage';
import type { HomeProps } from '../screens/Home';
import type { Screen } from './screens';

/** 시작 화면을 최소한 이 시간(ms)은 보여 준다 */
export const SPLASH_MIN_MS = 600;
/** 데이터 읽기가 끝나지 않을 때 시작 화면에서 기다리는 최대 시간(ms) */
export const SPLASH_MAX_WAIT_MS = 3000;

/**
 * 시작 화면: 루틴·기록 읽기가 끝나고(실패해도, 최대 3초까지만 기다림) 최소 시간이 지나면 넘어간다. 오류 표시는 홈이 다시 읽어서 한다.
 * 읽기에 성공하면 그 데이터를 처음 홈에 넘겨 홈이 빈 화면으로 깜빡이지 않게 한다(홈을 떠나면 버린다).
 */
export function useSplash(storage: Storage, splashMinMs: number, screenKind: Screen['kind']): { ready: boolean; preload: HomeProps['initial'] } {
  const [ready, setReady] = useState(false);
  const [preload, setPreload] = useState<HomeProps['initial']>(undefined);
  useEffect(() => {
    let alive = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const both = Promise.all([storage.listRoutines(), storage.listSessions()]);
    const reads = Promise.race([both.then(([routines, sessions]) => ({ routines, sessions })), wait(SPLASH_MAX_WAIT_MS).then(() => undefined)]);
    Promise.allSettled([reads, wait(splashMinMs)]).then(([r]) => {
      if (!alive) return;
      if (r.status === 'fulfilled' && r.value) setPreload(r.value);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [storage, splashMinMs]);
  // 미리 읽은 데이터는 처음 홈에만 쓴다. 다른 화면에서 루틴·기록이 바뀔 수 있으니 홈을 떠나면 버린다.
  useEffect(() => {
    if (screenKind !== 'home') setPreload(undefined);
  }, [screenKind]);
  return { ready, preload };
}
