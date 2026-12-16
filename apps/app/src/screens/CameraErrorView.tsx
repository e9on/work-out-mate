import type { EngineView } from '../workout/engine';

export type CameraErrorViewProps = { kind: NonNullable<EngineView['cameraError']>; onRetry: () => void; onHome: () => void };

const MESSAGE: Record<CameraErrorViewProps['kind'], { title: string; desc: string }> = {
  denied: { title: '카메라 권한이 필요합니다', desc: '설정에서 카메라를 허용한 뒤 다시 시도해 주시길 바랍니다' },
  notFound: { title: '카메라를 찾을 수 없습니다', desc: '카메라가 연결되어 있는지 확인하시길 바랍니다' },
  other: { title: '카메라를 켜지 못했습니다', desc: '잠시 뒤 다시 시도해 주시길 바랍니다' },
};

/** 카메라를 켜지 못했을 때: 이유별 문구, 다시 시도, 홈으로 */
export function CameraErrorView({ kind, onRetry, onHome }: CameraErrorViewProps) {
  return (
    <section className="screen camera-error" aria-label="카메라 오류">
      <div className="camera-error-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23 7l-7 5 7 5V7z" />
          <rect x="1" y="5" width="15" height="14" rx="2" />
          <line x1="2" y1="22" x2="22" y2="2" />
        </svg>
      </div>
      <div className="camera-error-msg" role="alert">
        <h1 className="camera-error-text">{MESSAGE[kind].title}</h1>
        <p className="camera-error-desc">{MESSAGE[kind].desc}</p>
      </div>
      <div className="camera-error-actions">
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          다시 시도
        </button>
        <button type="button" className="btn btn-ghost" onClick={onHome}>
          홈으로
        </button>
      </div>
    </section>
  );
}
