import { useState } from 'react';
import { BODY_PARTS, BODY_PART_LABELS, ENTRY_BY_ID, type BodyPart, type ExerciseId } from '@wom/core';
import { EXERCISE_IDS, EXERCISE_NAMES } from '../domain/validate';
import { ExerciseThumb } from './ExerciseThumb';

type Part = 'all' | BodyPart;

/** 운동의 부위(카탈로그 category) */
export const partOf = (id: ExerciseId): BodyPart => ENTRY_BY_ID.get(id)!.category;

export type ExerciseBrowserProps = {
  /** 지금 고른 운동. 있으면 그 운동의 부위가 처음 열리고 그 줄에 표시가 붙는다 */
  value?: ExerciseId;
  onPick: (id: ExerciseId) => void;
};

/** 부위 버튼으로 거르는 운동 목록. 줄마다 작은 동작 그림과 이름을 보인다(운동 고르기 창, 자세 탭) */
export function ExerciseBrowser({ value, onPick }: ExerciseBrowserProps) {
  const [part, setPart] = useState<Part>(value ? partOf(value) : 'all');
  const ids = part === 'all' ? EXERCISE_IDS : EXERCISE_IDS.filter((id) => partOf(id) === part);
  const parts: { id: Part; label: string }[] = [{ id: 'all', label: '전체' }, ...BODY_PARTS.map((p) => ({ id: p, label: BODY_PART_LABELS[p] }))];
  return (
    <>
      <div className="pick-tabs" role="group" aria-label="부위">
        {parts.map((t) => (
          <button key={t.id} type="button" className="chip pick-tab" aria-pressed={part === t.id} onClick={() => setPart(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <ul className="pick-list">
        {ids.map((id) => (
          <li key={id}>
            <button type="button" className="pick-item" aria-current={id === value ? 'true' : undefined} onClick={() => onPick(id)}>
              <ExerciseThumb className="pick-thumb" exercise={id} label={EXERCISE_NAMES[id]} />
              <span className="pick-name">{EXERCISE_NAMES[id]}</span>
              {id === value && <span className="label pick-now">지금</span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
