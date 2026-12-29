import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Storage } from '../ports/storage';
import type { MediaStore } from '../ports/mediaStore';
import { DEFAULT_SETTINGS, setKey, type AppSettings } from '../form/types';
import { CONSENT_NOTES, CONSENT_TEXT, CONSENT_VERSION, ConsentPrompt } from './ConsentPrompt';
import { DISCLAIMER_LINES } from './disclaimer';
import { ConfirmDialog } from './ConfirmDialog';
import { deleteVideosOf } from '../form/deleteVideos';
import { resolveSettings } from '../form/settings';
import { useSettings } from './useSettings';
import { versionLabel } from '../appVersion';
import { retryText } from '../domain/messages';

export type SettingsProps = {
  mediaStore: MediaStore;
  /** 있으면 영상이 이미 정리된 세트의 클립까지 찾아 지운다 */
  storage?: Storage;
  /** 없으면 내보내기 버튼을 숨긴다. 돌려준 문구(저장 위치·실패 사유)를 화면에 보여 준다 */
  onExport?: () => Promise<string | void> | void;
  /** 설정 목록 끝에 그릴 개발용 항목(탭 바에 가려지지 않도록 화면 안에 둔다) */
  devSlot?: ReactNode;
  /** 오픈소스 라이선스 화면 열기 */
  onNotices?: () => void;
  /** 코치 모델 파일이 있나. 없으면 "코치 모델" 줄을 그리지 않는다 */
  coachModelExists?: () => Promise<boolean>;
};

/** 용량 막대의 기준 최대값(1GB). 모양만 나타낸다 */
const USAGE_METER_MAX = 1024 * 1024 * 1024;

