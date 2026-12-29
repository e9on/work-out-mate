import { useState } from 'react';
import { useBackHandler } from '../platform/backButton';
import { Sheet } from './Sheet';
import { DISCLAIMER_LINES } from './disclaimer';

export const CONSENT_VERSION = 'v2';
export const CONSENT_TEXT = '자세 분석 AI를 개선하는 데 내 운동 데이터(관절 좌표, 영상 구간, 맞음/틀림 정답)를 학습 데이터로 쓰는 데 동의합니다.';
export const CONSENT_NOTES = [
  '데이터는 내가 직접 내보내기 전에는 폰 밖으로 나가지 않습니다.',
  '설정에서 언제든 끌 수 있습니다. 끄면 그 뒤 기록은 내보내기에 포함되지 않습니다.',
] as const;

export type ConsentPromptProps = {
  /** agreed: 학습 데이터 동의 체크 여부. 체크하지 않아도 영상 저장은 켜진다 */
  onConfirm: (agreed: boolean) => void;
  onCancel: () => void;
  /** 취소 버튼 글자. 처음 켤 때 안내에서는 '영상 없이 쓰기' */
  cancelLabel?: string;
  /** 처음 켤 때 안내면 면책 첫 줄을 함께 보인다 */
  firstRun?: boolean;
};

/** 영상 저장을 처음 켤 때(앱을 처음 켤 때, 또는 설정에서 켤 때) 보이는 안내. 학습 데이터 동의는 영상 저장과 별도의 선택 항목이다 */
export function ConsentPrompt({ onConfirm, onCancel, cancelLabel = '취소', firstRun = false }: ConsentPromptProps) {
  const [agreed, setAgreed] = useState(false);
  useBackHandler(() => onCancel());
  return (
    <Sheet label="영상 저장 안내">
      <h2 className="sheet-title">영상 저장 안내</h2>
      <p className="sheet-text">영상은 폰 안에만 저장되고 갤러리에 나오지 않습니다. 운동이 끝난 뒤 자세 분석에 쓰입니다.</p>
      <p className="sheet-text">루틴마다 최근 3회는 전체 영상을 두고, 그보다 오래된 기록은 지적된 구간만 남깁니다.</p>
      <label className="sheet-check list-item">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{CONSENT_TEXT}</span>
      </label>
      {CONSENT_NOTES.map((n) => (
        <p key={n} className="label sheet-note">
          {n}
        </p>
      ))}
      <p className="label sheet-note">동의하지 않아도 영상 저장과 자세 분석은 쓸 수 있습니다.</p>
      {firstRun && <p className="label sheet-note">{DISCLAIMER_LINES[0]}</p>}
      <div className="sheet-actions">
        <button type="button" className="btn btn-primary" onClick={() => onConfirm(agreed)}>
          확인
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </Sheet>
  );
}
