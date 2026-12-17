import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchBack, resetBackHandlers } from '../src/platform/backButton';
import { ConfirmDialog } from '../src/screens/ConfirmDialog';

afterEach(() => resetBackHandlers());

describe('ConfirmDialog', () => {
  it('취소 단추 글자를 안 주면 "취소"', () => {
    render(<ConfirmDialog title="제목" message="내용" confirmLabel="삭제" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
  });

  it('cancelLabel을 주면 그 글자를 쓴다', () => {
    render(<ConfirmDialog title="제목" message="내용" confirmLabel="삭제" cancelLabel="계속하기" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole('button', { name: '계속하기' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '취소' })).toBeNull();
  });

  it('role을 안 주면 alertdialog, 주면 그 값', () => {
    const { unmount } = render(<ConfirmDialog title="제목" message="내용" confirmLabel="삭제" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole('alertdialog', { name: '제목' })).toBeTruthy();
    unmount();
    render(<ConfirmDialog title="제목" message="내용" confirmLabel="삭제" role="dialog" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole('dialog', { name: '제목' })).toBeTruthy();
  });

  it('뒤로 가기는 취소 단추와 같게 onCancel을 부른다', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<ConfirmDialog title="제목" message="내용" confirmLabel="삭제" cancelLabel="계속하기" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(dispatchBack()).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '계속하기' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('message 없이 titleId를 주면 제목 한 줄(p)만 그리고 그 id로 이름을 붙인다', () => {
    render(<ConfirmDialog title="그만할까요?" titleId="t1" confirmLabel="그만하기" onConfirm={() => {}} onCancel={() => {}} />);
    const dlg = screen.getByRole('alertdialog', { name: '그만할까요?' });
    expect(dlg.getAttribute('aria-labelledby')).toBe('t1');
    expect(dlg.getAttribute('aria-label')).toBeNull();
    expect(dlg.querySelector('h2')).toBeNull();
    expect(dlg.querySelector('p#t1.sheet-title')).not.toBeNull();
  });
});
