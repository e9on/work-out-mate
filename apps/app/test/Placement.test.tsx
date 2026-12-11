import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Equipment, ExerciseId, Routine } from '@wom/core';
import type { EngineView } from '../src/workout/engine';
import { Placement } from '../src/screens/Placement';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { DEFAULT_SETTINGS } from '../src/form/types';

afterEach(cleanup);

const BENCH_NOTE = '안전 바를 설치하거나 보조자와 함께 하십시오. 혼자라면 실패 지점까지 하지 마십시오.';
const TRICEPS_NOTE = '덤벨이 머리 뒤로 지나갑니다. 실패 지점까지 하지 마십시오.';

const routineOf = (exercise: ExerciseId, equipment?: Equipment): Routine => ({
  id: 'r1', name: '루틴', order: 0, createdAt: 0, updatedAt: 0,
  exercises: [{ exercise, ...(equipment ? { equipment } : {}), sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }],
});
const waiting: EngineView = {
  phase: 'set', paused: false, exerciseIndex: 0, setIndex: 0,
  set: { setPhase: 'waitingReady', tracker: {} as never, count: 0, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null },
  rest: null, lastEvents: [], cameraError: null, ended: null,
};
const settle = () => act(async () => { await new Promise((res) => setTimeout(res, 0)); });

describe('안전 안내 상자', () => {
  it('바벨 벤치프레스는 다시 보지 않기를 눌러도 안전 안내가 보인다', async () => {
    const store = createMemoryMediaStore();
    const routine = routineOf('dumbbellBench', 'barbell');
    const r = render(<Placement view={waiting} routine={routine} mediaStore={store} />);
    expect(await screen.findByText(BENCH_NOTE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: '다시 보지 않기' }));
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    await waitFor(async () => expect((await store.getSettings()).placementHidden).toEqual(['dumbbellBench']));
    r.unmount();

    render(<Placement view={waiting} routine={routine} mediaStore={store} />);
    await settle();
    expect(screen.getByText(BENCH_NOTE)).toBeInTheDocument();
    // 촬영 안내 줄은 숨고 안전 안내만 남는다. 다시 닫을 수 있다
    expect(screen.queryByText('옆에서 허리 높이에 두십시오')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: '다시 보지 않기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.queryByText(BENCH_NOTE)).toBeNull();
  });

  it('덤벨 벤치프레스에는 안전 안내가 없다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellBench')} />);
    expect(screen.getByText('옆에서 허리 높이에 두십시오')).toBeInTheDocument();
    expect(screen.queryByText(BENCH_NOTE)).toBeNull();
    expect(screen.queryByRole('note', { name: '안전 안내' })).toBeNull();
  });

  it('안전 안내는 카드 위쪽(촬영 안내 줄보다 앞)에 있다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellBench', 'barbell')} />);
    const note = screen.getByRole('note', { name: '안전 안내' });
    const line = screen.getByText('옆에서 허리 높이에 두십시오');
    expect(note.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note).toHaveTextContent(BENCH_NOTE);
  });

  it('오버헤드 트라이셉스 익스텐션도 숨겨도 안전 안내가 보인다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['overheadTricepsExtension'] });
    render(<Placement view={waiting} routine={routineOf('overheadTricepsExtension')} mediaStore={store} />);
    expect(await screen.findByText(TRICEPS_NOTE)).toBeInTheDocument();
  });

  it('안전 안내가 없는 운동은 숨기면 아무것도 그리지 않는다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['dumbbellBench'] });
    render(<Placement view={waiting} routine={routineOf('dumbbellBench')} mediaStore={store} />);
    await settle();
    expect(screen.queryByRole('region', { name: '카메라 배치 안내' })).toBeNull();
  });
});

describe('새 운동 촬영 안내', () => {
  it('바벨 벤치프레스는 옆에서 찍고 발 쪽 촬영을 말하지 않는다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellBench', 'barbell')} />);
    expect(screen.getByText('옆에서 허리 높이에 두십시오')).toBeInTheDocument();
    expect(screen.queryByText(/발 쪽/)).toBeNull();
  });

  it('원암 로우는 당기는 팔이 카메라 쪽이 되게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('oneArmRow')} />);
    expect(screen.getByText('옆에서 허리 높이에 두십시오')).toBeInTheDocument();
    expect(screen.getByText('왼쪽 팔로 당기십시오. 당기는 팔이 카메라를 향하게 서십시오')).toBeInTheDocument();
  });

  it('불가리안은 왼쪽 다리를 카메라 쪽으로, 가벼운 무게부터 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('bulgarianSplitSquat', 'dumbbell')} />);
    expect(screen.getByText('왼쪽 다리가 카메라를 향하게 서십시오')).toBeInTheDocument();
    expect(screen.getByText('균형을 잃기 쉬우니 가벼운 무게부터 시작하십시오')).toBeInTheDocument();
  });

  it('숄더 프레스는 정면에서, 앉아서 하도록 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('shoulderPress')} />);
    expect(screen.getByText('정면에서 허리 높이에 두십시오')).toBeInTheDocument();
    expect(screen.getByText('등받이 있는 벤치에 앉아서 하십시오')).toBeInTheDocument();
  });

  it('오버헤드 프레스는 랙 안에서 안전 바를 맞추도록 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('overheadPress')} />);
    expect(screen.getByText('랙 안에서 안전 바 높이를 맞추고 하십시오')).toBeInTheDocument();
  });

  it('힙 쓰러스트는 엉덩이가 가리지 않게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('hipThrust')} />);
    expect(screen.getByText('옆에서 허리 높이에 두십시오')).toBeInTheDocument();
    expect(screen.getByText('벤치나 원판이 엉덩이를 가리지 않게 하십시오')).toBeInTheDocument();
  });
});
