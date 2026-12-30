import { REST_EXTEND_MS, REST_MAX_MS, type EngineView } from '../workout/engine';
import { weightFieldLabel, type Routine, type ShortEnd } from '@wom/core';
import { itemEquipment, exerciseName, setTitle, targetText, itemVariant } from '../domain/format';
import { sideFacing } from '../domain/phrases';
import { useState } from 'react';
import { ExerciseFigure } from './ExerciseFigure';
import { FormGuide } from './FormGuide';
import { ShortEndCard } from './ShortEndCard';
import { guideImagesFor } from '../guide/guideImages';

export type RestProps = {
  view: EngineView;
  /** 있으면 다음 세트 이름에 루틴의 도구를 쓴다(없으면 운동의 기본 도구) */
  routine?: Routine;
  onSkipRest: () => void;
  onPause: () => void;
  onResume: () => void;
  onExtendRest: () => void;
  /** 다음 세트 무게를 ±5kg 바꾼다(운동 중 바꾼 값은 그 세트에만 적용) */
  onAdjustWeight: (delta: 1 | -1) => void;
  /** 목표 전에 끝난 방금 세트(view.shortEndAsk)를 어떻게 끝냈는지 남긴다 */
  onShortEnd: (logIndex: number, shortEnd: ShortEnd) => void;
};

const RADIUS = 88;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * 쉬는 시간 화면: 원형 막대(남은 비율)와 가운데 남은 초(올림, restTick마다 엔진이 알려 매초 갱신),
 * 방금 세트가 실패 질문 대상이면 위에 실패 지점에서 끝났는지 묻는 카드,
 * 다음 세트와 그 운동의 사진(시작·끝, 못 읽으면 막대 그림)과 "올바른 자세 보기", 바로 시작, +30초(남은 시간 10분까지), 일시정지.
 */
export function Rest({ view, routine, onSkipRest, onPause, onResume, onExtendRest, onAdjustWeight, onShortEnd }: RestProps) {
  const ask = view.shortEndAsk;
  const rest = view.rest;
  const sec = rest ? Math.max(0, Math.ceil(rest.remainingMs / 1000)) : 0;
  const ratio = rest && rest.totalMs > 0 ? Math.min(1, Math.max(0, rest.remainingMs / rest.totalMs)) : 0;
  const next = rest?.next;
  const re = next ? routine?.exercises[next.exerciseIndex] : undefined;
  const nextItem = next ? (re && re.exercise === next.exercise ? re : { exercise: next.exercise }) : undefined;
  // 한쪽 운동의 왼쪽 하위 세트 뒤: 쉬는 시간이 아니라 반대쪽으로 바꾸는 짧은 대기
  const switching = rest?.switchSide === true;
  const [guideOpen, setGuideOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState<string | null>(null);
  const nextEq = nextItem ? itemEquipment(nextItem) : undefined;
  // 무게 칸 이름(루틴 편집과 같은 말에서 단위를 뺀다). 못 얻으면 '무게'
  const weightName = (nextItem && nextEq ? weightFieldLabel(nextItem.exercise, nextEq) : null)?.replace('(kg)', '') ?? '무게';
  const photos = nextItem ? guideImagesFor(nextItem.exercise, nextEq).frames : [];
  const photoKey = nextItem ? `${nextItem.exercise}-${nextEq}` : '';
  return (
    <section className="rest screen" aria-label={switching ? '반대쪽으로 바꾸기' : '쉬는 시간'}>
      <p className="label rest-label">{view.paused ? '일시정지' : switching ? '반대쪽' : '쉬는 시간'}</p>
      {ask && <ShortEndCard metTarget={ask.metTarget} value={ask.shortEnd} onChoose={(v) => onShortEnd(ask.logIndex, v)} />}
      {switching && (
        <div className="rest-switch">
          <p className="rest-switch-title">반대쪽으로 바꾸시길 바랍니다</p>
          <p className="rest-switch-hint">{sideFacing(next?.exercise, '오른쪽')}</p>
        </div>
      )}
      <div className="rest-ring" role="img" aria-label={switching ? `반대쪽으로 바꾸기까지 ${sec}초` : `남은 쉬는 시간 ${sec}초`}>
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
          <span className="rest-next-text">{`${setTitle(nextItem!, next.setIndex)} · ${targetText(next.target)}`}</span>
          {view.nextWeightKg !== null && (
            <span className="label rest-weight-name">{weightName}</span>
          )}
          {view.nextWeightKg !== null && (
            <div className="rest-weight">
              <button type="button" className="btn btn-ghost btn-sm" aria-label="다음 세트 무게 5kg 빼기" disabled={view.nextWeightKg <= 0} onClick={() => onAdjustWeight(-1)}>
                -5
              </button>
              <span className="num rest-weight-value">{`${view.nextWeightKg} kg`}</span>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="다음 세트 무게 5kg 더하기" disabled={view.nextWeightKg >= 500} onClick={() => onAdjustWeight(1)}>
                +5
              </button>
            </div>
          )}
        </div>
      )}
      {nextItem &&
        (photoFailed === photoKey ? (
          <ExerciseFigure className="rest-figure" exercise={nextItem.exercise} equipment={nextEq} label={exerciseName(nextItem)} />
        ) : (
          <div className={photos.length > 1 ? 'rest-photos' : 'rest-photos rest-photos-one'}>
            {photos.map((f) => (
              <img key={f.src} src={f.src} alt={`${exerciseName(nextItem)} ${f.label}`} decoding="async" onError={() => setPhotoFailed(photoKey)} />
            ))}
          </div>
        ))}
      {nextItem && (
        <button type="button" className="btn btn-ghost btn-sm rest-guide" onClick={() => setGuideOpen(true)}>
          올바른 자세 보기
        </button>
      )}
      {guideOpen && nextItem && (
        <FormGuide
          exercise={nextItem.exercise}
          equipment={nextEq}
          variant={itemVariant(nextItem)}
          onClose={() => setGuideOpen(false)}
        />
      )}
      <div className="rest-actions">
        <button type="button" className="btn btn-primary" onClick={onSkipRest}>
          바로 시작
        </button>
        <div className="rest-actions-row">
          {!switching && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="30초 더 쉬기"
              disabled={!rest || rest.remainingMs + REST_EXTEND_MS > REST_MAX_MS}
              onClick={onExtendRest}
            >
              +30초
            </button>
          )}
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
