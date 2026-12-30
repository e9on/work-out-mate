import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormDetail, FormTab } from '../src/screens/FormTab';
import { FormGuideBody } from '../src/screens/FormGuide';

const h2 = () => screen.getByRole('heading', { level: 2 });
const group = (name: string) => screen.queryByRole('group', { name });

describe('아래 탭 "자세"', () => {
  it('부위 버튼으로 거른 운동 목록에서 운동을 누르면 그 운동을 연다', () => {
    const onOpen = vi.fn();
    render(<FormTab onOpen={onOpen} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('운동 자세');
    fireEvent.click(screen.getByRole('button', { name: '하체' }));
    expect(screen.queryByRole('button', { name: /푸시업/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^스쿼트$/ }));
    expect(onOpen).toHaveBeenCalledWith('squat');
  });

  it('자세 화면에는 촬영 칸과 카메라 판정 표시가 없다', () => {
    render(<FormDetail exercise="squat" onBack={() => {}} />);
    const heads = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(heads).toEqual(['쓰는 근육', '준비 자세', '움직임 요령', '흔한 실수']);
    expect(screen.getByRole('main')).not.toHaveTextContent('카메라');
  });

  it('도구 버튼을 누르면 그 도구의 이름과 문장으로 바뀐다', () => {
    render(<FormDetail exercise="squat" onBack={() => {}} />);
    expect(h2()).toHaveTextContent('바벨 스쿼트');
    expect(screen.getByRole('button', { name: '바벨' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '덤벨' }));
    expect(h2()).toHaveTextContent('고블릿 스쿼트');
    expect(screen.getByRole('main')).toHaveTextContent('덤벨을 가슴 앞에 들면');
  });

  it('방식이 둘 이상이면 방식 버튼이 있고 누르면 그 방식 이름이 된다', () => {
    render(<FormDetail exercise="pullup" onBack={() => {}} />);
    expect(group('도구')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '친업' }));
    expect(h2()).toHaveTextContent('친업');
  });

  it('도구도 방식도 하나뿐이면 버튼 줄이 없다', () => {
    render(<FormDetail exercise="plank" onBack={() => {}} />);
    expect(group('도구')).toBeNull();
    expect(group('방식')).toBeNull();
  });

  it('"운동 자세" 버튼을 누르면 목록으로 돌아간다', () => {
    const onBack = vi.fn();
    render(<FormDetail exercise="squat" onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: '운동 자세' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('본문만 쓸 때 showCamera가 켜져 있으면 촬영 칸이 있다(운동 직전 창과 같은 본문)', () => {
    render(<FormGuideBody exercise="squat" showCamera />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toContain('촬영');
  });
});
