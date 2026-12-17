import { useEffect, useState } from 'react';
import type { WorkoutSession } from '@wom/core';
import type { Storage } from '../ports/storage';
import { formatDateTime } from '../domain/dateText';
import type { AnalysisQueue } from '../form/analysisQueue';
import { setKey, type SetKey } from '../form/types';
import { deleteVideosOf } from '../form/deleteVideos';
import { ConfirmDialog } from './ConfirmDialog';
import type { MediaStore } from '../ports/mediaStore';
import type { CoachQueue } from '../coach/coachQueue';
import { CoachNotes } from './CoachNotes';
import { FormFindings } from './FormFindings';
import { SetTable } from './SetTable';
import { SessionStats } from './SessionStats';
import { hasWeightField, SetWeightEdit } from './SetWeightEdit';
import { retryText } from '../domain/messages';

export type SessionDetailProps = {
  storage: Storage;
  sessionId: string;
  onBack: () => void;
  mediaStore?: MediaStore;
  analysisQueue?: AnalysisQueue;
  /** 없으면 코치 칸을 그리지 않는다 */
  coachQueue?: CoachQueue;
  onPlay?: (setKey: SetKey, index: number) => void;
};

export function SessionDetail({ storage, sessionId, onBack, mediaStore, analysisQueue, coachQueue, onPlay }: SessionDetailProps) {
  // undefined: 읽는 중, null: 없음
  const [session, setSession] = useState<WorkoutSession | null | undefined>(undefined);

  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState('');
  const [editingWeight, setEditingWeight] = useState(false);

  const saveWeights = async (sets: WorkoutSession['sets']) => {
    if (!session) return;
    const next = { ...session, sets };
    await storage.saveSession(next);
    setSession(next);
    setEditingWeight(false);
  };

  /** 이 기록의 영상과 클립만 지운다. 분석·라벨은 남긴다 */
  const deleteVideos = async () => {
    setConfirming(false);
    if (!mediaStore || !session) return;
    try {
      const keys = new Set((await mediaStore.listVideoKeys()).filter((k) => k.startsWith(`${session.id}/`)));
      for (const st of session.sets) keys.add(setKey(session.id, st.exerciseIndex, st.setIndex));
      await deleteVideosOf(mediaStore, [...keys]);
      setNotice('이 기록의 영상을 지웠습니다');
    } catch {
      setNotice(retryText('영상을 지우지 못했습니다.'));
    }
  };

  useEffect(() => {
    let alive = true;
    storage.getSession(sessionId).then(
      (s) => {
        if (alive) setSession(s);
      },
      () => {
        if (alive) setSession(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [storage, sessionId]);

  return (
    <main className="screen session-detail">
      <h1 className="session-detail-title">{session ? session.routineName : '기록 상세'}</h1>
      {session === null && <p>기록을 찾을 수 없습니다</p>}
      {session && (
        <>
          <p>
            {formatDateTime(session.endedAt)} · {session.completed ? '완료' : '미완료'}
          </p>
          <SessionStats session={session} />
          {mediaStore && coachQueue && <CoachNotes store={mediaStore} queue={coachQueue} session={session} />}
          {mediaStore && <FormFindings store={mediaStore} queue={analysisQueue} sessionId={session.id} session={session} onPlay={onPlay} />}
          {editingWeight ? (
            <SetWeightEdit sets={session.sets} onSave={saveWeights} onCancel={() => setEditingWeight(false)} />
          ) : (
            <>
              <SetTable sets={session.sets} />
              {session.sets.some(hasWeightField) && (
                <button type="button" className="btn btn-ghost btn-sm session-detail-weight" onClick={() => setEditingWeight(true)}>
                  무게 고치기
                </button>
              )}
            </>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="session-detail-footer">
        {mediaStore && session && (
          <button type="button" className="btn btn-ghost btn-danger" onClick={() => setConfirming(true)}>
            이 기록의 영상 삭제
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          기록으로
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="이 기록의 영상 삭제"
          message="이 기록의 영상을 지우겠습니까? 분석 결과와 맞음/틀림 표시는 남습니다."
          confirmLabel="삭제"
          onConfirm={() => void deleteVideos()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </main>
  );
}