export const formatMegabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)}MB`;

export function Settings({ mediaStore, storage, onExport, devSlot, coachModelExists, onNotices }: SettingsProps) {
  const [usage, setUsage] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'consent' | 'deleteAll' | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportMsg, setExportMsg] = useState('');
  const alive = useRef(true);
  // undefined: 확인 중, 실패하면 없음으로 본다
  const [coachModel, setCoachModel] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    if (!coachModelExists) return;
    let on = true;
    coachModelExists().then(
      (b) => on && setCoachModel(b),
      () => on && setCoachModel(false),
    );
    return () => {
      on = false;
    };
  }, [coachModelExists]);

  const refreshUsage = useCallback(async () => {
    try {
      const n = await mediaStore.usageBytes();
      if (alive.current) setUsage(n);
    } catch {
      if (alive.current) setError(retryText('불러오지 못했습니다.'));
    }
  }, [mediaStore]);

  const { raw, error: loadError, update } = useSettings(mediaStore);
  // 읽기에 실패하면 기본 설정으로 화면을 그리고 오류 문구를 같은 렌더에 보인다
  const settings: AppSettings | null = raw ?? (loadError !== null ? DEFAULT_SETTINGS : null);
  const shownError = error ?? (loadError !== null && raw === null ? retryText('불러오지 못했습니다.') : '');

  useEffect(() => {
    alive.current = true;
    void refreshUsage();
    return () => {
      alive.current = false;
    };
  }, [mediaStore, refreshUsage]);

  /** 바꾼 값만 최신 설정에 합쳐 저장한다(다른 곳에서 바뀐 값을 덮어쓰지 않음) */
  const save = async (patch: Partial<AppSettings>) => {
    try {
      await update((s) => ({ ...s, ...patch }));
      if (alive.current) setError('');
    } catch {
      if (alive.current) setError(retryText('저장하지 못했습니다.'));
    }
  };

  const toggleVideo = (on: boolean) => {
    if (!settings) return;
    // 동의 여부를 한 번도 묻지 않았다면 처음 켤 때 안내를 먼저 보여 준다
    if (on && settings.consent === null) setDialog('consent');
    else void save({ videoEnabled: on });
  };

  const confirmConsent = async (agreed: boolean) => {
    if (!settings) return;
    setDialog(null);
    await save({ videoEnabled: true, consent: { agreed, version: CONSENT_VERSION, at: Date.now() } });
  };

  const toggleConsent = (on: boolean) => {
    if (!settings) return;
    void save({ consent: { agreed: on, version: CONSENT_VERSION, at: Date.now() } });
  };

  const deleteAll = async () => {
    setDialog(null);
    setBusy(true);
    try {
      const keys = new Set(await mediaStore.listVideoKeys());
      if (storage) {
        for (const s of await storage.listSessions()) for (const st of s.sets) keys.add(setKey(s.id, st.exerciseIndex, st.setIndex));
      }
      await deleteVideosOf(mediaStore, [...keys]);
      if (alive.current) setError('');
    } catch {
      if (alive.current) setError(retryText('영상을 지우지 못했습니다.'));
    }
    await refreshUsage();
    if (alive.current) setBusy(false);
  };

  const runExport = async () => {
    if (!onExport) return;
    setBusy(true);
    setExportMsg('');
    try {
      const msg = await onExport();
      if (alive.current) setExportMsg(msg ?? '');
    } catch {
      if (alive.current) setExportMsg(retryText('내보내지 못했습니다.'));
    }
    if (alive.current) setBusy(false);
  };

  const resolved = settings && resolveSettings(settings);
  const agreed = resolved?.consentAgreed ?? false;

  return (
    <main className="screen settings">
      <h1 className="settings-title">설정</h1>
      {shownError && (
        <p role="alert" className="error-text">
          {shownError}
        </p>
      )}
      {settings && (
        <>
          <p className="label settings-group">영상과 자세 분석</p>
          <label className="list-item settings-row">
            <span className="settings-name">
              <span id="sw-video">영상 저장</span>
              <span id="sw-video-sub" className="label settings-sub">영상은 폰 안에만 저장되고, 운동이 끝난 뒤 자세 분석에 쓰입니다. 끄면 그 뒤 운동은 녹화하지 않습니다.</span>
            </span>
            <input type="checkbox" role="switch" className="switch" aria-labelledby="sw-video" aria-describedby="sw-video-sub" checked={settings.videoEnabled} onChange={(e) => toggleVideo(e.target.checked)} />
          </label>
          <label className="list-item settings-row">
            <span className="settings-name">
              <span id="sw-consent">AI 개선에 데이터 제공</span>
              <span id="sw-consent-text" className="label settings-sub">
                {CONSENT_TEXT}
              </span>
              {CONSENT_NOTES.map((n, i) => (
                <span key={n} id={`sw-consent-note-${i}`} className="label settings-sub">
                  {n}
                </span>
              ))}
            </span>
            <input type="checkbox" role="switch" className="switch" aria-labelledby="sw-consent" aria-describedby={`sw-consent-text ${CONSENT_NOTES.map((_, i) => `sw-consent-note-${i}`).join(' ')}`} checked={agreed} onChange={(e) => toggleConsent(e.target.checked)} />
          </label>
          {settings.consent !== null && !agreed && <p className="label settings-note">이미 내보낸 파일은 지울 수 없습니다.</p>}
          {(resolved?.placementHidden.length ?? 0) > 0 && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void save({ placementHidden: [] })}>
              카메라 배치 안내 다시 보기
            </button>
          )}

          {coachModelExists && coachModel !== undefined && (
            <>
              <p className="label settings-group">코치</p>
              <div className="list-item settings-row settings-row-static">
                <span className="settings-name">코치 모델</span>
                <span className="label settings-value">{coachModel ? '준비됨' : '없음 — 정해진 문장으로 말합니다'}</span>
              </div>
            </>
          )}

          <p className="label settings-group">저장 공간</p>
          <div className="list-item settings-usage">
            <span className="settings-usage-num">
              영상 용량 <span className="num">{usage === null ? '-' : formatMegabytes(usage)}</span>
            </span>
            {usage !== null && <meter className="usage-meter" min={0} max={USAGE_METER_MAX} value={Math.min(usage, USAGE_METER_MAX)} aria-label="영상 용량" />}
          </div>
          {onExport && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void runExport()}>
              학습 데이터 내보내기
            </button>
          )}
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setDialog('deleteAll')}>
            영상 전체 삭제
          </button>
          {exportMsg && (
            <p role="status" className="label settings-note">
              {exportMsg}
            </p>
          )}
        </>
      )}
      {dialog === 'consent' && <ConsentPrompt onConfirm={(a) => void confirmConsent(a)} onCancel={() => setDialog(null)} />}
      {dialog === 'deleteAll' && (
        <ConfirmDialog
          title="영상 전체 삭제"
          message="저장된 영상을 모두 지우겠습니까? 분석 결과와 맞음/틀림 표시는 남습니다."
          confirmLabel="삭제"
          onConfirm={() => void deleteAll()}
          onCancel={() => setDialog(null)}
        />
      )}
      <p className="label settings-group">이용 안내</p>
      {DISCLAIMER_LINES.map((l) => (
        <p key={l} className="label settings-note">
          {l}
        </p>
      ))}
      {onNotices && (
        <button type="button" className="btn btn-ghost" onClick={onNotices}>
          오픈소스 라이선스
        </button>
      )}
      <p className="label settings-version">{versionLabel()}</p>
      {devSlot}
    </main>
  );
}
