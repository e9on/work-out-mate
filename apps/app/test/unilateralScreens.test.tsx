import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Routine, SetLog } from '@wom/core';
import type { EngineView } from '../src/workout/engine';
import { isUnilateralItem, setName, setTitle, itemVariant } from '../src/domain/format';
import { setVariant } from '../src/form/setEquipment';
import { Workout } from '../src/screens/Workout';
import { Rest } from '../src/screens/Rest';
import { SetTable } from '../src/screens/SetTable';
import { FakePose } from './fakeWorkout';
import { makeSetLog } from './fixtures';

afterEach(cleanup);

const ROUTINE: Routine = {
  id: 'r1', name: '팔', order: 0, createdAt: 0, updatedAt: 0,
  exercises: [{ exercise: 'dumbbellCurl', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }],
};
const view = (p: Partial<EngineView> = {}): EngineView => ({
  phase: 'set', paused: false, exerciseIndex: 0, setIndex: 0,
  set: { setPhase: 'active', tracker: {} as never, count: 3, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null },
  rest: null, lastEvents: [], cameraError: null, ended: null, nextWeightKg: null, shortEndAsk: null, ...p,
});
const log = (setIndex: number, side?: 'left' | 'right'): SetLog =>
  makeSetLog({ exercise: 'dumbbellCurl', endT: 1, setIndex, ...(side ? { side } : {}) });

describe('한쪽 운동 세트 이름', () => {
  it('setName: 한쪽 운동은 루틴 세트 번호와 쪽, 다른 운동은 세트 번호만', () => {
    expect(setName('dumbbellCurl', 0, 'dumbbell')).toBe('1세트 왼쪽');
    expect(setName('dumbbellCurl', 3, 'dumbbell')).toBe('2세트 오른쪽');
    expect(setName('lunge', 4, 'barbell')).toBe('3세트 왼쪽');
    expect(setName('squat', 3, 'barbell')).toBe('4세트');
  });

  it('번갈아 방식은 한쪽 운동이 아니라 세트 이름에 쪽이 붙지 않는다', () => {
    expect(isUnilateralItem({ exercise: 'dumbbellCurl', variant: 'alternating' })).toBe(false);
    expect(isUnilateralItem({ exercise: 'hammerCurl', variant: 'alternating' })).toBe(false);
    expect(isUnilateralItem({ exercise: 'dumbbellCurl' })).toBe(true);
    expect(isUnilateralItem({ exercise: 'dumbbellCurl', variant: 'standard' })).toBe(true);
    expect(setName('dumbbellCurl', 1, 'dumbbell', 'alternating')).toBe('2세트');
    expect(setName('dumbbellCurl', 1, 'dumbbell')).toBe('1세트 오른쪽');
    expect(setTitle({ exercise: 'dumbbellCurl', variant: 'alternating' }, 1)).toBe('얼터네이트 덤벨 컬 2세트');
  });

  it('바벨인데 번갈아가 저장된 기록은 기본 방식으로 읽는다', () => {
    expect(itemVariant({ exercise: 'dumbbellCurl', equipment: 'barbell', variant: 'alternating' })).toBe('standard');
    expect(itemVariant({ exercise: 'dumbbellCurl', equipment: 'dumbbell', variant: 'alternating' })).toBe('alternating');
    expect(setVariant({ exercise: 'dumbbellCurl', equipment: 'barbell', variant: 'alternating' })).toBe('standard');
    expect(setVariant({ exercise: 'dumbbellCurl', variant: 'alternating' })).toBe('alternating');
    expect(setTitle({ exercise: 'dumbbellCurl', equipment: 'barbell', variant: 'alternating' }, 1)).toBe('바벨 컬 2세트');
  });

  it('바벨 컬 세트 이름에는 왼쪽·오른쪽이 붙지 않는다', async () => {
    expect(setName('dumbbellCurl', 1, 'barbell')).toBe('2세트');
    const barbell: Routine = { ...ROUTINE, exercises: [{ ...ROUTINE.exercises[0]!, equipment: 'barbell' }] };
    const w = render(<Workout view={view({ setIndex: 1 })} routine={barbell} pose={new FakePose()} onPause={vi.fn()} onResume={vi.fn()} onSkip={vi.fn()} onStop={vi.fn()} onEndSet={vi.fn()} />);
    expect(screen.getByText('바벨 컬 2/3세트')).toBeInTheDocument();
    w.unmount();
    render(<SetTable sets={[{ ...log(0), equipment: 'barbell' }, { ...log(1), equipment: 'barbell' }]} />);
    expect(screen.getByText('바벨 컬 1세트')).toBeInTheDocument();
    expect(screen.getByText('바벨 컬 2세트')).toBeInTheDocument();
    cleanup();
    const v = view({ phase: 'rest', set: null, rest: { remainingMs: 30000, totalMs: 60000, next: { exerciseIndex: 0, setIndex: 2, exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 10 } } } });
    render(<Rest view={v} routine={barbell} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByText('바벨 컬 3세트 · 10회')).toBeInTheDocument();
    cleanup();
    const { Placement } = await import('../src/screens/Placement');
    const waiting = view({ set: { setPhase: 'waitingReady', tracker: {} as never, count: 0, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null } });
    render(<Placement view={waiting} routine={barbell} />);
    expect(screen.getByRole('heading', { name: '바벨 컬' })).toBeInTheDocument();
    expect(screen.queryByText('왼쪽 팔이 카메라를 향하게 서시길 바랍니다')).toBeNull();
  });

  it('운동 중 화면: "덤벨 컬 2/3세트 오른쪽", 진행 막대는 루틴 세트 기준', () => {
    const { container } = render(<Workout view={view({ setIndex: 3, side: 'right' })} routine={ROUTINE} pose={new FakePose()} onPause={vi.fn()} onResume={vi.fn()} onSkip={vi.fn()} onStop={vi.fn()} onEndSet={vi.fn()} />);
    expect(screen.getByText('덤벨 컬 2/3세트 오른쪽')).toBeInTheDocument();
    const segs = [...container.querySelectorAll('.seg')].map((e) => e.className.replace('seg ', ''));
    expect(segs).toEqual(['seg-done', 'seg-current', 'seg-todo']);
  });

  it('쉬는 시간의 다음 세트도 쪽으로 쓴다', () => {
    const v = view({ phase: 'rest', set: null, rest: { remainingMs: 30000, totalMs: 60000, next: { exerciseIndex: 0, setIndex: 2, side: 'left', exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 10 } } } });
    render(<Rest view={v} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByText('덤벨 컬 2세트 왼쪽 · 10회')).toBeInTheDocument();
  });

  it('세트 표도 쪽으로 쓴다', () => {
    render(<SetTable sets={[log(0, 'left'), log(1, 'right')]} />);
    expect(screen.getByText('덤벨 컬 1세트 왼쪽')).toBeInTheDocument();
    expect(screen.getByText('덤벨 컬 1세트 오른쪽')).toBeInTheDocument();
  });
});

