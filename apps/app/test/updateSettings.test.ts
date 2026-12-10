import { describe, expect, it } from 'vitest';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { updateSettings } from '../src/form/updateSettings';
import { DEFAULT_SETTINGS } from '../src/form/types';

describe('updateSettings', () => {
  it('최신 설정을 읽어 fn으로 바꾼 값을 저장하고 돌려준다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, guideSeen: 2 });
    const out = await updateSettings(store, (s) => ({ ...s, poseOverlay: false }));
    expect(out).toMatchObject({ guideSeen: 2, poseOverlay: false });
    expect(await store.getSettings()).toEqual(out);
  });
});
