import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SetLog, WorkoutSession } from '@wom/core';
import type { CoachQueue } from '../src/coach/coachQueue';
import { CoachNotes } from '../src/screens/CoachNotes';
import { Summary } from '../src/screens/Summary';
import { SessionDetail } from '../src/screens/SessionDetail';
import type { CoachNote } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';

const setLog = (exerciseIndex: number, setIndex: number, o: Partial<SetLog> = {}): SetLog => ({
  exercise: 'squat',
  target: { kind: 'reps', reps: 10 },
  count: 10,
  weightKg: 60,
  heldMs: 0,
  negativeDescentMs: [],
  startT: 0,
  endT: 0,
  endReason: 'target',
  exerciseIndex,
  setIndex,
  restTakenMs: null,
  ...o,
});
const session = (sets: SetLog[]): WorkoutSession => ({ id: 's1', routineId: 'r1', routineName: '루틴', startedAt: 1, endedAt: 1000, completed: true, sets });
const two = () => session([setLog(0, 0), setLog(1, 0, { exercise: 'pushup', weightKg: undefined, count: 12 })]);
const one = () => session([setLog(0, 0)]);
const note = (exerciseIndex: number, text: string): CoachNote => ({
  key: `s1/${exerciseIndex}`, sessionId: 's1', exerciseIndex, factsKey: 'k', text, source: 'template', reasons: [], model: null, createdAt: 1,
});

function fakeQueue() {
  const cbs = new Set<(id: string) => void>();
  const q: CoachQueue = {
    ensure: vi.fn(async () => undefined),
    resumePending: vi.fn(async () => undefined),
    onProgress: (cb) => {
      cbs.add(cb);
      return () => cbs.delete(cb);
    },
    dispose: () => undefined,
  };
  return { q, fire: (id: string) => act(() => cbs.forEach((cb) => cb(id))) };
}

describe('CoachNotes', () => {
  it('shows_note_text: 블록 2개의 이름과 본문이 보인다', async () => {
    const store = createMemoryMediaStore();
    await store.putCoachNote(note(0, '첫째 운동 말입니다.'));
    await store.putCoachNote(note(1, '둘째 운동 말입니다.'));
    const { q } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={two()} />);
    expect(await screen.findByText('첫째 운동 말입니다.')).toBeInTheDocument();
    expect(screen.getByText('둘째 운동 말입니다.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '코치' })).toBeInTheDocument();
    expect(document.querySelectorAll('.coach-note-name')).toHaveLength(2);
  });

  it('코치 칸은 자세 분석 칸 스타일을 빌리지 않고, 기다림 줄에는 coach-note-waiting이 붙는다', async () => {
    const store = createMemoryMediaStore();
    await store.putCoachNote(note(0, '첫째 운동 말입니다.'));
    const { q } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={two()} />);
    await screen.findByText('첫째 운동 말입니다.');
    const region = screen.getByRole('region', { name: '코치' });
    expect(region).toHaveClass('coach-notes');
    expect(region).not.toHaveClass('form-findings');
    expect(region.querySelector('h2')).toHaveClass('coach-title');
    const waiting = screen.getByRole('status');
    expect(waiting).toHaveTextContent('기록을 살펴보는 중입니다');
    expect(waiting).toHaveClass('coach-note-text', 'coach-note-waiting');
  });

  it('문장마다 p.coach-note-sentence로 그려진다', async () => {
    const store = createMemoryMediaStore();
    await store.putCoachNote(note(0, '첫째 문장입니다. 둘째 문장은 0.9초였습니다. 셋째 문장입니다.'));
    const { q } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={one()} />);
    await screen.findByText('첫째 문장입니다.');
    const ps = document.querySelectorAll('div.coach-note-text > p.coach-note-sentence');
    expect([...ps].map((p) => p.textContent)).toEqual(['첫째 문장입니다.', '둘째 문장은 0.9초였습니다.', '셋째 문장입니다.']);
  });

  it('shows_waiting_then_text: 기다리다가 알림이 오면 본문으로 바뀐다', async () => {
    const store = createMemoryMediaStore();
    const { q, fire } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={one()} />);
    expect(await screen.findByRole('status')).toHaveTextContent('기록을 살펴보는 중입니다');
    await store.putCoachNote(note(0, '다 만든 말입니다.'));
    fire('s1');
    expect(await screen.findByText('다 만든 말입니다.')).toBeInTheDocument();
    expect(screen.queryByText('기록을 살펴보는 중입니다')).toBeNull();
  });

  it('다른 세션 알림은 무시한다', async () => {
    const store = createMemoryMediaStore();
    const { q, fire } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={one()} />);
    await screen.findByRole('status');
    await store.putCoachNote(note(0, '말'));
    fire('other');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('말')).toBeNull();
  });

  it('single_block_no_name: 블록이 하나면 운동 이름 줄이 없다', async () => {
    const store = createMemoryMediaStore();
    await store.putCoachNote(note(0, '하나뿐인 말입니다.'));
    const { q } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={one()} />);
    await screen.findByText('하나뿐인 말입니다.');
    expect(document.querySelectorAll('.coach-note-name')).toHaveLength(0);
  });

  it('calls_ensure_once: 그릴 때 ensure(session.id)가 1번 불린다', async () => {
    const store = createMemoryMediaStore();
    const { q, fire } = fakeQueue();
    render(<CoachNotes store={store} queue={q} session={one()} />);
    await screen.findByRole('status');
    fire('s1');
    expect(q.ensure).toHaveBeenCalledTimes(1);
    expect(q.ensure).toHaveBeenCalledWith('s1');
  });

  it('빈 말(factsError)인 블록은 그리지 않고, 모두 비면 칸 전체를 그리지 않는다', async () => {
    const store = createMemoryMediaStore();
    await store.putCoachNote(note(0, ''));
    await store.putCoachNote(note(1, '둘째 말입니다.'));
    const { q } = fakeQueue();
    const { unmount } = render(<CoachNotes store={store} queue={q} session={two()} />);
    await screen.findByText('둘째 말입니다.');
    expect(document.querySelectorAll('.coach-note')).toHaveLength(1);
    unmount();
    await store.putCoachNote(note(1, ''));
    render(<CoachNotes store={store} queue={q} session={two()} />);
    await waitFor(() => expect(q.ensure).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('region', { name: '코치' })).toBeNull();
  });

  it('no_queue_no_panel: coachQueue가 없으면 Summary·SessionDetail에 코치 칸이 없다', async () => {
    const store = createMemoryMediaStore();
    const storage = createMemoryStorage();
    await storage.saveSession(one());
    const { unmount } = render(<Summary session={one()} onHome={() => undefined} mediaStore={store} />);
    expect(screen.queryByRole('region', { name: '코치' })).toBeNull();
    unmount();
    render(<SessionDetail storage={storage} sessionId="s1" onBack={() => undefined} mediaStore={store} />);
    await screen.findByText('루틴');
    expect(screen.queryByRole('region', { name: '코치' })).toBeNull();
  });

  it('coachQueue가 있으면 Summary에 코치 칸이 나온다', async () => {
    const store = createMemoryMediaStore();
    const { q } = fakeQueue();
    render(<Summary session={one()} onHome={() => undefined} mediaStore={store} coachQueue={q} />);
    expect(await screen.findByRole('region', { name: '코치' })).toBeInTheDocument();
  });
});
