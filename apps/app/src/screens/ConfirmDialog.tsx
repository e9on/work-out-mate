import { useBackHandler } from '../platform/backButton';
import { Sheet } from './Sheet';

export type ConfirmDialogProps = {
  title: string;
  /** 없으면 제목 한 줄만 그린다(이때는 titleId가 창 이름을 붙인다) */
  message?: string;
  confirmLabel: string;
  /** 취소 단추 글자. 기본 '취소' */
  cancelLabel?: string;
  role?: 'dialog' | 'alertdialog';
  /** 주면 제목을 이 id의 한 줄(p)로 그리고 창 이름도 이 id로 붙인다. 안 주면 h2 제목 + aria-label */
  titleId?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = '취소',
  role = 'alertdialog',
  titleId,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useBackHandler(() => onCancel());
  return (
    <Sheet role={role} {...(titleId ? { labelledBy: titleId } : { label: title })}>
      {titleId ? (
        <p id={titleId} className="sheet-title">
          {title}
        </p>
      ) : (
        <h2 className="sheet-title">{title}</h2>
      )}
      {message !== undefined && <p className="sheet-text">{message}</p>}
      <div className="sheet-actions">
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </Sheet>
  );
}
