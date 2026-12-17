import { useEffect, useState } from 'react';
import type { WorkoutSession } from '@wom/core';
import type { CoachQueue } from '../coach/coachQueue';
import { splitForDisplay } from '../coach/splitForDisplay';
import { summarizeExercise } from '../coach/summarize';
import type { CoachNote } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';

export type CoachNotesProps = {
  store: MediaStore;
  queue?: CoachQueue;
  session: WorkoutSession;
};

/**
 * 코치 칸. 운동 블록마다 저장된 코치 말을 보인다. 아직 없으면 "기록을 살펴보는 중입니다".
 * text가 빈 note(입력을 만들지 못한 블록)는 그 블록을 그리지 않고, 모든 블록이 비면 칸 전체를 그리지 않는다.
 */
export function CoachNotes({ store, queue, session }: CoachNotesProps) {
  const [notes, setNotes] = useState<CoachNote[]>([]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      store.listCoachNotes(session.id).then(
        (n) => {
          if (alive) setNotes(n);
        },
        (e) => console.warn('코치 말을 읽지 못했습니다', e),
      );
    };
    refresh();
    // 알림을 먼저 받아 두고 ensure를 부른다(ensure가 곧바로 알려도 놓치지 않게)
    const off = queue?.onProgress((id) => {
      if (id === session.id) refresh();
    });
    queue?.ensure(session.id).catch((e) => console.warn('코치 말 준비 실패', e));
    return () => {
      alive = false;
      off?.();
    };
  }, [store, queue, session.id]);

  if (!queue) return null;
  // 코치 대기열이 블록을 고르는 방식과 같다: 세트가 하나라도 있는 exerciseIndex
  const blocks = [...new Set(session.sets.map((s) => s.exerciseIndex))].sort((a, b) => a - b);
  const shown = blocks.flatMap((exerciseIndex) => {
    const note = notes.find((n) => n.exerciseIndex === exerciseIndex);
    if (note && note.text === '') return [];
    return [{ exerciseIndex, text: note?.text ?? null }];
  });
  if (shown.length === 0) return null;
  return (
    <section className="coach-notes" aria-label="코치">
      <h2 className="coach-title">코치</h2>
      {shown.map((b) => (
        <div key={b.exerciseIndex} className="coach-note">
          {blocks.length > 1 && <p className="label coach-note-name">{summarizeExercise(session, b.exerciseIndex, []).label}</p>}
          {b.text === null ? (
            <p role="status" className="coach-note-text coach-note-waiting">
              기록을 살펴보는 중입니다
            </p>
          ) : (
            <div className="coach-note-text">
              {splitForDisplay(b.text).map((sentence, i) => (
                <p key={i} className="coach-note-sentence">
                  {sentence}
                </p>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
