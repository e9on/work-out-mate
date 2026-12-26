import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Logo } from '../src/screens/Logo';
import { Splash } from '../src/screens/Splash';

describe('로고(등 포징 한 사람)', () => {
  it('이름 있는 그림이고, 왼쪽을 보는 머리 하나와 등 근육 선이 있다', () => {
    const { container } = render(<Logo size={88} />);
    expect(screen.getByRole('img', { name: '솔로짐 로고' })).toBeInTheDocument();
    expect(container.querySelectorAll('.logo-head')).toHaveLength(1);
    expect(container.querySelectorAll('.logo-muscles path').length).toBeGreaterThan(10);
  });
});

describe('시작 화면 글씨', () => {
  it('SOLO GYM 아래에 밑줄 휘장이 있다', () => {
    const { container } = render(<Splash />);
    expect(container.querySelector('.splash-swoosh')).not.toBeNull();
  });
});

describe('안드로이드 앱 아이콘·처음 화면 자원', () => {
  const res = resolve(__dirname, '../android/app/src/main/res');
  const read = (p: string) => readFileSync(resolve(res, p), 'utf8');

  it('적응형 아이콘이 등 포징 벡터 전경과 검정 배경을 쓴다', () => {
    for (const f of ['mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml']) {
      const x = read(f);
      expect(x).toContain('@drawable/ic_launcher_foreground');
      expect(x).toContain('@drawable/ic_launcher_background');
    }
    for (const d of ['drawable', 'drawable-v24']) expect(read(`${d}/ic_launcher_foreground.xml`)).toContain('logo-head');
    expect(read('drawable/ic_launcher_background.xml')).toContain('#FF0D0E0C');
  });

  it('처음 화면은 검정 바탕에 앱 아이콘을 쓴다', () => {
    const s = read('values/styles.xml');
    expect(s).toContain('windowSplashScreenBackground');
    expect(s).toContain('windowSplashScreenAnimatedIcon');
    expect(read('values/colors.xml')).toMatch(/name="splash_background">#0B0B0C</i);
  });
});
