import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SetLog, WorkoutSession } from '@wom/core';
import type { AnalysisQueue } from '../src/form/analysisQueue';
import { setKey, type SetAnalysis, type SetVideo } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { FormFindings } from '../src/screens/FormFindings';
import { makeSession, makeSetLog } from './fixtures';

afterEach(cleanup);

const SID = 's1';
const STARTED = 100_000;

const log = (setIndex: number, reps: SetLog['reps']): SetLog =>
  makeSetLog({
    target: { kind: 'reps', reps: 5 },
    count: 5,
    startT: STARTED,
    endT: STARTED + 60_000,
    endReason: 'button',
    setIndex,
    reps,
  });

const session = (sets: SetLog[]): WorkoutSession =>
  makeSession({ id: SID, routineId: 'r', startedAt: STARTED, endedAt: STARTED + 90_000, sets });

const video = (setIndex: number): SetVideo => ({
  key: setKey(SID, 0, setIndex),
  sessionId: SID,
  routineId: 'r',
  exerciseIndex: 0,
  setIndex,
  startedAt: STARTED,
  mimeType: 'video/webm',
  blob: new Blob([new Uint8Array(1)]),
  boxes: [],
});

const analysis = (setIndex: number, over: Partial<SetAnalysis> = {}): SetAnalysis => ({
  key: setKey(SID, 0, setIndex),
  sessionId: SID,
  status: 'done',
  reason: null,
  metrics: [],
  findings: [],
  notes: [],
  uncertain: [],
  frames: [],
  model: 'rtmpose-m-halpe26',
  analyzedAt: 1,
  ...over,
});

const reps = [{ index: 4, startT: STARTED + 18_000, bottomT: STARTED + 19_000, endT: STARTED + 20_000 }];

async function setup(opts: { meta?: boolean; videos?: number[]; analyses?: SetAnalysis[] } = {}) {
  const store = createMemoryMediaStore();
  if (opts.meta !== false) await store.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
  for (const i of opts.videos ?? [0]) await store.putVideo(video(i));
  for (const a of opts.analyses ?? []) await store.putAnalysis(a);
  return store;
}

