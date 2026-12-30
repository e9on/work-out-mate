import { useState, type ReactNode } from 'react';
import type { Storage } from './ports/storage';
import type { MediaStore } from './ports/mediaStore';
import type { AnalysisQueue } from './form/analysisQueue';
import { Home } from './screens/Home';
import { TabBar } from './screens/TabBar';
import { Splash } from './screens/Splash';
import { RoutineEdit } from './screens/RoutineEdit';
import { History } from './screens/History';
import { FormDetail, FormTab } from './screens/FormTab';
import { Coach } from './screens/Coach';
import { SessionDetail } from './screens/SessionDetail';
import { Settings } from './screens/Settings';
import { OssNotices } from './screens/OssNotices';
import { runExport } from './form/exportData';
import { createExportFile } from './platform/exportFile';
import { APP_VERSION } from './appVersion';
import { RepPlayer } from './screens/RepPlayer';
import { WorkoutFlow, type WorkoutFlowDeps } from './workout/WorkoutFlow';
import { LLM_PROBE_ENABLED, LlmProbe } from './screens/LlmProbe';
import type { CoachQueue } from './coach/coachQueue';
import { SCREEN_TABS, type Screen } from './app/screens';
import { useAppServices } from './app/useAppServices';
import { SPLASH_MIN_MS, useSplash } from './app/useSplash';
import { useFirstRun } from './app/useFirstRun';
import { useScreenBack } from './app/useScreenBack';

export { SPLASH_MIN_MS, SPLASH_MAX_WAIT_MS } from './app/useSplash';

export type AppProps = { storage?: Storage; mediaStore?: MediaStore; analysisQueue?: AnalysisQueue; coachQueue?: CoachQueue; workoutDeps?: WorkoutFlowDeps;
  /** 시작 화면 최소 표시 시간(ms). 시험에서만 줄인다. */
  splashMinMs?: number;
};

// 훅은 이 순서로 부른다(effect 순서가 뒤로 가기 처리기 자리를 정한다): 서비스 → 시작 화면 → 첫 실행 → 뒤로 가기
export function App({ workoutDeps, splashMinMs = SPLASH_MIN_MS, ...injected }: AppProps = {}) {
  const { storage, mediaStore, analysisQueue, coachQueue } = useAppServices(injected);
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const { ready, preload } = useSplash(storage, splashMinMs, screen.kind);
  const firstRunDialog = useFirstRun(mediaStore, ready && screen.kind === 'home');
  const goBack = useScreenBack(screen, setScreen);
  const home = () => setScreen({ kind: 'home' });

  if (!ready) return <Splash />;
  const tab = SCREEN_TABS[screen.kind];
  const withTabs = (body: ReactNode) => (
    <div className="with-tabbar">
      {body}
      {tab && <TabBar current={tab} onSelect={(t) => setScreen({ kind: t })} />}
    </div>
  );
  switch (screen.kind) {
    case 'edit':
      return <RoutineEdit key={screen.routine?.id ?? 'new'} storage={storage} routine={screen.routine} onDone={home} />;
    case 'settings':
      return withTabs(
        <Settings
          mediaStore={mediaStore}
          storage={storage}
          onNotices={() => setScreen({ kind: 'notices' })}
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
    case 'notices':
      return <OssNotices onBack={goBack} />;
    case 'llmProbe':
      return LLM_PROBE_ENABLED ? <LlmProbe onBack={goBack} /> : null;
    case 'form':
      return withTabs(<FormTab onOpen={(exercise) => setScreen({ kind: 'formDetail', exercise })} />);
    case 'formDetail':
      return withTabs(<FormDetail key={screen.exercise} exercise={screen.exercise} onBack={goBack} />);
    case 'coach':
      return withTabs(<Coach />);
    case 'history':
      return withTabs(<History storage={storage} onOpen={(sessionId) => setScreen({ kind: 'detail', sessionId })} />);
    case 'detail':
      return (
        <SessionDetail
          storage={storage}
          sessionId={screen.sessionId}
          mediaStore={mediaStore}
          analysisQueue={analysisQueue}
          coachQueue={coachQueue}
          onPlay={(setKey, index) => setScreen({ kind: 'player', sessionId: screen.sessionId, setKey, index })}
          onBack={goBack}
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
          onBack={goBack}
        />
      );
    case 'workout':
      return <WorkoutFlow key={screen.routine.id} routine={screen.routine} storage={storage} mediaStore={mediaStore} analysisQueue={analysisQueue} coachQueue={coachQueue} onHome={home} deps={workoutDeps} />;
    default:
      return withTabs(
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
