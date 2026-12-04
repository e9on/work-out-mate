import { REST_EXTEND_MS, REST_MAX_MS, type EngineView } from '../workout/engine';
import { EXERCISE_NAMES } from '../domain/validate';
import { targetText } from '../domain/format';

export type RestProps = {
  view: EngineView;
  onSkipRest: () => void;
  onPause: () => void;
  onResume: () => void;
  onExtendRest: () => void;
};

const RADIUS = 88;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * 쉬는 시간 화면: 원형 막대(남은 비율)와 가운데 남은 초(올림, restTick마다 엔진이 알려 매초 갱신),
 * 다음 세트, 바로 시작, +10초(남은 시간 10분까지), 일시정지.
 */
export function Rest({ view, onSkipRest, onPause, onResume, onExtendRest }: RestProps) {
  const rest = view.rest;
  const sec = rest ? Math.max(0, Math.ceil(rest.remainingMs / 1000)) : 0;
  const ratio = rest && rest.totalMs > 0 ? Math.min(1, Math.max(0, rest.remainingMs / rest.totalMs)) : 0;
  const next = rest?.next;
  return (
    <section className="rest screen" aria-label="쉬는 시간">
      <p className="label rest-label">{view.paused ? '일시정지' : '쉬는 시간'}</p>
      <div className="rest-ring">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle className="rest-ring-track" cx="100" cy="100" r={RADIUS} fill="none" strokeWidth="10" />
          <circle
            className="rest-ring-bar"
            cx="100"
            cy="100"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
            transform="rotate(-90 100 100)"
            strokeDasharray={`${CIRCUMFERENCE * ratio} ${CIRCUMFERENCE}`}
          />
        </svg>
        <span className="num rest-count">{sec}</span>
      </div>
      {next && (
        <div className="list-item rest-next">
          <span className="label rest-next-label">다음</span>
          <span className="rest-next-text">{`${EXERCISE_NAMES[next.exercise]} ${next.setIndex + 1}세트 · ${targetText(next.target)}`}</span>
        </div>
      )}
      <div className="rest-actions">
        <button type="button" className="btn btn-primary" onClick={onSkipRest}>
          바로 시작
        </button>
        <div className="rest-actions-row">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="10초 더 쉬기"
            disabled={!rest || rest.remainingMs + REST_EXTEND_MS > REST_MAX_MS}
            onClick={onExtendRest}
          >
            +10초
          </button>
          {view.paused ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onResume}>
              다시 시작
            </button>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onPause}>
              일시정지
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
