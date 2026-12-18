import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkoutSession } from '@wom/core';
import { setKey, type SetAnalysis, type VideoClip } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { dispatchBack } from '../src/platform/backButton';
import { RepPlayer } from '../src/screens/RepPlayer';

const SID = 's1';
const KEY = setKey(SID, 0, 0);
const VIDEO_AT = 100_000;

const session: WorkoutSession = {
  id: SID,
  routineId: 'r',
  routineName: '루틴',
  startedAt: VIDEO_AT,
  endedAt: VIDEO_AT + 90_000,
  completed: true,
  sets: [
    {
      exercise: 'squat',
      target: { kind: 'reps', reps: 3 },
      count: 3,
      heldMs: 0,
      negativeDescentMs: [],
      startT: VIDEO_AT,
      endT: VIDEO_AT + 60_000,
      endReason: 'button',
      exerciseIndex: 0,
      setIndex: 0,
      restTakenMs: null,
      reps: [
        { index: 1, startT: VIDEO_AT + 5_000, bottomT: VIDEO_AT + 6_000, endT: VIDEO_AT + 7_000 },
        { index: 2, startT: VIDEO_AT + 12_000, bottomT: VIDEO_AT + 13_000, endT: VIDEO_AT + 14_000 },
        { index: 3, startT: VIDEO_AT + 18_000, bottomT: VIDEO_AT + 19_000, endT: VIDEO_AT + 20_000 },
      ],
    },
  ],
};