describe('FormFindings', () => {
  it('지적 줄과 맞음/틀림 버튼을 보여 준다', async () => {
    const store = await setup({
      analyses: [analysis(0, { findings: [{ index: 4, kind: 'kneeIn', value: 1 }, { index: 5, kind: 'heel', value: 1 }] })],
    });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    const raw = { normalizer: (t: string) => t };
    expect(await screen.findByText('4번째 (0:18)  무릎이 발보다 안쪽으로 모였습니다', raw)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '맞음' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '틀림' })).toHaveLength(2);
    expect(screen.getByText('5번째  뒤꿈치가 바닥에서 떨어졌습니다', raw)).toBeInTheDocument();
  });

  it('맞음을 누르면 저장하고 틀림으로 바꾸면 덮어쓴다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 4, kind: 'kneeIn', value: 1 }] })] });
    const put = vi.spyOn(store, 'putLabel');
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    fireEvent.click(await screen.findByRole('button', { name: '맞음' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0]![0]).toMatchObject({ key: `${setKey(SID, 0, 0)}#4`, index: 4, verdicts: [{ kind: 'kneeIn', agree: true }] });
    await waitFor(() => expect(screen.getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(screen.getByRole('button', { name: '틀림' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.calls[1]![0].verdicts).toEqual([{ kind: 'kneeIn', agree: false }]);
    await waitFor(() => expect(screen.getByRole('button', { name: '틀림' })).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'false');
    expect((await store.listLabels(SID))[0]!.verdicts).toEqual([{ kind: 'kneeIn', agree: false }]);
  });

  it('분석 2/3 끝났으면 진행 문구, onProgress 뒤 다시 읽어 갱신', async () => {
    const store = await setup({ videos: [0, 1, 2], analyses: [analysis(0), analysis(1)] });
    let cb: (sid: string) => void = () => undefined;
    const queue = {
      onProgress: (c: (sid: string) => void) => {
        cb = c;
        return () => undefined;
      },
    } as unknown as AnalysisQueue;
    render(<FormFindings store={store} queue={queue} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('분석 중… (2/3)')).toBeInTheDocument();
    await store.putAnalysis(analysis(2));
    await act(async () => cb(SID));
    await waitFor(() => expect(screen.queryByText(/분석 중…/)).toBeNull());
  });

  it('captureMeta가 없거나 videoEnabled=false면 아무것도 그리지 않는다', async () => {
    const none = await setup({ meta: false, analyses: [analysis(0)] });
    const first = render(<FormFindings store={none} sessionId={SID} session={session([log(0, reps)])} />);
    await act(async () => undefined);
    expect(first.container).toBeEmptyDOMElement();
    first.unmount();
    const off = await setup({ meta: false, analyses: [analysis(0)] });
    await off.putCaptureMeta({ sessionId: SID, videoEnabled: false, consentAgreed: false, consentVersion: null });
    const second = render(<FormFindings store={off} sessionId={SID} session={session([log(0, reps)])} />);
    await act(async () => undefined);
    expect(second.container).toBeEmptyDOMElement();
  });

  it('영상 없이 분석만 있는 noVideo 세트는 사유 문구, 지적 없음은 문구', async () => {
    const store = await setup({ videos: [], analyses: [analysis(0, { status: 'failed', reason: 'noVideo' }), analysis(1)] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps), log(1, reps)])} />);
    expect(await screen.findByText('영상이 없어 분석하지 못했습니다')).toBeInTheDocument();
    expect(screen.getByText('자세 지적 없음')).toBeInTheDocument();
    expect(screen.queryByText(/분석 중…/)).toBeNull();
  });

  it('세트는 숫자 순서(2번이 10번 앞)로, 다시 보기 버튼은 onPlay를 부른다', async () => {
    const sets = [10, 2];
    const store = await setup({ videos: sets, analyses: sets.map((i) => analysis(i, { findings: [{ index: 1, kind: 'depth', value: 1 }] })) });
    const onPlay = vi.fn();
    render(<FormFindings store={store} sessionId={SID} session={session([])} onPlay={onPlay} />);
    const titles = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent);
    expect(titles).toEqual(['3세트', '11세트']);
    fireEvent.click(screen.getAllByRole('button', { name: '1번째 다시 보기' })[0]!);
    expect(onPlay).toHaveBeenCalledWith(setKey(SID, 0, 2), 1);
  });
  it('저장이 실패하면 눌림을 되돌리고 안내를 보인다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 4, kind: 'kneeIn', value: 1 }] })] });
    vi.spyOn(store, 'putLabel').mockRejectedValue(new Error('idb'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    fireEvent.click(await screen.findByRole('button', { name: '맞음' }));
    expect(await screen.findByText('저장하지 못했습니다')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'false');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('저장이 끝나기 전에 같은 반복의 두 지적을 연달아 눌러도 둘 다 남는다', async () => {
    const store = await setup({
      analyses: [analysis(0, { findings: [{ index: 4, kind: 'depth', value: 1 }, { index: 4, kind: 'heel', value: 1 }] })],
    });
    const real = store.putLabel.bind(store);
    const put = vi.spyOn(store, 'putLabel').mockImplementation(async (l) => {
      await new Promise((r) => setTimeout(r, 30));
      return real(l);
    });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    const agree = await screen.findAllByRole('button', { name: '맞음' });
    fireEvent.click(agree[0]!);
    fireEvent.click(agree[1]!);
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    const last = put.mock.calls[1]![0];
    expect(last.verdicts).toHaveLength(2);
    await waitFor(async () => expect((await store.listLabels(SID))[0]!.verdicts).toHaveLength(2));
  });

  it('두 지적을 연달아 눌러 앞 저장만 실패하면 그 지적의 판정만 되돌아간다', async () => {
    const store = await setup({
      analyses: [analysis(0, { findings: [{ index: 4, kind: 'depth', value: 1 }, { index: 4, kind: 'heel', value: 1 }] })],
    });
    const real = store.putLabel.bind(store);
    let calls = 0;
    const put = vi.spyOn(store, 'putLabel').mockImplementation(async (l) => {
      calls += 1;
      if (calls === 1) {
        await new Promise((r) => setTimeout(r, 30));
        throw new Error('idb');
      }
      return real(l);
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    const agree = await screen.findAllByRole('button', { name: '맞음' });
    fireEvent.click(agree[0]!);
    fireEvent.click(agree[1]!);
    expect(await screen.findByText('저장하지 못했습니다')).toBeInTheDocument();
    expect(put).toHaveBeenCalledTimes(2);
    const after = screen.getAllByRole('button', { name: '맞음' });
    expect(after[0]).toHaveAttribute('aria-pressed', 'false');
    expect(after[1]).toHaveAttribute('aria-pressed', 'true');
    await waitFor(async () => expect((await store.listLabels(SID))[0]!.verdicts.map((v) => v.kind)).toEqual(['depth', 'heel']));
  });

  it('세트 제목에 운동 이름·횟수·목표 달성, 줄 앞에 아이콘', async () => {
    const store = await setup({
      videos: [0, 1],
      analyses: [
        analysis(0, { findings: [{ index: 4, kind: 'kneeIn', value: 1 }], notes: [{ kind: 'fastDescent', avgDescentMs: 600 }] }),
        analysis(1, { findings: [{ index: 4, kind: 'heel', value: 1 }] }),
      ],
    });
    const hit = { ...log(0, reps), endReason: 'target' as const };
    render(<FormFindings store={store} sessionId={SID} session={session([hit, log(1, reps)])} />);
    const titles = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent);
    expect(titles).toEqual(['맨몸 스쿼트 1세트  5회  ✓ 목표 달성', '맨몸 스쿼트 2세트  5회']);
    expect(screen.getAllByText('⚠')).toHaveLength(2);
    expect(screen.getAllByText('ⓘ')).toHaveLength(1);
  });

  it('영상도 분석도 없는 스쿼트 세트(녹화 실패)는 "영상 없음" 사유, 영상만 있으면 분석 중', async () => {
    const store = await setup({ videos: [1] });
    const zero = { ...log(2, []), count: 0 };
    const hang: SetLog = { ...log(3, reps), exercise: 'deadHang', exerciseIndex: 1, setIndex: 0 };
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps), log(1, reps), zero, hang])} />);
    const titles = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent);
    // 판정 설정이 있는 운동(매달리기 포함)은 녹화 대상이라 영상이 없으면 "영상 없음"으로 보인다
    expect(titles).toEqual(['맨몸 스쿼트 1세트  5회', '맨몸 스쿼트 2세트  5회', '매달리기 1세트  5회']);
    expect(screen.getAllByText('영상이 없어 분석하지 못했습니다')).toHaveLength(2);
    expect(screen.getByText('분석 중…')).toBeInTheDocument();
    expect(screen.getByText('분석 중… (0/1)')).toBeInTheDocument();
  });

  it('shallow 세트 조언은 ⓘ 줄로 보이고 "자세 지적 없음"은 보이지 않는다', async () => {
    const store = await setup({ analyses: [analysis(0, { notes: [{ kind: 'shallow', count: 4, total: 10 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText(/이번 세트는 10회 중 4회를 덜 앉았습니다\. 허벅지가 바닥과 평행해질 때까지 앉으시길 바랍니다/)).toBeInTheDocument();
    expect(screen.getAllByText('ⓘ')).toHaveLength(1);
    expect(screen.queryByText('자세 지적 없음')).toBeNull();
  });

  it('스쿼트 유형만 있으면 ⓘ 줄과 함께 "자세 지적 없음"도 보인다(유형은 오류가 아님)', async () => {
    const store = await setup({ analyses: [analysis(0, { notes: [{ kind: 'squatBias', bias: 'hip', medianDeg: 14, n: 10 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText(/엉덩이 위주 스쿼트입니다/)).toBeInTheDocument();
    expect(screen.getByText('자세 지적 없음')).toBeInTheDocument();
  });

  it('옛 분석의 depth 지적(notes 비어 있음)은 기존 문구로 계속 보인다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 4, kind: 'depth', value: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText(/허벅지가 바닥과 평행해질 때까지 앉지 않았습니다/)).toBeInTheDocument();
    expect(screen.queryByText('자세 지적 없음')).toBeNull();
  });

  it('영상이 정리된 뒤에도 videoStartedAt으로 m:ss와 ▶을 보인다', async () => {
    const onPlay = vi.fn();
    const store = await setup({ videos: [], analyses: [analysis(0, { videoStartedAt: STARTED, findings: [{ index: 4, kind: 'depth', value: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} onPlay={onPlay} />);
    expect(await screen.findByText('4번째 (0:18)  허벅지가 바닥과 평행해질 때까지 앉지 않았습니다', { normalizer: (t: string) => t })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '4번째 다시 보기' }));
    expect(onPlay).toHaveBeenCalledWith(setKey(SID, 0, 0), 4);
  });

  it('videoStartedAt이 없는 옛 분석은 영상이 정리됐어도 ▶을 보이고 시각만 뺀다', async () => {
    const store = await setup({ videos: [], analyses: [analysis(0, { findings: [{ index: 4, kind: 'depth', value: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} onPlay={vi.fn()} />);
    expect(await screen.findByText('4번째  허벅지가 바닥과 평행해질 때까지 앉지 않았습니다', { normalizer: (t: string) => t })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '4번째 다시 보기' })).toBeInTheDocument();
  });

  it('지적이 없는 세트에도 "영상 보기"가 있고 첫 반복부터 연다', async () => {
    const two = [
      { index: 1, startT: STARTED + 1000, bottomT: STARTED + 2000, endT: STARTED + 3000 },
      { index: 2, startT: STARTED + 4000, bottomT: STARTED + 5000, endT: STARTED + 6000 },
    ];
    const onPlay = vi.fn();
    const store = await setup({ analyses: [analysis(0)] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, two)])} onPlay={onPlay} />);
    expect(await screen.findByText('자세 지적 없음')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '영상 보기' }));
    expect(onPlay).toHaveBeenCalledWith(setKey(SID, 0, 0), 1);
  });

  const m = (index: number, skipped: 'noPerson' | 'oneLeg' | null) => ({
    index, bottomT: 0, kneeDeg: skipped ? null : 80, kneeAnkleRatio: skipped ? null : 1.3, heelRise: skipped ? null : 0, descentMs: skipped ? null : 900, skipped,
  });

  it('판정한 반복이 하나도 없으면 "자세 지적 없음" 대신 사람이 안 보였다는 사유', async () => {
    const store = await setup({ analyses: [analysis(0, { metrics: [m(1, 'noPerson'), m(2, 'oneLeg')] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('사람이 화면에 보이지 않아 분석하지 못했습니다')).toBeInTheDocument();
    expect(screen.queryByText('자세 지적 없음')).toBeNull();
  });

  it('판정한 반복이 없어도 깊이 조언(ⓘ)은 사유 아래에 보인다', async () => {
    const store = await setup({ analyses: [analysis(0, { metrics: [m(1, 'noPerson')], notes: [{ kind: 'shallow', count: 1, total: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('사람이 화면에 보이지 않아 분석하지 못했습니다')).toBeInTheDocument();
    expect(screen.getByText(/이번 세트는 1회 중 1회를 덜 앉았습니다/)).toBeInTheDocument();
    expect(screen.getAllByText('ⓘ')).toHaveLength(1);
  });

  it('일부 반복만 판정했으면 "n회는 판정하지 못했습니다" 한 줄을 더한다', async () => {
    const store = await setup({ analyses: [analysis(0, { metrics: [m(1, null), m(2, 'noPerson'), m(3, 'oneLeg')] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('자세 지적 없음')).toBeInTheDocument();
    expect(screen.getByText('2회는 판정하지 못했습니다')).toBeInTheDocument();
  });

  it('요약 줄이 세트별 상세보다 먼저 나온다', async () => {
    const store = await setup({
      videos: [0, 1],
      analyses: [
        analysis(0, { findings: [{ index: 4, kind: 'heel', value: 1 }], metrics: [m(1, null), m(4, null), m(5, 'noPerson')] }),
        analysis(1, { findings: [{ index: 2, kind: 'heel', value: 1 }, { index: 3, kind: 'heel', value: 1 }], notes: [{ kind: 'shallow', count: 2, total: 5 }] }),
      ],
    });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps), log(1, reps)])} />);
    const row = (await screen.findByText('뒤꿈치 들림', { selector: 'b' })).closest('.form-summary-row') as HTMLElement;
    expect(row).toHaveTextContent('뒤꿈치 들림');
    expect(row).toHaveTextContent('3회');
    expect(row).toHaveTextContent('2세트에 가장 많았습니다');
    const shallow = screen.getByText('깊이 부족', { selector: 'b' }).closest('.form-summary-row') as HTMLElement;
    expect(shallow).toHaveTextContent('깊이 부족');
    expect(shallow).toHaveTextContent('2회');
    expect(shallow).toHaveTextContent('2세트에서 나왔습니다');
    // 분석 1세트: 판정한 반복 1·4 중 지적 없는 반복 1개(1번). 5번은 판정 못 함
    expect(screen.getByText('나머지 1회는 좋았습니다')).toBeInTheDocument();
    const firstSet = screen.getAllByRole('heading', { level: 3 })[0]!;
    expect(row.compareDocumentPosition(firstSet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('지적 없는 반복이 0이면 "나머지" 줄을 숨기고, 지적도 없으면 요약 줄이 없다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 1, kind: 'heel', value: 1 }], metrics: [m(1, null)] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('뒤꿈치 들림', { selector: 'b' })).toBeInTheDocument();
    expect(screen.queryByText(/나머지/)).toBeNull();
    cleanup();
    const store2 = await setup({ analyses: [analysis(0, { metrics: [m(1, null)] })] });
    render(<FormFindings store={store2} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('나머지 1회는 좋았습니다')).toBeInTheDocument();
    expect(screen.queryByText('뒤꿈치 들림', { selector: 'b' })).toBeNull();
  });

  it('스쿼트 유형 줄의 ⓘ는 정보 색 class를 쓴다', async () => {
    const store = await setup({ analyses: [analysis(0, { notes: [{ kind: 'squatBias', bias: 'hip', medianDeg: 14, n: 10 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('ⓘ')).toHaveClass('form-icon-info');
  });

  it('요약 줄의 보기를 누르면 그 종류가 가장 많은 세트의 첫 지적 반복을 연다', async () => {
    const onPlay = vi.fn();
    const store = await setup({
      videos: [0, 1],
      analyses: [
        analysis(0, { findings: [{ index: 1, kind: 'heel', value: 1 }] }),
        analysis(1, { findings: [{ index: 5, kind: 'heel', value: 1 }, { index: 3, kind: 'heel', value: 1 }], notes: [{ kind: 'shallow', count: 2, total: 5 }] }),
      ],
    });
    const two = [
      { index: 2, startT: STARTED + 1000, bottomT: STARTED + 2000, endT: STARTED + 3000 },
      { index: 3, startT: STARTED + 4000, bottomT: STARTED + 5000, endT: STARTED + 6000 },
    ];
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps), log(1, two)])} onPlay={onPlay} />);
    fireEvent.click(await screen.findByRole('button', { name: '뒤꿈치 들림 보기' }));
    expect(onPlay).toHaveBeenLastCalledWith(setKey(SID, 0, 1), 3);
    fireEvent.click(screen.getByRole('button', { name: '깊이 부족 보기' }));
    expect(onPlay).toHaveBeenLastCalledWith(setKey(SID, 0, 1), 2);
  });

  it('onPlay가 없거나 영상 없는 세트면 요약 줄의 보기가 없다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 4, kind: 'heel', value: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('뒤꿈치 들림', { selector: 'b' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '뒤꿈치 들림 보기' })).toBeNull();
    cleanup();
    const store2 = await setup({ analyses: [analysis(0, { reason: 'noVideo', findings: [{ index: 4, kind: 'heel', value: 1 }] })] });
    render(<FormFindings store={store2} sessionId={SID} session={session([log(0, reps)])} onPlay={vi.fn()} />);
    expect(await screen.findByText('뒤꿈치 들림', { selector: 'b' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '뒤꿈치 들림 보기' })).toBeNull();
  });

  it('재생 화면에서 저장한 라벨이 요약 화면 투표 뒤에도 남는다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 4, kind: 'heel', value: 1 }, { index: 4, kind: 'kneeIn', value: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    await screen.findAllByRole('button', { name: '맞음' });
    // 재생 화면(RepPlayer)이 같은 반복에 저장한 라벨을 흉내 낸다
    await store.putLabel({ key: `${setKey(SID, 0, 0)}#4`, sessionId: SID, setKey: setKey(SID, 0, 0), index: 4, verdicts: [{ kind: 'heel', agree: true }], manual: ['bounce'], normal: false, note: '메모', updatedAt: Date.now() });
    fireEvent.click(screen.getAllByRole('button', { name: '틀림' })[1]!);
    await waitFor(async () => expect((await store.listLabels(SID))[0]!.verdicts).toHaveLength(2));
    const saved = (await store.listLabels(SID))[0]!;
    expect(saved.verdicts).toEqual(expect.arrayContaining([{ kind: 'heel', agree: true }, { kind: 'kneeIn', agree: false }]));
    expect(saved.manual).toEqual(['bounce']);
    expect(saved.note).toBe('메모');
  });

  it('reloadKey가 바뀌면 저장소의 라벨을 다시 읽어 표시한다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 4, kind: 'heel', value: 1 }] })] });
    const ui = (k: number) => <FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} reloadKey={k} />;
    const { rerender } = render(ui(0));
    expect(await screen.findByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'false');
    await store.putLabel({ key: `${setKey(SID, 0, 0)}#4`, sessionId: SID, setKey: setKey(SID, 0, 0), index: 4, verdicts: [{ kind: 'heel', agree: true }], manual: [], normal: false, note: '', updatedAt: 1 });
    rerender(ui(1));
    await waitFor(() => expect(screen.getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'true'));
  });
});

describe('FormFindings 줄바꿈', () => {
  it('요약 줄의 이름·횟수·"회"는 한 덩어리(.form-summary-head)로 묶여 한 줄에 놓인다', async () => {
    const store = await setup({ analyses: [analysis(0, { findings: [{ index: 1, kind: 'heel', value: 1 }], notes: [{ kind: 'shallow', count: 2, total: 5 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    const name = await screen.findByText('깊이 부족', { selector: 'b' });
    const head = name.parentElement as HTMLElement;
    expect(head).toHaveClass('form-summary-head');
    expect(head.textContent).toBe('깊이 부족 2회');
  });

  it('세트별 지적 줄의 ⚠는 문장과 같은 덩어리(.form-finding-main) 안에 있다', async () => {
    const store = await setup({ videos: [0], analyses: [analysis(0, { findings: [{ index: 4, kind: 'heel', value: 1 }] })] });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    const icon = await screen.findByText('⚠');
    const main = icon.parentElement as HTMLElement;
    expect(main).toHaveClass('form-finding-main');
    expect(main.querySelector('.form-finding-text')).not.toBeNull();
  });
});

describe('FormFindings 최종 검토 수정', () => {
  const mm = (index: number) => ({ index, bottomT: 0, kneeDeg: 80, kneeAnkleRatio: 1.3, heelRise: 0, descentMs: 900, skipped: null });
  const keyOf = (e: number, i: number) => setKey(SID, e, i);
  const logAt = (exerciseIndex: number, setIndex: number, rs: SetLog['reps']): SetLog => ({ ...log(setIndex, rs), exerciseIndex });
  const analysisAt = (e: number, i: number, over: Partial<SetAnalysis> = {}): SetAnalysis => ({ ...analysis(i, over), key: keyOf(e, i) });
  const videoAt = (e: number, i: number): SetVideo => ({ ...video(i), key: keyOf(e, i), exerciseIndex: e });

  it('같은 세트에 shallow 4/10, 지적 없는 metrics 10개면 나머지 6회는 좋았습니다', async () => {
    const store = await setup({
      analyses: [analysis(0, { metrics: Array.from({ length: 10 }, (_, i) => mm(i + 1)), notes: [{ kind: 'shallow', count: 4, total: 10 }] })],
    });
    render(<FormFindings store={store} sessionId={SID} session={session([log(0, reps)])} />);
    expect(await screen.findByText('나머지 6회는 좋았습니다')).toBeInTheDocument();
  });

  it('스쿼트가 두 번 든 루틴에서 1번 운동 2세트와 2번 운동 2세트는 따로 센다', async () => {
    const store = createMemoryMediaStore();
    await store.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
    await store.putVideo(videoAt(0, 1));
    await store.putVideo(videoAt(1, 1));
    await store.putAnalysis(analysisAt(0, 1, { findings: [{ index: 1, kind: 'heel', value: 1 }] }));
    await store.putAnalysis(analysisAt(1, 1, { findings: [{ index: 1, kind: 'heel', value: 1 }] }));
    render(<FormFindings store={store} sessionId={SID} session={session([logAt(0, 1, reps), logAt(1, 1, reps)])} />);
    const row = (await screen.findByText('뒤꿈치 들림', { selector: 'b' })).closest('.form-summary-row') as HTMLElement;
    expect(row).toHaveTextContent('2회');
    // 서로 다른 운동의 같은 세트 번호를 합치면 "2세트에서 나왔습니다"가 된다
    expect(row).toHaveTextContent('2세트에 가장 많았습니다');
  });

  it('보기는 실제 가장 많은 세트를 연다', async () => {
    const onPlay = vi.fn();
    const store = createMemoryMediaStore();
    await store.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
    for (const [e, i] of [[0, 1], [1, 1]] as const) await store.putVideo(videoAt(e, i));
    await store.putAnalysis(analysisAt(0, 1, { findings: [{ index: 1, kind: 'heel', value: 1 }] }));
    await store.putAnalysis(analysisAt(1, 1, { findings: [{ index: 2, kind: 'heel', value: 1 }, { index: 3, kind: 'heel', value: 1 }] }));
    const r2 = [
      { index: 2, startT: STARTED + 1000, bottomT: STARTED + 2000, endT: STARTED + 3000 },
      { index: 3, startT: STARTED + 4000, bottomT: STARTED + 5000, endT: STARTED + 6000 },
    ];
    render(<FormFindings store={store} sessionId={SID} session={session([logAt(0, 1, reps), logAt(1, 1, r2)])} onPlay={onPlay} />);
    fireEvent.click(await screen.findByRole('button', { name: '뒤꿈치 들림 보기' }));
    expect(onPlay).toHaveBeenLastCalledWith(keyOf(1, 1), 2);
  });
});
