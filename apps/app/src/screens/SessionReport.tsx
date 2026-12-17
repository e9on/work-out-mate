import type { ReactNode } from 'react';
import type { WorkoutSession } from '@wom/core';
import type { AnalysisQueue } from '../form/analysisQueue';
import type { SetKey } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';
import type { CoachQueue } from '../coach/coachQueue';
import { CoachNotes } from './CoachNotes';
import { FormFindings } from './FormFindings';
import { SessionStats } from './SessionStats';

export type SessionReportProps = {
  session: WorkoutSession;
  mediaStore?: MediaStore;
  analysisQueue?: AnalysisQueue;
  /** 없으면 코치 칸을 그리지 않는다 */
  coachQueue?: CoachQueue;
  onPlay?: (setKey: SetKey, index: number) => void;
  /** 재생 화면이 열리고 닫힐 때 바뀌는 값. 분석 라벨을 다시 읽게 한다 */
  reloadKey?: number;
  /** 세트 기록 칸(화면마다 다르다: 빈 안내, 무게 고치기 등) */
  children: ReactNode;
};

/** 완료 화면과 기록 상세가 같이 쓰는 본문: 요약 3칸, 코치 말, 자세 분석, 그 아래 세트 기록 칸 */
export function SessionReport({ session, mediaStore, analysisQueue, coachQueue, onPlay, reloadKey, children }: SessionReportProps) {
  return (
    <>
      <SessionStats session={session} />
      {mediaStore && coachQueue && <CoachNotes store={mediaStore} queue={coachQueue} session={session} />}
      {mediaStore && <FormFindings store={mediaStore} queue={analysisQueue} sessionId={session.id} session={session} onPlay={onPlay} reloadKey={reloadKey} />}
      {children}
    </>
  );
}
