import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Settings } from '../src/screens/Settings';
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
