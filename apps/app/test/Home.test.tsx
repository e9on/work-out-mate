import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Routine, WorkoutSession } from '@wom/core';
import { Home } from '../src/screens/Home';
import { createMemoryStorage } from '../src/storage/memoryStorage';

const routine = (id: string, name: string, order: number): Routine => ({
  id, name, order, createdAt: 1, updatedAt: 1,
  exercises: [{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }],
});
const session = (id: string, r: Routine, endedAt: number, completed = true): WorkoutSession => ({
  id, routineId: r.id, routineName: r.name, startedAt: endedAt - 10, endedAt, completed, sets: [],
});
const handlers = () => ({ onStart: vi.fn(), onEdit: vi.fn() });

describe('Home', () => {
  it('방식을 저장하면 홈 루틴 목록에 친업으로 보인다', async () => {
    const storage = createMemoryStorage();
    const r: Routine = { ...routine('a', '당기기', 0), exercises: [{ exercise: 'pullup', sets: 3, target: { kind: 'reps', reps: 5 }, restSec: 60, variant: 'chinup' }] };
    await storage.saveRoutine(r);
    render(<Home storage={storage} {...handlers()} />);
    expect((await screen.findAllByText(/친업/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/턱걸이/)).toBeNull();
  });

  it('initial(시작 화면에서 읽은 데이터)이 있으면 첫 그림부터 루틴을 보인다', () => {
    const a = routine('a', '상체데이', 1);
    const b = routine('b', '하체데이', 0);
    const storage = createMemoryStorage();
    storage.listRoutines = () => new Promise(() => undefined); // 다시 읽기가 끝나지 않아도
    render(<Home storage={storage} initial={{ routines: [a, b], sessions: [] }} {...handlers()} />);
    const list = screen.getByRole('list', { name: '루틴 목록' });
    expect(within(list).getAllByRole('button', { name: /편집$/ }).map((x) => x.textContent)).toEqual([
      expect.stringContaining('하체데이'),
      expect.stringContaining('상체데이'),
    ]);
  });

  it('제목과 루틴이 없을 때의 안내·만들기 버튼', async () => {
    const h = handlers();
    render(<Home storage={createMemoryStorage()} {...h} />);
    expect(screen.getByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
    expect(await screen.findByText('루틴을 먼저 만드시길 바랍니다')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '루틴 만들기' }));
    expect(h.onEdit).toHaveBeenCalledWith();
  });

  it('마지막 완료 루틴의 다음 순서를 "N번째"와 함께 추천하고 시작하면 루틴을 넘긴다', async () => {
    const storage = createMemoryStorage();
    const a = routine('a', '상체데이', 0);
    const b = routine('b', '하체데이', 1);
    await storage.saveRoutine(a);
    await storage.saveRoutine(b);
    await storage.saveSession(session('s1', a, 100));
    await storage.saveSession(session('s2', b, 200));
    await storage.saveSession(session('s3', a, 300));
    await storage.saveSession(session('s4', b, 400, false));
    const h = handlers();
    render(<Home storage={storage} {...h} />);
    expect(await screen.findByRole('heading', { name: '하체데이 2번째' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '시작' }));
    expect(h.onStart).toHaveBeenCalledWith(b);
  });

  it('추천 판에 운동 칩이 세트×횟수로 보인다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine({
      ...routine('a', '상체데이', 0),
      exercises: [
        { exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 12 }, restSec: 60 },
        { exercise: 'deadHang', sets: 2, target: { kind: 'seconds', seconds: 30 }, restSec: 60 },
      ],
    });
    render(<Home storage={storage} {...handlers()} />);
    const panel = (await screen.findByRole('heading', { name: '상체데이 1번째' })).closest('section')!;
    expect(within(panel).getByText('맨몸 스쿼트 3×12')).toBeInTheDocument();
    expect(within(panel).getByText('매달리기 30초')).toBeInTheDocument();
  });

  it('날짜를 기기 시간대 기준 "M월 D일 요일"로 보인다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 12, 0, 0));
    try {
      render(<Home storage={createMemoryStorage()} {...handlers()} />);
      expect(await screen.findByText('12월 3일 목요일')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('머리의 "+ 새 루틴"을 누르면 새 루틴 편집으로 간다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine(routine('a', '상체데이', 0));
    const h = handlers();
    render(<Home storage={storage} {...h} />);
    await screen.findByRole('heading', { name: '상체데이 1번째' });
    fireEvent.click(screen.getByRole('button', { name: '+ 새 루틴' }));
    expect(h.onEdit).toHaveBeenCalledWith();
  });

  it('지워진 루틴의 세션이 마지막이면 남은 루틴 중 첫 번째를 추천한다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine(routine('a', '상체데이', 0));
    await storage.saveSession(session('s1', routine('gone', '지운루틴', 5), 100));
    render(<Home storage={storage} {...handlers()} />);
    expect(await screen.findByRole('heading', { name: '상체데이 1번째' })).toBeInTheDocument();
  });

  it('목록의 루틴을 눌러 시작하거나 편집한다', async () => {
    const storage = createMemoryStorage();
    const a = routine('a', '상체데이', 0);
    await storage.saveRoutine(a);
    const h = handlers();
    render(<Home storage={storage} {...h} />);
    await screen.findByRole('heading', { name: '상체데이 1번째' });
    fireEvent.click(screen.getByRole('button', { name: '상체데이 시작' }));
    expect(h.onStart).toHaveBeenCalledWith(a);
    fireEvent.click(screen.getByRole('button', { name: '상체데이 편집' }));
    expect(h.onEdit).toHaveBeenCalledWith(a);
  });

  it('위로/아래로로 이웃과 order를 바꿔 저장하고 목록을 다시 읽는다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine(routine('a', '상체데이', 0));
    await storage.saveRoutine(routine('b', '하체데이', 1));
    render(<Home storage={storage} {...handlers()} />);
    await screen.findByRole('heading', { name: '상체데이 1번째' });
    expect(screen.getByRole('button', { name: '상체데이 위로' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '하체데이 아래로' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '하체데이 위로' }));
    await waitFor(async () => expect((await storage.listRoutines()).map((r) => r.id)).toEqual(['b', 'a']));
    const list = screen.getByRole('list', { name: '루틴 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('하체데이'));
    expect(screen.getByRole('button', { name: '하체데이 위로' })).toBeDisabled();
  });

  it('order가 겹친 데이터에서도 위로가 동작하고, 화면 순서대로 0..n-1을 매겨 바뀐 루틴만 저장한다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine(routine('a', '상체데이', 0));
    await storage.saveRoutine(routine('b', '하체데이', 0));
    await storage.saveRoutine(routine('c', '전신데이', 1));
    const save = vi.spyOn(storage, 'saveRoutine');
    render(<Home storage={storage} {...handlers()} />);
    await screen.findByRole('heading', { name: '상체데이 1번째' });
    fireEvent.click(screen.getByRole('button', { name: '하체데이 위로' }));
    await waitFor(async () => expect((await storage.listRoutines()).map((r) => [r.id, r.order])).toEqual([['b', 0], ['a', 1], ['c', 2]]));
    // b는 order 0 그대로라 저장하지 않는다
    expect(save.mock.calls.map((c) => c[0].id).sort()).toEqual(['a', 'c']);
    const list = screen.getByRole('list', { name: '루틴 목록' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('하체데이'));
  });

  it('순서를 바꾸는 중에는 위로/아래로 버튼을 막는다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine(routine('a', '상체데이', 0));
    await storage.saveRoutine(routine('b', '하체데이', 1));
    await storage.saveRoutine(routine('c', '전신데이', 2));
    render(<Home storage={storage} {...handlers()} />);
    await screen.findByRole('heading', { name: '상체데이 1번째' });
    let open!: () => void;
    const gate = new Promise<void>((res) => (open = res));
    const real = storage.saveRoutine.bind(storage);
    storage.saveRoutine = async (r) => {
      await gate;
      await real(r);
    };
    fireEvent.click(screen.getByRole('button', { name: '전신데이 위로' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '상체데이 아래로' })).toBeDisabled());
    expect(screen.getByRole('button', { name: '하체데이 위로' })).toBeDisabled();
    open();
    await waitFor(async () => expect((await storage.listRoutines()).map((r) => r.id)).toEqual(['a', 'c', 'b']));
    await waitFor(() => expect(screen.getByRole('button', { name: '상체데이 아래로' })).toBeEnabled());
  });
});
