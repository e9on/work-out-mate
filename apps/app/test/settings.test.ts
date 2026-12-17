import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createElement } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Settings } from '../src/screens/Settings';
import { resolveSettings } from '../src/form/settings';
import type { MediaStore } from '../src/ports/mediaStore';
import { createIdbMediaStore } from '../src/storage/idbMediaStore';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';

let dbSeq = 0;
const makers: [string, () => MediaStore][] = [
  ['idb', () => createIdbMediaStore(`settings-db-${dbSeq++}`)],
  ['memory', () => createMemoryMediaStore()],
];

describe.each(makers)('옛 설정 왕복 (%s)', (_n, make) => {
  let store: MediaStore;
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
    store = make();
  });

  it('옛 형식(세 키뿐)에서 영상 설정을 바꿔 저장해도 키가 셋뿐이고 기본값이 채워지지 않는다', async () => {
    await store.putSettings({ videoEnabled: false, consent: null, guideSeen: 0 });
    render(createElement(Settings, { mediaStore: store }));
    fireEvent.click(await screen.findByRole('switch', { name: '영상 저장' }));
    fireEvent.click(await screen.findByRole('button', { name: '확인' }));
    await waitFor(async () => expect((await store.getSettings()).videoEnabled).toBe(true));
    const saved = await store.getSettings();
    expect(Object.keys(saved).sort()).toEqual(['consent', 'guideSeen', 'videoEnabled']);
    expect(saved.consent).toMatchObject({ agreed: false });
    expect(saved.guideSeen).toBe(0);
  });
});

describe('resolveSettings', () => {
  it('없는 칸에 기본값을 채워 보여 준다', () => {
    expect(resolveSettings({ videoEnabled: false, consent: null, guideSeen: 0 })).toEqual({
      videoEnabled: false,
      guideSeen: 0,
      consentAgreed: false,
      firstRunPrompted: false,
      placementHidden: [],
      poseOverlay: true,
    });
  });
  it('있는 칸은 그대로 보여 준다', () => {
    const r = resolveSettings({ videoEnabled: true, consent: { agreed: true, version: 'v', at: 1 }, guideSeen: 2, firstRunPrompted: true, placementHidden: ['squat'], poseOverlay: false });
    expect(r).toMatchObject({ consentAgreed: true, firstRunPrompted: true, placementHidden: ['squat'], poseOverlay: false, guideSeen: 2 });
  });
  it('입력 객체를 바꾸지 않는다', () => {
    const raw = { videoEnabled: false, consent: null, guideSeen: 0 };
    resolveSettings(raw);
    expect(Object.keys(raw).sort()).toEqual(['consent', 'guideSeen', 'videoEnabled']);
  });
});

describe('Settings 읽기 실패', () => {
  it('기본 설정 목록이 그려질 때 오류 문구가 같은 화면에 이미 있다', async () => {
    const store = { ...createMemoryMediaStore(), getSettings: () => Promise.reject(new Error('읽기 실패')) } as MediaStore;
    render(createElement(Settings, { mediaStore: store }));
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.getByRole('alert').textContent).toContain('불러오지 못했습니다.');
  });

  it('읽기 실패 뒤 모든 영상 지우기가 성공하면 오류 문구가 사라진다', async () => {
    const store = { ...createMemoryMediaStore(), getSettings: () => Promise.reject(new Error('읽기 실패')) } as MediaStore;
    render(createElement(Settings, { mediaStore: store }));
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '영상 전체 삭제' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
