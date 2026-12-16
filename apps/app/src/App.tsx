import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Routine } from '@wom/core';
import type { Storage } from './ports/storage';
import type { MediaStore } from './ports/mediaStore';
import { createAnalysisQueue, type AnalysisQueue } from './form/analysisQueue';
import type { FormPoseModel } from './ports/formPose';
import { createVideoFrameReader } from './platform/videoFrameReader';
import { createIdbMediaStore } from './storage/idbMediaStore';
import { createIdbStorage } from './storage/idbStorage';
import { Home, type HomeProps } from './screens/Home';
import { TabBar, type Tab } from './screens/TabBar';
import { Splash } from './screens/Splash';
import { RoutineEdit } from './screens/RoutineEdit';
import { History } from './screens/History';
import { SessionDetail } from './screens/SessionDetail';
import { Settings } from './screens/Settings';
import { CONSENT_VERSION, ConsentPrompt } from './screens/ConsentPrompt';
import { runExport } from './form/exportData';
import { createExportFile } from './platform/exportFile';
import { APP_VERSION } from './appVersion';
import { RepPlayer } from './screens/RepPlayer';
import type { AppSettings, SetKey } from './form/types';
import { WorkoutFlow, type WorkoutFlowDeps } from './workout/WorkoutFlow';
import { useBackHandler } from './platform/backButton';
import { LLM_PROBE_ENABLED, LlmProbe } from './screens/LlmProbe';
import { createCoachQueue, type CoachQueue } from './coach/coachQueue';
import { COACH_MODEL_PATH } from './coach/coachModel';
import { createLlmEngine } from './platform/llm';
import { updateSettings } from './form/updateSettings';

// 라우터 라이브러리 없이 상태 하나로 화면을 고른다.
type Screen =
  | { kind: 'home' }
  | { kind: 'edit'; routine?: Routine }
  | { kind: 'history' }
  | { kind: 'settings' }
  | { kind: 'detail'; sessionId: string }
  | { kind: 'player'; sessionId: string; setKey: SetKey; index: number }
  | { kind: 'workout'; routine: Routine }
  /** 개발용 LLM 확인 화면(LLM_PROBE_ENABLED일 때만) */
  | { kind: 'llmProbe' };

/** 시작 화면을 최소한 이 시간(ms)은 보여 준다 */
export const SPLASH_MIN_MS = 600;
/** 데이터 읽기가 끝나지 않을 때 시작 화면에서 기다리는 최대 시간(ms) */
export const SPLASH_MAX_WAIT_MS = 3000;

export type AppProps = { storage?: Storage; mediaStore?: MediaStore; analysisQueue?: AnalysisQueue; coachQueue?: CoachQueue; workoutDeps?: WorkoutFlowDeps;
  /** 시작 화면 최소 표시 시간(ms). 시험에서만 줄인다. */
  splashMinMs?: number;
};

/** onnxruntime-web은 크니 첫 화면 번들에 넣지 않고, 분석이 처음 필요할 때 불러온다 */
const loadFormModel = async (): Promise<FormPoseModel> => (await import('./platform/rtmposeOrt')).createRtmposeModel();

