import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CheckResult, WorkoutSession } from '@wom/core';
import { setKey } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { RepPlayer } from '../src/screens/RepPlayer';

const SID = 's1';
const KEY = setKey(SID, 0, 0);
const T = 100_000;

const session: WorkoutSession = {
  id: SID, routineId: 'r', routineName: '루틴', startedAt: T, endedAt: T + 90_000, completed: true,
  sets: [
    {
      exercise: 'pushup', target: { kind: 'reps', reps: 3 }, count: 3, heldMs: 0, negativeDescentMs: [],
      startT: T, endT: T + 60_000, endReason: 'target', exerciseIndex: 0, setIndex: 0, restTakenMs: null,
      reps: [1, 2, 3].map((i) => ({ index: i, startT: T + i * 5000, bottomT: T + i * 5000 + 1000, endT: T + i * 5000 + 2000 })),
    },
  ],
};
const cr = (p: Partial<CheckResult> & { id: string; tier: CheckResult['tier'] }): CheckResult => ({
  value: null, hit: false, hitIndexes: [], judged: 3, total: 3, skipped: null, ...p,
});

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

async function setup() {
  const store = createMemoryMediaStore();
  const storage = createMemoryStorage();
  await storage.saveSession(session);
  await store.putVideo({ key: KEY, sessionId: SID, routineId: 'r', exerciseIndex: 0, setIndex: 0, startedAt: T, mimeType: 'video/webm', blob: new Blob([new Uint8Array(1)]), boxes: [] });
  await store.putAnalysis({
    key: KEY, sessionId: SID, status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [], frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1,
    judgement: {
      exercise: 'pushup', view: 'side',
      checks: [cr({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [2] }), cr({ id: 'lockout', tier: 'guide', hit: true, hitIndexes: [2, 3] })],
    },
  });
  return { store, storage };
}
const noop = () => undefined;

describe('RepPlayer: 스쿼트 외 운동', () => {
  it('다른 문제 칩은 그 운동의 판정·안내 항목 이름과 기타(스쿼트 칩은 없음)', async () => {
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    const kinds = (await screen.findByText('다른 문제')).nextElementSibling as HTMLElement;
    await waitFor(() => expect(within(kinds).getAllByRole('button').map((b) => b.textContent)).toEqual(['덜 내려감', '가슴과 바닥 거리', '덜 폄', '몸 일직선', '빠른 내림', '기타']));
    expect(screen.queryByRole('button', { name: '무릎 모임' })).toBeNull();
  });

  it('칩을 누르면 항목 id로 저장한다', async () => {
    const { store, storage } = await setup();
    const put = vi.spyOn(store, 'putLabel');
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    fireEvent.click(await screen.findByRole('button', { name: '몸 일직선' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0]![0]).toMatchObject({ index: 1, manual: ['bodyLine'] });
  });

  it('판정 항목이 걸린 반복은 AI 판정 줄과 영상 위 칩, 맞음은 항목 id로 저장', async () => {
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    const group = await screen.findByRole('group', { name: 'AI 판정: 덜 내려감' });
    expect(screen.getByText('⚠ 덜 내려감')).toBeInTheDocument();
    fireEvent.click(within(group).getByRole('button', { name: '맞음' }));
    await waitFor(async () => expect((await store.listLabels(SID))[0]).toMatchObject({ index: 2, verdicts: [{ kind: 'depth', agree: true }] }));
  });

  it('판정 항목이 안 걸린 반복은 AI 판정 줄이 없다(안내 항목은 판정 줄로 보이지 않음)', async () => {
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={3} onBack={noop} />);
    await screen.findByText('다른 문제');
    await waitFor(() => expect(screen.getByRole('button', { name: '덜 폄' })).toBeInTheDocument());
    expect(screen.queryByRole('group', { name: /AI 판정/ })).toBeNull();
  });
});