let n = 0;
beforeEach(() => {
  n = 0;
  URL.createObjectURL = vi.fn(() => `blob:fake-${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

async function setup(opts: { video?: boolean; clip?: boolean; findings?: SetAnalysis['findings'] } = {}) {
  const store = createMemoryMediaStore();
  const storage = createMemoryStorage();
  await storage.saveSession(session);
  if (opts.video !== false) {
    await store.putVideo({
      key: KEY,
      sessionId: SID,
      routineId: 'r',
      exerciseIndex: 0,
      setIndex: 0,
      startedAt: VIDEO_AT,
      mimeType: 'video/webm',
      blob: new Blob([new Uint8Array(1)]),
      boxes: [],
    });
  }
  if (opts.clip) {
    const clip: VideoClip = { key: `${KEY}#1`, setKey: KEY, index: 1, startedAt: VIDEO_AT + 3_000, mimeType: 'video/webm', blob: new Blob([new Uint8Array(1)]) };
    await store.putClip(clip);
  }
  if (opts.findings) {
    await store.putAnalysis({
      key: KEY, sessionId: SID, status: 'done', reason: null, metrics: [], findings: opts.findings, notes: [], uncertain: [], frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1,
    });
  }
  return { store, storage };
}

const getVideo = () => document.querySelector('video') as HTMLVideoElement;
const noop = () => undefined;

describe('RepPlayer', () => {
  it('반복 startT가 영상 시작 + 5s면 currentTime 4', async () => {
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    await waitFor(() => expect(getVideo()).not.toBeNull());
    expect(getVideo().getAttribute('src')).toBe('blob:fake-1');
    await waitFor(() => expect(getVideo().currentTime).toBe(4));
  });

  it('전체 영상이 없고 클립만 있으면 클립 objectURL을 쓴다', async () => {
    const { store, storage } = await setup({ video: false, clip: true });
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    await waitFor(() => expect(getVideo()).not.toBeNull());
    expect(getVideo().getAttribute('src')).toBe('blob:fake-1');
    // 클립 시작 +3s, 반복 startT +5s, 1초 앞 → 1s 지점
    await waitFor(() => expect(getVideo().currentTime).toBe(1));
  });

  it('둘 다 없으면 삭제 안내', async () => {
    const { store, storage } = await setup({ video: false });
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    expect(await screen.findByText('영상이 삭제되었습니다(오래된 기록은 지적 구간만 보관)')).toBeInTheDocument();
    expect(document.querySelector('video')).toBeNull();
  });

  it('느리게 보기 → playbackRate 0.5', async () => {
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    await waitFor(() => expect(getVideo()).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '0.5배 느리게 보기' }));
    expect(getVideo().playbackRate).toBe(0.5);
    fireEvent.click(screen.getByRole('button', { name: '0.5배 느리게 보기' }));
    expect(getVideo().playbackRate).toBe(1);
  });

  it('다른 문제 칩은 늘 보이고 무릎 모임 선택 → putLabel manual [kneeIn]', async () => {
    const { store, storage } = await setup();
    const put = vi.spyOn(store, 'putLabel');
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    expect(await screen.findByText('다른 문제')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '문제 있음' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '무릎 모임' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0]![0]).toMatchObject({ key: `${KEY}#2`, index: 2, manual: ['kneeIn'], normal: false });
    await waitFor(() => expect(screen.getByRole('button', { name: '무릎 모임' })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('정상 → normal true, manual []', async () => {
    const { store, storage } = await setup();
    await store.putLabel({ key: `${KEY}#2`, sessionId: SID, setKey: KEY, index: 2, verdicts: [{ kind: 'heel', agree: true }], manual: ['bounce'], normal: false, note: '', updatedAt: 1 });
    const put = vi.spyOn(store, 'putLabel');
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    fireEvent.click(await screen.findByRole('button', { name: '이 반복은 정상' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0]![0]).toMatchObject({ normal: true, manual: [], verdicts: [{ kind: 'heel', agree: true }] });
  });

  it('저장 실패하면 되돌리고 안내한다', async () => {
    const { store, storage } = await setup();
    vi.spyOn(store, 'putLabel').mockRejectedValue(new Error('x'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    fireEvent.click(await screen.findByRole('button', { name: '이 반복은 정상' }));
    expect(await screen.findByText('저장하지 못했습니다')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '이 반복은 정상' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('저장이 끝나기 전에 두 판정을 연달아 눌러도 둘 다 저장 인자에 담긴다', async () => {
    const { store, storage } = await setup({ findings: [{ index: 2, kind: 'heel', value: 1 }, { index: 2, kind: 'kneeIn', value: 1 }] });
    const real = store.putLabel.bind(store);
    const put = vi.spyOn(store, 'putLabel').mockImplementation(async (l) => {
      await new Promise((r) => setTimeout(r, 30));
      return real(l);
    });
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    const heel = await screen.findByRole('group', { name: 'AI 판정: 뒤꿈치 들림' });
    const knee = screen.getByRole('group', { name: 'AI 판정: 무릎 모임' });
    fireEvent.click(within(heel).getByRole('button', { name: '맞음' }));
    fireEvent.click(within(knee).getByRole('button', { name: '틀림' }));
    expect(within(heel).getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(knee).getByRole('button', { name: '틀림' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.calls[0]![0].verdicts).toEqual([{ kind: 'heel', agree: true }]);
    expect(put.mock.calls[1]![0].verdicts).toEqual([
      { kind: 'heel', agree: true },
      { kind: 'kneeIn', agree: false },
    ]);
    await waitFor(async () => expect((await store.listLabels(SID))[0]!.verdicts).toHaveLength(2));
  });

  it('먼저 누른 저장이 늦게 실패하면 그 뒤에 성공한 판정까지 그 key 전체를 되돌린다(지금 동작 고정)', async () => {
    const { store, storage } = await setup({ findings: [{ index: 2, kind: 'heel', value: 1 }, { index: 2, kind: 'kneeIn', value: 1 }] });
    const real = store.putLabel.bind(store);
    let calls = 0;
    const put = vi.spyOn(store, 'putLabel').mockImplementation(async (l) => {
      calls += 1;
      if (calls === 1) {
        await new Promise((r) => setTimeout(r, 30));
        throw new Error('x');
      }
      return real(l);
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    const heel = await screen.findByRole('group', { name: 'AI 판정: 뒤꿈치 들림' });
    const knee = screen.getByRole('group', { name: 'AI 판정: 무릎 모임' });
    fireEvent.click(within(heel).getByRole('button', { name: '맞음' }));
    fireEvent.click(within(knee).getByRole('button', { name: '맞음' }));
    expect(await screen.findByText('저장하지 못했습니다')).toBeInTheDocument();
    expect(put).toHaveBeenCalledTimes(2);
    // 두 번째 저장은 성공했는데도 화면은 첫 클릭 전(라벨 없음)으로 돌아간다
    expect(within(heel).getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(knee).getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('다음 반복 → index+1, 영상 위치도 바뀐다', async () => {
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    expect(await screen.findByText('1번째 반복')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '다음 ›' }));
    expect(await screen.findByText('2번째 반복')).toBeInTheDocument();
    await waitFor(() => expect(getVideo().currentTime).toBe(11));
    fireEvent.click(screen.getByRole('button', { name: '‹ 이전' }));
    expect(await screen.findByText('1번째 반복')).toBeInTheDocument();
  });

  it('언마운트하면 objectURL을 revoke한다', async () => {
    const { store, storage } = await setup();
    const { unmount } = render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    await waitFor(() => expect(getVideo()).not.toBeNull());
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake-1');
  });

  it('지적이 없는 반복에는 AI 판정 줄도 영상 위 칩도 없다', async () => {
    const { store, storage } = await setup({ findings: [{ index: 2, kind: 'heel', value: 1 }] });
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={noop} />);
    expect(await screen.findByText('1번째 반복')).toBeInTheDocument();
    await waitFor(() => expect(getVideo()).not.toBeNull());
    expect(screen.queryByText(/AI 판정/)).toBeNull();
    expect(screen.queryByText('⚠ 뒤꿈치 들림')).toBeNull();
  });

  it('지적이 있는 반복은 종류마다 AI 판정 줄과 영상 위 칩을 보인다', async () => {
    const { store, storage } = await setup({ findings: [{ index: 2, kind: 'heel', value: 1 }, { index: 2, kind: 'kneeIn', value: 1 }, { index: 3, kind: 'depth', value: 1 }] });
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    expect(await screen.findByRole('group', { name: 'AI 판정: 뒤꿈치 들림' })).toHaveTextContent('AI 판정: 뒤꿈치 들림');
    expect(screen.getByRole('group', { name: 'AI 판정: 무릎 모임' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'AI 판정: 깊이 부족' })).toBeNull();
    expect(screen.getByText('⚠ 뒤꿈치 들림')).toBeInTheDocument();
    expect(screen.getByText('⚠ 무릎 모임')).toBeInTheDocument();
  });

  it('AI 판정 맞음/틀림은 FormFindings와 같은 verdicts로 저장하고 다른 종류는 남긴다', async () => {
    const { store, storage } = await setup({ findings: [{ index: 2, kind: 'heel', value: 1 }, { index: 2, kind: 'kneeIn', value: 1 }] });
    const put = vi.spyOn(store, 'putLabel');
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={noop} />);
    const heel = await screen.findByRole('group', { name: 'AI 판정: 뒤꿈치 들림' });
    const knee = screen.getByRole('group', { name: 'AI 판정: 무릎 모임' });
    fireEvent.click(within(heel).getByRole('button', { name: '맞음' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0]![0]).toMatchObject({ key: `${KEY}#2`, index: 2, verdicts: [{ kind: 'heel', agree: true }], manual: [], normal: false });
    fireEvent.click(within(knee).getByRole('button', { name: '틀림' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.calls[1]![0].verdicts).toEqual([{ kind: 'heel', agree: true }, { kind: 'kneeIn', agree: false }]);
    fireEvent.click(within(heel).getByRole('button', { name: '틀림' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(3));
    expect(put.mock.calls[2]![0].verdicts).toEqual([{ kind: 'kneeIn', agree: false }, { kind: 'heel', agree: false }]);
    await waitFor(() => expect(within(heel).getByRole('button', { name: '틀림' })).toHaveAttribute('aria-pressed', 'true'));
    expect((await store.listLabels(SID))[0]!.verdicts).toHaveLength(2);
  });

  it('상단에 뒤로 버튼과 N/전체를 보인다', async () => {
    const onBack = vi.fn();
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={2} onBack={onBack} />);
    expect(await screen.findByText('2/3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '뒤로' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('폰 뒤로 가기도 onBack을 부른다', async () => {
    const onBack = vi.fn();
    const { store, storage } = await setup();
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={1} onBack={onBack} />);
    expect(await screen.findByText('1번째 반복')).toBeInTheDocument();
    expect(dispatchBack()).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('RepPlayer 관절 선 색', () => {
  const kps = Array.from({ length: 26 }, (_, i) => ({ x: 10 + i, y: 10 + i, score: 1 }));
  /** 관절 선 겹치기를 켜고 canvas가 처음 쓴 strokeStyle을 돌려준다 */
  async function strokeFor(index: number, findings: SetAnalysis['findings']) {
    const { store, storage } = await setup({ findings });
    await store.putAnalysis({
      key: KEY, sessionId: SID, status: 'done', reason: null, metrics: [], findings, notes: [], uncertain: [], frames: [VIDEO_AT + 4_000, VIDEO_AT + 11_000].map((t) => ({ t, kps })), model: 'rtmpose-m-halpe26', analyzedAt: 1,
    });
    const styles: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k as string] : () => undefined),
      set: (t, k, v) => {
        if (k === 'strokeStyle') styles.push(String(v));
        t[k as string] = v;
        return true;
      },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    document.documentElement.style.setProperty('--warn', '#ffaa00');
    document.documentElement.style.setProperty('--accent', '#33dd88');
    render(<RepPlayer store={store} storage={storage} sessionId={SID} setKey={KEY} index={index} onBack={noop} />);
    fireEvent.click(await screen.findByRole('button', { name: '관절 선 보기' }));
    await waitFor(() => expect(styles.length).toBeGreaterThan(0));
    return styles[0];
  }
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.style.removeProperty('--warn');
    document.documentElement.style.removeProperty('--accent');
  });

  it('지적된 반복의 관절 선은 주의색(--warn)이다', async () => {
    expect(await strokeFor(2, [{ index: 2, kind: 'heel', value: 1 }])).toBe('#ffaa00');
  });

  it('지적이 없는 반복의 관절 선은 강조색(--accent)이다', async () => {
    expect(await strokeFor(1, [{ index: 2, kind: 'heel', value: 1 }])).toBe('#33dd88');
  });
});