export function App({ storage: injected, mediaStore: injectedMedia, analysisQueue: injectedQueue, coachQueue: injectedCoach, workoutDeps, splashMinMs = SPLASH_MIN_MS }: AppProps = {}) {
  const [storage] = useState<Storage>(() => injected ?? createIdbStorage());
  const [mediaStore] = useState<MediaStore>(() => injectedMedia ?? createIdbMediaStore());
  // 기록 화면용: 스쿼트 외 운동의 분석을 가린다(화면이 아직 스쿼트만 그릴 줄 안다). 녹화·분석·내보내기·정리는 mediaStore를 그대로 쓴다
  const [analysisQueue] = useState<AnalysisQueue>(
    () => injectedQueue ?? createAnalysisQueue({ store: mediaStore, storage, model: loadFormModel, reader: createVideoFrameReader(), now: () => Date.now() }),
  );
  // 앱을 켤 때 분석이 안 끝난 세트 영상을 이어서 분석한다
  useEffect(() => {
    analysisQueue.resumePending().catch((e) => console.warn('분석 이어서 하기 실패', e));
  }, [analysisQueue]);
  // 코치 대기열: 분석이 끝난 뒤 운동별 코치 말을 만든다(웹·시험처럼 엔진이 없으면 정해진 문장으로 저장된다)
  const [coachQueue] = useState<CoachQueue>(
    () => injectedCoach ?? createCoachQueue({ storage, store: mediaStore, analysis: analysisQueue, engine: () => createLlmEngine(), now: () => Date.now() }),
  );
  useEffect(() => {
    coachQueue.resumePending().catch((e) => console.warn('코치 말 이어서 만들기 실패', e));
  }, [coachQueue]);
  const coachModelExists = useCallback(async () => {
    try {
      return await createLlmEngine().fileExists(COACH_MODEL_PATH);
    } catch {
      return false;
    }
  }, []);
  // 시작 화면: 루틴·기록 읽기가 끝나고(실패해도, 최대 3초까지만 기다림) 최소 시간이 지나면 넘어간다. 오류 표시는 홈이 다시 읽어서 한다.
  // 읽기에 성공하면 그 데이터를 처음 홈에 넘겨 홈이 빈 화면으로 깜빡이지 않게 한다(홈을 떠나면 버린다).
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
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  // 미리 읽은 데이터는 처음 홈에만 쓴다. 다른 화면에서 루틴·기록이 바뀔 수 있으니 홈을 떠나면 버린다.
  useEffect(() => {
    if (screen.kind !== 'home') setPreload(undefined);
  }, [screen.kind]);
  // 처음 켤 때 영상 저장 안내: 동의 여부를 정한 적도, 안내를 본 적도 없으면 홈에서 한 번 보여 준다.
  // 홈으로 올 때마다 최신 설정으로 다시 판단한다(설정 화면에서 먼저 켰다면 묻지 않음).
  // 설정을 읽지 못하면(저장소 오류) 묻지 않는다. 설정 화면에서 언제든 켤 수 있다.
  const [firstRun, setFirstRun] = useState(false);
  const atHome = ready && screen.kind === 'home';
  useEffect(() => {
    if (!atHome) {
      setFirstRun(false);
      return;
    }
    let alive = true;
    mediaStore.getSettings().then(
      (s) => {
        if (alive) setFirstRun(s.consent === null && !s.firstRunPrompted);
      },
      (e) => console.warn('설정을 읽지 못해 첫 실행 안내를 건너뜀', e),
    );
    return () => {
      alive = false;
    };
  }, [atHome, mediaStore]);
  // 닫을 때 최신 설정을 다시 읽어 병합한다. 그 사이 동의 여부가 정해졌으면 그 값을 덮어쓰지 않는다.
  const finishFirstRun = (pick: (s: AppSettings) => AppSettings) => {
    setFirstRun(false);
    updateSettings(mediaStore, (latest) => (latest.consent === null ? pick(latest) : { ...latest, firstRunPrompted: true })).catch((e) => console.warn('첫 실행 안내 결과 저장 실패', e));
  };
  const firstRunDialog = firstRun && (
    <ConsentPrompt
      cancelLabel="영상 없이 쓰기"
      onConfirm={(agreed) =>
        finishFirstRun((s) => ({ ...s, videoEnabled: true, consent: { agreed, version: CONSENT_VERSION, at: Date.now() }, firstRunPrompted: true }))
      }
      onCancel={() => finishFirstRun((s) => ({ ...s, firstRunPrompted: true }))}
    />
  );
  // 폰 뒤로 가기: 화면마다 바로 위 화면으로. 홈은 처리하지 않아 앱 기본 동작(뒤로 보냄)으로 넘긴다.
  // 운동 중에는 WorkoutFlow·Workout이 위에서 먼저 받고, 넘어오면 아무것도 하지 않는다(운동이 끊기지 않게).
  useBackHandler(() => {
    switch (screen.kind) {
      case 'home':
        return false;
      case 'detail':
        setScreen({ kind: 'history' });
        return true;
      case 'player':
        setScreen({ kind: 'detail', sessionId: screen.sessionId });
        return true;
      case 'workout':
        return true;
      case 'llmProbe':
        setScreen({ kind: 'settings' });
        return true;
      default:
        setScreen({ kind: 'home' });
        return true;
    }
  });
  const [nextOrder, setNextOrder] = useState(0);
  const home = () => setScreen({ kind: 'home' });

  // 편집 화면에 넘길 order: 기존 루틴 order의 최댓값 + 1(없으면 0)
  const editing = screen.kind === 'edit';
  useEffect(() => {
    if (!editing) return;
    let alive = true;
    storage.listRoutines().then((rs) => {
      if (alive) setNextOrder(rs.length === 0 ? 0 : Math.max(...rs.map((r) => r.order)) + 1);
    }, () => undefined);
    return () => {
      alive = false;
    };
  }, [editing, storage]);

  if (!ready) return <Splash />;
  const withTabs = (tab: Tab, body: ReactNode) => (
    <div className="with-tabbar">
      {body}
      <TabBar current={tab} onSelect={(t) => setScreen({ kind: t })} />
    </div>
  );
  switch (screen.kind) {
    case 'edit':
      return <RoutineEdit key={screen.routine?.id ?? 'new'} storage={storage} routine={screen.routine} nextOrder={nextOrder} onDone={home} />;
    case 'settings':
      return withTabs(
        'settings',
        <Settings
          mediaStore={mediaStore}
          storage={storage}
          coachModelExists={coachModelExists}
          onExport={() => runExport({ storage, store: mediaStore, appVersion: APP_VERSION, file: createExportFile() })}
          devSlot={
            // 개발용 LLM 확인 화면 진입 버튼(LLM_PROBE_ENABLED일 때만)
            LLM_PROBE_ENABLED ? (
              <button type="button" className="btn btn-ghost" onClick={() => setScreen({ kind: 'llmProbe' })}>
                LLM 확인(개발용)
              </button>
            ) : undefined
          }
        />,
      );
    case 'llmProbe':
      return LLM_PROBE_ENABLED ? <LlmProbe onBack={() => setScreen({ kind: 'settings' })} /> : null;
    case 'history':
      return withTabs('history', <History storage={storage} onOpen={(sessionId) => setScreen({ kind: 'detail', sessionId })} />);
    case 'detail':
      return (
        <SessionDetail
          storage={storage}
          sessionId={screen.sessionId}
          mediaStore={mediaStore}
          analysisQueue={analysisQueue}
          coachQueue={coachQueue}
          onPlay={(setKey, index) => setScreen({ kind: 'player', sessionId: screen.sessionId, setKey, index })}
          onBack={() => setScreen({ kind: 'history' })}
        />
      );
    case 'player':
      return (
        <RepPlayer
          key={`${screen.setKey}#${screen.index}`}
          store={mediaStore}
          storage={storage}
          sessionId={screen.sessionId}
          setKey={screen.setKey}
          index={screen.index}
          onBack={() => setScreen({ kind: 'detail', sessionId: screen.sessionId })}
        />
      );
    case 'workout':
      return <WorkoutFlow key={screen.routine.id} routine={screen.routine} storage={storage} mediaStore={mediaStore} analysisQueue={analysisQueue} coachQueue={coachQueue} onHome={home} deps={workoutDeps} />;
    default:
      return withTabs(
        'home',
        <>
          <Home
            storage={storage}
            initial={preload}
            onStart={(routine) => setScreen({ kind: 'workout', routine })}
            onEdit={(routine) => setScreen({ kind: 'edit', routine })}
          />
          {firstRunDialog}
        </>,
      );
  }
}
