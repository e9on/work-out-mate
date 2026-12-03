import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Logo } from '../src/screens/Logo';
import { Splash } from '../src/screens/Splash';

describe('로고(웃는 바벨)', () => {
  it('이름 있는 그림이고, 웃는 원판 얼굴이 둘이다', () => {
    const { container } = render(<Logo size={88} />);
    expect(screen.getByRole('img', { name: 'Work Out Mate 로고' })).toBeInTheDocument();
    expect(container.querySelectorAll('.logo-face')).toHaveLength(2);
    expect(container.querySelectorAll('.logo-plate')).toHaveLength(2);
  });

  it('두 개를 한 화면에 그려도 그라데이션 id가 겹치지 않는다', () => {
    const { container } = render(
      <>
        <Logo size={88} />
        <Logo size={44} />
      </>,
    );
    const ids = [...container.querySelectorAll('linearGradient')].map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('시작 화면 글씨', () => {
  it('WORK OUT MATE 아래에 밑줄 휘장이 있다', () => {
    const { container } = render(<Splash />);
    expect(container.querySelector('.splash-swoosh')).not.toBeNull();
  });
});

describe('안드로이드 앱 아이콘·처음 화면 자원', () => {
  const res = resolve(__dirname, '../android/app/src/main/res');
  const read = (p: string) => readFileSync(resolve(res, p), 'utf8');

  it('적응형 아이콘이 바벨 벡터 전경과 라임 배경을 쓴다', () => {
    for (const f of ['mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml']) {
      const x = read(f);
      expect(x).toContain('@drawable/ic_launcher_foreground');
      expect(x).toContain('@drawable/ic_launcher_background');
    }
    expect(read('drawable/ic_launcher_foreground.xml')).toContain('logo-face');
    expect(read('drawable/ic_launcher_background.xml')).toContain('#C6FF3D');
  });

  it('처음 화면은 검정 바탕에 앱 아이콘을 쓴다', () => {
    const s = read('values/styles.xml');
    expect(s).toContain('windowSplashScreenBackground');
    expect(s).toContain('windowSplashScreenAnimatedIcon');
    expect(read('values/colors.xml')).toMatch(/name="splash_background">#0B0B0C</i);
  });
});
