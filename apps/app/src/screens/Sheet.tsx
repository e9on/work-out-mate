import type { ReactNode } from 'react';

export type SheetProps = {
  /** 되돌릴 수 없는 일을 묻는 창은 alertdialog */
  role?: 'dialog' | 'alertdialog';
  /** 접근성 이름. 제목 요소의 id를 줄 때는 labelledBy를 쓴다 */
  label?: string;
  labelledBy?: string;
  children: ReactNode;
};

/** 어두운 막 위에 아래에서 올라오는 창. 안내·확인 창은 모두 이것으로 그린다. 뒤로 가기 처리는 쓰는 쪽이 한다 */
export function Sheet({ role = 'dialog', label, labelledBy, children }: SheetProps) {
  return (
    <div className="backdrop">
      <div className="sheet sheet-body" role={role} aria-modal="true" aria-label={label} aria-labelledby={labelledBy}>
        <div className="sheet-handle" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
