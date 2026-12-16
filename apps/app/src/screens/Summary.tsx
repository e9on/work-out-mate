import type { WorkoutSession } from '@wom/core';
import type { AnalysisQueue } from '../form/analysisQueue';
import type { SetKey } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';
import type { CoachQueue } from '../coach/coachQueue';
import { CoachNotes } from './CoachNotes';
import { FormFindings } from './FormFindings';
import { SetTable } from './SetTable';
import { SessionStats } from './SessionStats';

export type SummaryProps = {
  session: WorkoutSession;
  onHome: () => void;
  mediaStore?: MediaStore;
  analysisQueue?: AnalysisQueue;
  /** 없으면 코치 칸을 그리지 않는다 */
  coachQueue?: CoachQueue;
  onPlay?: (setKey: SetKey, index: number) => void;
  /** 재생 화면이 열리고 닫힐 때 바뀌는 값. 분석 라벨을 다시 읽게 한다 */
  reloadKey?: number;
};

/** 완료 화면: 요약 3칸, 자세 분석, 세트 기록 줄(목표 대비 실제, 쉰 시간), 홈으로 */
export function Summary({ session, onHome, mediaStore, analysisQueue, coachQueue, onPlay, reloadKey }: SummaryProps) {
  return (
    <section className="summary screen" aria-label="운동 완료">
      <div>
        <h1 className="label summary-head">{session.completed ? '루틴 완료' : '운동을 마쳤습니다'}</h1>
        <p className="summary-title">{session.routineName}</p>
      </div>
      <SessionStats session={session} />
      {mediaStore && coachQueue && <CoachNotes store={mediaStore} queue={coachQueue} session={session} />}
      {mediaStore && <FormFindings store={mediaStore} queue={analysisQueue} sessionId={session.id} session={session} onPlay={onPlay} reloadKey={reloadKey} />}
      {session.sets.length > 0 ? <SetTable sets={session.sets} /> : <p className="label">기록된 세트가 없습니다</p>}
      <div className="summary-footer">
        <button type="button" className="btn btn-primary" onClick={onHome}>
          홈으로
        </button>
      </div>
    </section>
  );
}
