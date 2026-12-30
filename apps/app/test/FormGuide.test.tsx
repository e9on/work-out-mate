import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { formGuideFor } from '@wom/core';
import { FormGuide } from '../src/screens/FormGuide';

describe('올바른 자세 보기 화면', () => {
  it('운동 이름, 시작·끝 사진, 근육 두 줄, 촬영 안내, 세 묶음을 차례로 보인다', () => {
    render(<FormGuide exercise="squat" equipment="barbell" onClose={() => {}} />);
    const dlg = screen.getByRole('dialog', { name: '올바른 자세 보기' });
    expect(within(dlg).getByRole('heading', { level: 2 })).toHaveTextContent('바벨 스쿼트');

    const imgs = within(dlg).getAllByRole('img');
    expect(imgs[0]).toHaveAttribute('alt', '바벨 스쿼트 선 자세');
    expect(imgs[0]).toHaveAttribute('src', '/guide/squat-barbell-start.webp');
    expect(imgs[1]).toHaveAttribute('alt', '바벨 스쿼트 앉은 자세');

    const muscles = within(dlg).getByRole('region', { name: '쓰는 근육' });
    expect(muscles).toHaveTextContent('주로 쓰는 근육');
    expect(muscles).toHaveTextContent('허벅지 앞 · 엉덩이');
    expect(muscles).toHaveTextContent('함께 쓰는 근육');
    expect(within(muscles).getByRole('img', { name: '근육 그림 앞모습' })).toHaveAttribute('src', '/guide/squat-bodyweight-muscles-front.webp');
    expect(within(muscles).getByRole('img', { name: '근육 그림 뒷모습' })).toBeInTheDocument();

    const g = formGuideFor('squat', 'barbell');
    expect(dlg).toHaveTextContent(g.camera.sentences[0]!);
    const heads = within(dlg).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(heads).toEqual(['쓰는 근육', '촬영', '준비 자세', '움직임 요령', '흔한 실수']);
  });

  it('카메라가 판정하는 문장에만 판정 표시를 붙인다', () => {
    render(<FormGuide exercise="squat" onClose={() => {}} />);
    const g = formGuideFor('squat');
    const judged = g.sections.flatMap((s) => s.items).find((i) => i.camera?.some((c) => c.tier !== 'info'))!;
    const plain = g.sections.flatMap((s) => s.items).find((i) => i.camera === null)!;
    const label = judged.camera!.find((c) => c.tier !== 'info')!.label;
    const judgedLi = screen.getAllByRole('listitem').find((li) => li.textContent?.startsWith(judged.text.slice(0, 12)))!;
    expect(judgedLi).toHaveTextContent(`카메라 판정: ${label}`);
    const plainLi = screen.getAllByRole('listitem').find((li) => li.textContent?.startsWith(plain.text.slice(0, 12)))!;
    expect(plainLi).not.toHaveTextContent('카메라');
  });

  it('근육 근거가 없는 운동은 근육 칸을 통째로 숨긴다', () => {
    render(<FormGuide exercise="deadHang" onClose={() => {}} />);
    expect(screen.queryByRole('region', { name: '쓰는 근육' })).toBeNull();
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('alt', '매달리기 버티는 자세');
  });

  it('함께 쓰는 근육이 없으면 그 줄만 숨긴다', () => {
    render(<FormGuide exercise="hammerCurl" onClose={() => {}} />);
    const muscles = screen.getByRole('region', { name: '쓰는 근육' });
    expect(muscles).toHaveTextContent('주로 쓰는 근육');
    expect(muscles).not.toHaveTextContent('함께 쓰는 근육');
  });

  it('빈 묶음은 제목째 숨긴다', () => {
    render(<FormGuide exercise="shoulderPress" onClose={() => {}} />);
    const heads = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(heads).not.toContain('흔한 실수');
  });

  it('닫기를 누르면 onClose를 부른다', () => {
    const onClose = vi.fn();
    render(<FormGuide exercise="pushup" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('원암 랫풀다운은 시작·끝 사진을 보이고, 근육 근거가 없어 근육 칸은 숨긴다', () => {
    const { container } = render(<FormGuide exercise="oneArmLatPulldown" onClose={() => {}} />);
    expect(screen.getByRole('img', { name: '원암 랫풀다운 팔을 편 자세' })).toHaveAttribute('src', '/guide/oneArmLatPulldown-cable-start.webp');
    expect(screen.getByRole('img', { name: '원암 랫풀다운 당긴 자세' })).toBeInTheDocument();
    expect(container.querySelector('svg.guide-figure')).toBeNull();
    expect(screen.queryByText('쓰는 근육')).toBeNull();
  });
});
