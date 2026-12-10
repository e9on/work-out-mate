import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Routine, SetLog } from '@wom/core';
import type { EngineView } from '../src/workout/engine';
import { setName } from '../src/domain/format';
import { Workout } from '../src/screens/Workout';
import { Rest } from '../src/screens/Rest';
import { SetTable } from '../src/screens/SetTable';
import { FakePose } from './fakeWorkout';

afterEach(cleanup);

const ROUTINE: Routine = {
  id: 'r1', name: '팔', order: 0, createdAt: 0, updatedAt: 0,
  exercises: [{ exercise: 'dumbbellCurl', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }],
};
const view = (p: Partial<EngineView> = {}): EngineView => ({
  phase: 'set', paused: false, exerciseIndex: 0, setIndex: 0,
  set: { setPhase: 'active', tracker: {} as never, count: 3, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null },
  rest: null, lastEvents: [], cameraError: null, ended: null, ...p,
});
const log = (setIndex: number, side?: 'left' | 'right'): SetLog => ({
  exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 10 }, count: 10, heldMs: 0, negativeDescentMs: [], startT: 0, endT: 1,
  endReason: 'target', exerciseIndex: 0, setIndex, restTakenMs: null, ...(side ? { side } : {}),
});

describe('한쪽 운동 세트 이름', () => {
  it('setName: 한쪽 운동은 루틴 세트 번호와 쪽, 다른 운동은 세트 번호만', () => {
    expect(setName('dumbbellCurl', 0)).toBe('1세트 왼쪽');
    expect(setName('dumbbellCurl', 3)).toBe('2세트 오른쪽');
    expect(setName('lunge', 4)).toBe('3세트 왼쪽');
    expect(setName('squat', 3)).toBe('4세트');
  });

  it('운동 중 화면: "덤벨 컬 2/3세트 오른쪽", 진행 막대는 루틴 세트 기준', () => {
    const { container } = render(<Workout view={view({ setIndex: 3, side: 'right' })} routine={ROUTINE} pose={new FakePose()} onPause={vi.fn()} onResume={vi.fn()} onSkip={vi.fn()} onStop={vi.fn()} onEndSet={vi.fn()} />);
    expect(screen.getByText('덤벨 컬 2/3세트 오른쪽')).toBeInTheDocument();
    const segs = [...container.querySelectorAll('.seg')].map((e) => e.className.replace('seg ', ''));
    expect(segs).toEqual(['seg-done', 'seg-current', 'seg-todo']);
  });

  it('쉬는 시간의 다음 세트도 쪽으로 쓴다', () => {
    const v = view({ phase: 'rest', set: null, rest: { remainingMs: 30000, totalMs: 60000, next: { exerciseIndex: 0, setIndex: 2, side: 'left', exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 10 } } } });
    render(<Rest view={v} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} />);
    expect(screen.getByText('덤벨 컬 2세트 왼쪽 · 10회')).toBeInTheDocument();
  });

  it('세트 표도 쪽으로 쓴다', () => {
    render(<SetTable sets={[log(0, 'left'), log(1, 'right')]} />);
    expect(screen.getByText('덤벨 컬 1세트 왼쪽')).toBeInTheDocument();
    expect(screen.getByText('덤벨 컬 1세트 오른쪽')).toBeInTheDocument();
  });
});