describe('쪽 전환 대기 화면', () => {
  const sw = (exercise: 'dumbbellCurl' | 'lunge') =>
    view({ phase: 'rest', set: null, setIndex: 0, side: 'left', rest: { remainingMs: 4200, totalMs: 5000, switchSide: true, next: { exerciseIndex: 0, setIndex: 1, side: 'right', exercise, target: { kind: 'reps', reps: 10 } } } });

  it('쉬는 시간 대신 "반대쪽으로 바꾸시길 바랍니다"와 오른쪽 팔 안내, 남은 초, 바로 시작(+10초 없음)', () => {
    const { container } = render(<Rest view={sw('dumbbellCurl')} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByRole('region', { name: '반대쪽으로 바꾸기' })).toBeInTheDocument();
    expect(screen.getByText('반대쪽으로 바꾸시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('오른쪽 팔이 카메라를 향하게 서시길 바랍니다')).toBeInTheDocument();
    expect(container.querySelector('.rest-count')?.textContent).toBe('5');
    expect(screen.queryByText('쉬는 시간')).toBeNull();
    expect(screen.queryByRole('button', { name: '10초 더 쉬기' })).toBeNull();
    expect(screen.getByRole('button', { name: '바로 시작' })).toBeInTheDocument();
  });

  it('런지는 다리', () => {
    render(<Rest view={sw('lunge')} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByText('오른쪽 다리가 카메라를 향하게 서시길 바랍니다')).toBeInTheDocument();
  });
});

describe('운동별 카메라 배치 안내와 대기 문구', () => {
  const routineOf = (exercise: Routine['exercises'][number]['exercise']): Routine => ({ ...ROUTINE, exercises: [{ exercise, sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }] });
  const waiting = view({ set: { setPhase: 'waitingReady', tracker: {} as never, count: 0, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null } });

  it('기본 시점이 정면인 운동(레터럴 레이즈)은 "정면에서", 발 쪽(덤벨 플라이)은 "발 쪽에서"', async () => {
    const { Placement } = await import('../src/screens/Placement');
    const r = render(<Placement view={waiting} routine={routineOf('lateralRaise')} />);
    expect(screen.getByText('정면에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    r.unmount();
    render(<Placement view={waiting} routine={routineOf('dumbbellFly')} />);
    expect(screen.getByText('발 쪽에서 벤치 높이에 두시길 바랍니다')).toBeInTheDocument();
  });

  it('한쪽 운동은 왼쪽 팔이 카메라를 향하게 서라고 더한다', async () => {
    const { Placement } = await import('../src/screens/Placement');
    render(<Placement view={waiting} routine={routineOf('dumbbellCurl')} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('왼쪽 팔이 카메라를 향하게 서시길 바랍니다')).toBeInTheDocument();
  });

  it('데드리프트 준비 대기 중이면 "바를 잡고 바닥 자세를 잡으시길 바랍니다"', () => {
    const { container } = render(<Workout view={waiting} routine={routineOf('deadlift')} pose={new FakePose()} onPause={vi.fn()} onResume={vi.fn()} onSkip={vi.fn()} onStop={vi.fn()} onEndSet={vi.fn()} />);
    expect(container.querySelector('.hud-status')?.textContent).toBe('바를 잡고 바닥 자세를 잡으시길 바랍니다');
  });
});
