import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import notices from '../src/legal/thirdPartyNotices.json';
import { OssNotices, type Notices } from '../src/screens/OssNotices';

const data = notices as Notices;
const names = data.items.map((i) => i.name);

describe('오픈소스 라이선스 목록', () => {
  it('앱의 npm 의존성이 모두 들어 있다(바꾸면 scripts/third-party-notices.mjs를 다시 돌린다)', () => {
    for (const pkg of ['../package.json', '../../../packages/core/package.json']) {
      const deps = Object.keys(JSON.parse(readFileSync(resolve(__dirname, pkg), 'utf8')).dependencies ?? {});
      for (const d of deps.filter((d) => !d.startsWith('@wom/') && !d.startsWith('@types/'))) expect(names).toContain(d);
    }
  });

  it('npm 밖의 라이브러리·모델·글꼴도 들어 있다', () => {
    for (const n of ['llama.cpp (ggml)', 'Kanana 1.5 2.1B Instruct', 'MediaPipe Pose Landmarker (BlazePose GHUM Lite)', 'MediaPipe Pose Landmarker (BlazePose GHUM Heavy)', 'AndroidX', 'Apache Cordova Android', 'ionfilesystem-android', 'Pretendard', 'Barlow Condensed']) {
      expect(names).toContain(n);
    }
  });

  it('모든 항목에 원문이 있고, 공통 원문은 실제로 있다', () => {
    for (const it of data.items) {
      expect(it.text.length > 0 || it.shared !== undefined).toBe(true);
      if (it.shared) expect(data.licenses[it.shared]).toContain('Apache License');
    }
  });

  it('고쳐 쓴 코치 모델(Kanana)은 고쳤다는 것을 밝힌다', () => {
    expect(data.items.find((i) => i.name.startsWith('Kanana'))?.note).toContain('고쳐 썼습니다');
  });
});

describe('오픈소스 라이선스 화면', () => {
  const small: Notices = {
    licenses: { 'Apache-2.0': 'Apache License\nVersion 2.0' },
    items: [
      { name: 'react', version: '18.3.1', license: 'MIT', text: 'MIT License\nCopyright (c) Meta' },
      { name: 'AndroidX', license: 'Apache-2.0', text: 'Copyright AOSP', shared: 'Apache-2.0' },
    ],
  };

  it('이름·버전·라이선스를 보여 주고, 원문과 공통 원문을 같이 담는다', async () => {
    render(<OssNotices onBack={() => {}} load={async () => small} />);
    expect(await screen.findByText('react')).toBeInTheDocument();
    expect(screen.getByText('18.3.1')).toBeInTheDocument();
    expect(screen.getByText(/MIT License/)).toBeInTheDocument();
    expect(screen.getByText(/Apache License/)).toBeInTheDocument();
  });

  it('불러오지 못하면 알린다', async () => {
    render(<OssNotices onBack={() => {}} load={() => Promise.reject(new Error('x'))} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('불러오지 못했습니다');
  });

  it('설정으로 버튼은 뒤로 간다', async () => {
    const onBack = vi.fn();
    render(<OssNotices onBack={onBack} load={async () => small} />);
    fireEvent.click(screen.getByRole('button', { name: '설정으로' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('원문 줄 이어 붙이기', () => {
  it('문단 안 줄바꿈은 이어 붙이고 빈 줄과 목록 줄은 남긴다', async () => {
    const { reflow } = await import('../src/screens/OssNotices');
    expect(reflow('Permission is hereby\ngranted.\n\nTHE SOFTWARE')).toBe('Permission is hereby granted.\n\nTHE SOFTWARE');
    expect(reflow('conditions:\n1. Redistributions\n2. Neither')).toBe('conditions:\n1. Redistributions\n2. Neither');
    expect(reflow('rules:\n   (a) one\n- two')).toBe('rules:\n   (a) one\n- two');
    expect(reflow('* keep the above\n  copyright notice')).toBe('* keep the above copyright notice');
  });
});
