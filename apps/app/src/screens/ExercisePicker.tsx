import type { ExerciseId } from '@wom/core';
import { BackHandlerOn } from '../platform/backButton';
import { ExerciseBrowser } from './ExerciseBrowser';
import { Sheet } from './Sheet';

export type ExercisePickerProps = {
  /** 창 제목(예: "1번 운동 고르기", "추가할 운동 고르기") */
  title: string;
  /** 지금 고른 운동. 있으면 그 운동의 부위가 처음 열리고 그 줄에 표시가 붙는다 */
  value?: ExerciseId;
  onPick: (id: ExerciseId) => void;
  onClose: () => void;
};

/** 루틴 편집의 운동 고르기 창: 부위 버튼으로 거르고, 줄마다 작은 동작 그림과 이름을 보인다 */
export function ExercisePicker({ title, value, onPick, onClose }: ExercisePickerProps) {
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
      <ExerciseBrowser value={value} onPick={onPick} />
    </Sheet>
  );
}
