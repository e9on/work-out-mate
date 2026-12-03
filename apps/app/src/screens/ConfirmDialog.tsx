import { useBackHandler } from '../platform/backButton';
import { Sheet } from './Sheet';

export type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  useBackHandler(() => onCancel());
  return (
    <Sheet role="alertdialog" label={title}>
      <h2 className="sheet-title">{title}</h2>
      <p className="sheet-text">{message}</p>
      <div className="sheet-actions">
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          취소
        </button>
      </div>
    </Sheet>
  );
}
