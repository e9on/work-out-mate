import { useEffect, useState, type ReactNode } from 'react';
import type { MediaStore } from '../ports/mediaStore';
import type { AppSettings } from '../form/types';
import { CONSENT_VERSION, ConsentPrompt } from '../screens/ConsentPrompt';
import { resolveSettings } from '../form/settings';
import { useSettings } from '../screens/useSettings';

/**
 * 처음 켤 때 영상 저장 안내: 동의 여부를 정한 적도, 안내를 본 적도 없으면 홈에서 한 번 보여 준다.
 * 홈으로 올 때마다 최신 설정으로 다시 판단한다(설정 화면에서 먼저 켰다면 묻지 않음).
 * 설정을 읽지 못하면(저장소 오류) 묻지 않는다. 설정 화면에서 언제든 켤 수 있다.
 * 보일 안내 창을 돌려준다(없으면 false).
 */
export function useFirstRun(mediaStore: MediaStore, atHome: boolean): ReactNode {
  const [firstRun, setFirstRun] = useState(false);
  // 홈에 올 때마다 다시 읽으므로 처음 자동으로 읽지 않는다
  const { reload, update, error: loadError } = useSettings(mediaStore, { autoRead: false });
  useEffect(() => {
    if (!atHome) {
      setFirstRun(false);
      return;
    }
    let alive = true;
    reload().then((s) => {
      if (s && alive) {
        const r = resolveSettings(s);
        setFirstRun(s.consent === null && !r.firstRunPrompted);
      }
    });
    return () => {
      alive = false;
    };
  }, [atHome, reload]);
  useEffect(() => {
    if (loadError !== null) console.warn('설정을 읽지 못해 첫 실행 안내를 건너뜀', loadError);
  }, [loadError]);
  // 닫을 때 최신 설정을 다시 읽어 병합한다. 그 사이 동의 여부가 정해졌으면 그 값을 덮어쓰지 않는다.
  const finishFirstRun = (pick: (s: AppSettings) => AppSettings) => {
    setFirstRun(false);
    update((latest) => (latest.consent === null ? pick(latest) : { ...latest, firstRunPrompted: true })).catch((e) => console.warn('첫 실행 안내 결과 저장 실패', e));
  };
  return (
    firstRun && (
      <ConsentPrompt
        cancelLabel="영상 없이 쓰기"
        firstRun
        onConfirm={(agreed) =>
          finishFirstRun((s) => ({ ...s, videoEnabled: true, consent: { agreed, version: CONSENT_VERSION, at: Date.now() }, firstRunPrompted: true }))
        }
        onCancel={() => finishFirstRun((s) => ({ ...s, firstRunPrompted: true }))}
      />
    )
  );
}
