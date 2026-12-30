import { useState } from 'react';
import { asksShortEnd, metRepsTarget, type ShortEnd, type WorkoutSession } from '@wom/core';
import type { Storage } from '../ports/storage';
import { setTitle } from '../domain/format';
import { retryText } from '../domain/messages';
import type { AnalysisQueue } from '../form/analysisQueue';
import type { SetKey } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';
import type { CoachQueue } from '../coach/coachQueue';
import { SessionReport } from './SessionReport';
import { SetTable } from './SetTable';
import { ShortEndCard } from './ShortEndCard';

export type SummaryProps = {
  session: WorkoutSession;
  /** 목표 전에 끝난 세트에 고른 것을 저장한다 */
  storage: Storage;
  onHome: () => void;
  mediaStore?: MediaStore;
  analysisQueue?: AnalysisQueue;
  /** 없으면 코치 칸을 그리지 않는다 */
  coachQueue?: CoachQueue;
  onPlay?: (setKey: SetKey, index: number) => void;
  /** 재생 화면이 열리고 닫힐 때 바뀌는 값. 분석 라벨을 다시 읽게 한다 */
  reloadKey?: number;
};

/** 완료 화면: 아직 고르지 않은 실패 질문 세트 카드, 요약 3칸, 자세 분석, 세트 기록 줄(목표 대비 실제, 쉰 시간), 홈으로 */
export function Summary({ session: ended, storage, onHome, mediaStore, analysisQueue, coachQueue, onPlay, reloadKey }: SummaryProps) {
  const [session, setSession] = useState(ended);
  // 화면을 열 때 아직 고르지 않은 세트(쉬는 시간이 없었거나 지나친 것). 고른 뒤에도 바꿀 수 있게 카드는 남긴다
  const [asked] = useState(() => ended.sets.flatMap((l, i) => (asksShortEnd(l) && !l.shortEnd ? [i] : [])));
  const [error, setError] = useState('');

  const choose = async (index: number, shortEnd: ShortEnd) => {
    const next = { ...session, sets: session.sets.map((l, i) => (i === index ? { ...l, shortEnd } : l)) };
    setSession(next);
    setError('');
    try {
      await storage.saveSession(next);
    } catch {
      setError(retryText('저장하지 못했습니다.'));
    }
  };

  return (
    <section className="summary screen" aria-label="운동 완료">
      <div>
        <h1 className="label summary-head">{session.completed ? '루틴 완료' : '운동을 마쳤습니다'}</h1>
        <p className="summary-title">{session.routineName}</p>
      </div>
      {asked.map((i) => {
        const l = session.sets[i]!;
        return <ShortEndCard key={i} title={setTitle(l, l.setIndex)} metTarget={metRepsTarget(l)} value={l.shortEnd} onChoose={(v) => void choose(i, v)} />;
      })}
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <SessionReport session={session} mediaStore={mediaStore} analysisQueue={analysisQueue} coachQueue={coachQueue} onPlay={onPlay} reloadKey={reloadKey}>
        {session.sets.length > 0 ? <SetTable sets={session.sets} /> : <p className="label">기록된 세트가 없습니다</p>}
      </SessionReport>
      <div className="summary-footer">
        <button type="button" className="btn btn-primary" onClick={onHome}>
          홈으로
        </button>
      </div>
    </section>
  );
}
