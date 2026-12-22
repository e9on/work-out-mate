import { useState } from 'react';
import { BODY_PARTS, BODY_PART_LABELS, ENTRY_BY_ID, type BodyPart, type ExerciseId } from '@wom/core';
import { BackHandlerOn } from '../platform/backButton';
import { EXERCISE_IDS, EXERCISE_NAMES } from '../domain/validate';
import { ExerciseThumb } from './ExerciseThumb';
import { Sheet } from './Sheet';

export type ExercisePickerProps = {
  /** 창 제목(예: "1번 운동 고르기", "추가할 운동 고르기") */
  title: string;
  /** 지금 고른 운동. 있으면 그 운동의 부위가 처음 열리고 그 줄에 표시가 붙는다 */
  value?: ExerciseId;
  onPick: (id: ExerciseId) => void;
  onClose: () => void;
};

type Tab = 'all' | BodyPart;

/** 운동의 부위(카탈로그 category) */
export const partOf = (id: ExerciseId): BodyPart => ENTRY_BY_ID.get(id)!.category;

/** 루틴 편집의 운동 고르기 창: 부위 버튼으로 거르고, 줄마다 작은 동작 그림과 이름을 보인다 */
export function ExercisePicker({ title, value, onPick, onClose }: ExercisePickerProps) {
  const [tab, setTab] = useState<Tab>(value ? partOf(value) : 'all');
  const ids = tab === 'all' ? EXERCISE_IDS : EXERCISE_IDS.filter((id) => partOf(id) === tab);
  const tabs: { id: Tab; label: string }[] = [{ id: 'all', label: '전체' }, ...BODY_PARTS.map((p) => ({ id: p, label: BODY_PART_LABELS[p] }))];
  return (
    <Sheet labelledBy="pick-title">
      <BackHandlerOn onBack={onClose} />
      <div className="pick-head">
        <h2 id="pick-title" className="sheet-title">
          {title}
        </h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          닫기
        </button>
      </div>
      <div className="pick-tabs" role="group" aria-label="부위">
        {tabs.map((t) => (
          <button key={t.id} type="button" className="chip pick-tab" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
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
    </Sheet>
  );
}
