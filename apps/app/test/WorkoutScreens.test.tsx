import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Routine, RoutineEvent, WorkoutSession } from '@wom/core';
import { REST_MAX_MS, type EngineView } from '../src/workout/engine';
import { Workout } from '../src/screens/Workout';
import { Rest } from '../src/screens/Rest';
import { Summary } from '../src/screens/Summary';
import { SetTable } from '../src/screens/SetTable';
import { Placement } from '../src/screens/Placement';
import { CameraErrorView } from '../src/screens/CameraErrorView';
import { WorkoutFlow } from '../src/workout/WorkoutFlow';
import { CameraError } from '../src/ports/pose';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { DEFAULT_SETTINGS, setKey } from '../src/form/types';
import { FakePose, makeFakeWorkout } from './fakeWorkout';

const ROUTINE: Routine = {
  id: 'r1',
  name: '아침 루틴',
  order: 0,
  exercises: [
    { exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 },
    { exercise: 'deadHang', sets: 2, target: { kind: 'seconds', seconds: 30 }, restSec: 90 },
  ],
  createdAt: 0,
  updatedAt: 0,
};

type SetPart = NonNullable<EngineView['set']>;
function setPart(p: Partial<SetPart> = {}): SetPart {
  return {
    setPhase: 'active',
    tracker: {} as SetPart['tracker'],
    count: 0,
    heldMs: 0,
    waitingForBreak: false,
    countdownRemainingMs: null,
    ...p,
  };
}
function view(p: Partial<EngineView> = {}): EngineView {
  return {
    phase: 'set',
    paused: false,
    exerciseIndex: 0,
    setIndex: 0,
    set: setPart(),
    rest: null,
    lastEvents: [],
    cameraError: null,
    ended: null,
    nextWeightKg: null,
    shortEndAsk: null,
    ...p,
  };
}

function renderWorkout(v: EngineView, routine: Routine = ROUTINE) {
  const cb = { onPause: vi.fn(), onResume: vi.fn(), onSkip: vi.fn(), onStop: vi.fn(), onEndSet: vi.fn() };
  const pose = new FakePose();
  const r = render(<Workout view={v} routine={routine} pose={pose} {...cb} />);
  const rerender = (nv: EngineView) => r.rerender(<Workout view={nv} routine={routine} pose={pose} {...cb} />);
  return { ...r, cb, pose, rerender };
}
const restSeconds = (c: HTMLElement) => c.querySelector('.rest-count')?.textContent;
const hudCount = (c: HTMLElement) => c.querySelector('.hud-count')?.textContent;
const status = (c: HTMLElement) => c.querySelector('.hud-status')?.textContent ?? '';

describe('Workout 화면', () => {
  it('세트 번호는 1부터 센다: "맨몸 스쿼트 2/3세트"', () => {
    renderWorkout(view({ setIndex: 1, set: setPart({ count: 4 }) }));
    expect(screen.getByText('맨몸 스쿼트 2/3세트')).toBeInTheDocument();
  });

  it('반복 운동은 횟수를, 매달리기는 버틴 초를 크게 보여 준다', () => {
    const { container, rerender } = renderWorkout(view({ set: setPart({ count: 7 }) }));
    expect(hudCount(container)).toBe('7/10');
    rerender(view({ exerciseIndex: 1, set: setPart({ heldMs: 12400 }) }));
    expect(hudCount(container)).toBe('12초');
    expect(screen.getByText('매달리기 1/2세트')).toBeInTheDocument();
  });

  it('횟수 상자는 .hud-count 안에 있고 "8"과 "/12"를 보인다', () => {
    const r12: Routine = { ...ROUTINE, exercises: [{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 12 }, restSec: 60 }] };
    const { container } = renderWorkout(view({ set: setPart({ count: 8 }) }), r12);
    const box = container.querySelector('.hud-count');
    expect(box).not.toBeNull();
    expect(box!.querySelector('.num')?.textContent).toBe('8');
    expect(box!.textContent).toContain('/12');
    expect(container.querySelector('.big-number')).toBeNull();
  });

  it('화면 읽기: 횟수 상자는 "목표 12회 중 8회", 초 운동은 "8초 버팀"으로 읽힌다', () => {
    const r12: Routine = { ...ROUTINE, exercises: [{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 12 }, restSec: 60 }, ROUTINE.exercises[1]!] };
    const { rerender } = renderWorkout(view({ set: setPart({ count: 8 }) }), r12);
    expect(screen.getByRole('img', { name: '목표 12회 중 8회' })).toHaveClass('hud-count');
    rerender(view({ exerciseIndex: 1, set: setPart({ heldMs: 8400 }) }));
    expect(screen.getByRole('img', { name: '8초 버팀' })).toHaveClass('hud-count');
  });

  it('초 운동은 "/목표" 없이 "N초"만 보인다', () => {
    const { container } = renderWorkout(view({ exerciseIndex: 1, set: setPart({ heldMs: 5000 }) }));
    expect(hudCount(container)).toBe('5초');
    expect(container.querySelector('.hud-count')!.textContent).not.toContain('/');
  });

  it('상태 문구와 버튼은 .hud-bottom 안에 있고 .hud-count보다 DOM에서 뒤에 있다', () => {
    const { container } = renderWorkout(view({ set: setPart({ setPhase: 'waitingReady' }) }));
    const bottom = container.querySelector('.hud-bottom')!;
    const count = container.querySelector('.hud-count')!;
    expect(bottom).not.toBeNull();
    expect(bottom.querySelector('.hud-status[aria-live="polite"]')).not.toBeNull();
    expect(bottom.querySelectorAll('button').length).toBeGreaterThanOrEqual(3);
    expect(count.compareDocumentPosition(bottom) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bottom.contains(count)).toBe(false);
  });

  it('세트 진행 막대는 세트 수만큼 칸이 있고 끝남/현재/남음을 class로 나타낸다', () => {
    const { container } = renderWorkout(view({ setIndex: 1 }));
    const segs = [...container.querySelectorAll('.hud-set .seg')];
    expect(segs.map((e) => e.className)).toEqual(['seg seg-done', 'seg seg-current', 'seg seg-todo']);
  });

  it('준비 대기 중이면 "준비 자세를 잡으시길 바랍니다", 카운트다운이면 올림한 숫자를 보여 준다', () => {
    const { container, rerender } = renderWorkout(view({ set: setPart({ setPhase: 'waitingReady' }) }));
    expect(status(container)).toBe('준비 자세를 잡으시길 바랍니다');
    rerender(view({ set: setPart({ setPhase: 'countdown', countdownRemainingMs: 2100 }) }));
    expect(status(container)).toBe('3');
  });

  it('데드리프트는 준비 대기 중 바닥 자세 문구를 보여 주고, 스쿼트는 보여 주지 않는다', () => {
    const lift: Routine = { ...ROUTINE, exercises: [{ exercise: 'deadlift', sets: 3, target: { kind: 'reps', reps: 5 }, restSec: 90 }] };
    const a = renderWorkout(view({ set: setPart({ setPhase: 'waitingReady' }) }), lift);
    expect(status(a.container)).toBe('바를 잡고 바닥 자세를 잡으시길 바랍니다');
    a.unmount();
    const b = renderWorkout(view({ set: setPart({ setPhase: 'waitingReady' }) }));
    expect(status(b.container)).toBe('준비 자세를 잡으시길 바랍니다');
    expect(b.container.textContent).not.toContain('바를 잡고 바닥 자세를 잡으시길 바랍니다');
  });

  it('hint 진단 문구를 기억해 보여 주고, active가 되면 지운다', () => {
    const hint: RoutineEvent = { type: 'set', exerciseIndex: 0, setIndex: 0, event: { type: 'hint', diagnosis: 'notVisible' } };
    const { container, rerender } = renderWorkout(view({ set: setPart({ setPhase: 'countdown', countdownRemainingMs: 900 }), lastEvents: [hint] }));
    // 카운트다운 숫자가 우선
    expect(status(container)).toBe('1');
    rerender(view({ set: setPart({ setPhase: 'finished' }), lastEvents: [] }));
    expect(status(container)).toBe('몸이 화면에 다 보이게 하시길 바랍니다');
    rerender(view({ set: setPart({ setPhase: 'active' }), lastEvents: [] }));
    rerender(view({ set: setPart({ setPhase: 'finished' }), lastEvents: [] }));
    expect(status(container)).toBe('');
  });

  it('준비 대기 중 waitingForBreak면 "자세를 풀었다가 다시 잡으시길 바랍니다"를 보여 주고, 진단 문구보다 먼저다', () => {
    const hint: RoutineEvent = { type: 'set', exerciseIndex: 0, setIndex: 0, event: { type: 'hint', diagnosis: 'notReady' } };
    const { container, rerender } = renderWorkout(view({ set: setPart({ setPhase: 'waitingReady', waitingForBreak: true }) }));
    expect(status(container)).toBe('자세를 풀었다가 다시 잡으시길 바랍니다');
    rerender(view({ set: setPart({ setPhase: 'waitingReady', waitingForBreak: true }), lastEvents: [hint] }));
    expect(status(container)).toBe('자세를 풀었다가 다시 잡으시길 바랍니다');
    rerender(view({ paused: true, set: setPart({ setPhase: 'waitingReady', waitingForBreak: true }), lastEvents: [] }));
    expect(status(container)).toBe('일시정지');
  });

  it('준비 대기 중 마지막 hint 진단 문구가 있으면 "준비 자세를 잡으시길 바랍니다"보다 먼저 보여 준다', () => {
    const hint: RoutineEvent = { type: 'set', exerciseIndex: 0, setIndex: 0, event: { type: 'hint', diagnosis: 'notReady' } };
    const { container, rerender } = renderWorkout(view({ set: setPart({ setPhase: 'waitingReady' }), lastEvents: [hint] }));
    expect(status(container)).toBe('옆에서 찍으시길 바랍니다');
    // 다음 렌더(이벤트 없음)에도 기억한다
    rerender(view({ set: setPart({ setPhase: 'waitingReady' }), lastEvents: [] }));
    expect(status(container)).toBe('옆에서 찍으시길 바랍니다');
    // active가 되면 지우고, 다시 대기로 오면 기본 문구
    rerender(view({ set: setPart({ setPhase: 'active' }), lastEvents: [] }));
    rerender(view({ set: setPart({ setPhase: 'waitingReady' }), lastEvents: [] }));
    expect(status(container)).toBe('준비 자세를 잡으시길 바랍니다');
  });

  it('일시정지 버튼 문구가 바뀌고 각각 pause·resume을 부른다', () => {
    const { cb, container, rerender } = renderWorkout(view());
    fireEvent.click(screen.getByRole('button', { name: '일시정지' }));
    expect(cb.onPause).toHaveBeenCalledTimes(1);
    rerender(view({ paused: true }));
    expect(status(container)).toBe('일시정지');
    fireEvent.click(screen.getByRole('button', { name: '다시 시작' }));
    expect(cb.onResume).toHaveBeenCalledTimes(1);
  });

  it('세트 중(active)에만 "세트 끝" 버튼이 있고, 누르면 endSet을 부른다', () => {
    const { cb, rerender } = renderWorkout(view());
    fireEvent.click(screen.getByRole('button', { name: '세트 끝' }));
    expect(cb.onEndSet).toHaveBeenCalledTimes(1);
    rerender(view({ set: setPart({ setPhase: 'waitingReady' }) }));
    expect(screen.queryByRole('button', { name: '세트 끝' })).toBeNull();
    rerender(view({ set: setPart({ setPhase: 'countdown', countdownRemainingMs: 2000 }) }));
    expect(screen.queryByRole('button', { name: '세트 끝' })).toBeNull();
  });

  it('일시정지 중에도 "세트 끝"을 누를 수 있다(폰 앞에 와서 멈춘 김에 끝내기)', () => {
    const { cb } = renderWorkout(view({ paused: true }));
    fireEvent.click(screen.getByRole('button', { name: '세트 끝' }));
    expect(cb.onEndSet).toHaveBeenCalledTimes(1);
  });

  it('건너뛰기는 onSkip(세트 하나 건너뛰기)을 부른다', () => {
    const { cb } = renderWorkout(view());
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
    expect(cb.onSkip).toHaveBeenCalledTimes(1);
  });

  it('그만하기는 확인 대화상자를 거쳐야 stop을 부른다', () => {
    const { cb } = renderWorkout(view());
    fireEvent.click(screen.getByRole('button', { name: '그만하기' }));
    expect(cb.onStop).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '계속하기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cb.onStop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '그만하기' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '그만하기' }));
    expect(cb.onStop).toHaveBeenCalledTimes(1);
  });

  describe('관절선 켜기/끄기', () => {
    const renderWith = (store: ReturnType<typeof createMemoryMediaStore>) => {
      const cb = { onPause: vi.fn(), onResume: vi.fn(), onSkip: vi.fn(), onStop: vi.fn(), onEndSet: vi.fn() };
      const pose = new FakePose();
      const r = render(<Workout view={view()} routine={ROUTINE} pose={pose} mediaStore={store} {...cb} />);
      return { ...r, pose };
    };

    it('처음에는 관절선이 켜져 있고, 버튼을 누르면 꺼지며 설정에 저장된다', async () => {
      const store = createMemoryMediaStore();
      const { container, pose } = renderWith(store);
      const btn = await screen.findByRole('button', { name: '관절선' });
      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(container.querySelector('canvas')).not.toBeNull();
      fireEvent.click(btn);
      expect(btn).toHaveAttribute('aria-pressed', 'false');
      expect(container.querySelector('canvas')).toBeNull();
      expect(pose.listeners).toBe(0);
      await waitFor(async () => expect((await store.getSettings()).poseOverlay).toBe(false));
    });

    it('꺼 둔 설정은 다음 운동에도 유지되고, 다시 누르면 켜진다', async () => {
      const store = createMemoryMediaStore();
      await store.putSettings({ ...(await store.getSettings()), guideSeen: 2, poseOverlay: false });
      const { container } = renderWith(store);
      const btn = await screen.findByRole('button', { name: '관절선' });
      await waitFor(() => expect(btn).toHaveAttribute('aria-pressed', 'false'));
      expect(container.querySelector('canvas')).toBeNull();
      fireEvent.click(btn);
      expect(container.querySelector('canvas')).not.toBeNull();
      await waitFor(async () => {
        const s = await store.getSettings();
        expect(s.poseOverlay).toBe(true);
        expect(s.guideSeen).toBe(2);
      });
    });

    it('버튼에 상태 글씨(ON·OFF)와 그림이 보인다', () => {
      renderWorkout(view());
      const btn = screen.getByRole('button', { name: '관절선' });
      expect(btn).toHaveTextContent('관절선 ON');
      expect(btn.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      fireEvent.click(btn);
      expect(btn).toHaveTextContent('관절선 OFF');
    });

    it('설정 저장소가 없으면 버튼은 동작하지만 저장하지 않는다', () => {
      const { container } = renderWorkout(view());
      const btn = screen.getByRole('button', { name: '관절선' });
      fireEvent.click(btn);
      expect(container.querySelector('canvas')).toBeNull();
    });
  });

  it('pose 프레임을 구독하고, canvas context가 없어도(jsdom) 오류 없이 넘어간다', () => {
    const { pose, unmount, container } = renderWorkout(view());
    expect(container.querySelector('canvas')).not.toBeNull();
    expect(pose.listeners).toBe(1);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(() => pose.emit({ t: 1, image: [], world: [] })).not.toThrow();
    unmount();
    expect(pose.listeners).toBe(0);
  });
});

describe('Rest 화면', () => {
  const restView = (p: Partial<EngineView> = {}) =>
    view({
      phase: 'rest',
      set: null,
      setIndex: 0,
      rest: { remainingMs: 35400, totalMs: 60000, next: { exerciseIndex: 0, setIndex: 1, exercise: 'squat', target: { kind: 'reps', reps: 10 } } },
      ...p,
    });

  it('남은 초를 올림해 크게 보여 주고 다음 세트를 알려 준다', () => {
    const { container } = render(<Rest view={restView()} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(restSeconds(container)).toBe('36');
    expect(screen.getByText('맨몸 스쿼트 2세트 · 10회')).toBeInTheDocument();
  });

  it('"다음" 줄 아래에 다음 운동의 시작·끝 사진을 보여 준다(루틴의 도구를 따른다)', () => {
    const { container, rerender } = render(<Rest view={restView()} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    const start = screen.getByRole('img', { name: '맨몸 스쿼트 시작 자세' });
    expect(start).toHaveAttribute('src', '/guide/squat-bodyweight-start.webp');
    expect(screen.getByRole('img', { name: '맨몸 스쿼트 끝 자세' })).toHaveAttribute('src', '/guide/squat-bodyweight-end.webp');
    const next = container.querySelector('.rest-next')!;
    expect(next.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const routine: Routine = {
      id: 'r', name: '루틴', order: 0, createdAt: 0, updatedAt: 0,
      exercises: [{ exercise: 'squat', equipment: 'barbell', sets: 3, target: { kind: 'reps', reps: 5 }, restSec: 90 }],
    };
    rerender(<Rest view={restView()} routine={routine} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByRole('img', { name: '바벨 스쿼트 시작 자세' })).toHaveAttribute('src', '/guide/squat-barbell-start.webp');
  });

  it('버티기 운동은 사진 한 장을 보인다', () => {
    const v = restView({
      rest: { remainingMs: 1000, totalMs: 90000, next: { exerciseIndex: 1, setIndex: 0, exercise: 'plank', target: { kind: 'seconds', seconds: 30 } } },
    });
    render(<Rest view={v} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByRole('img', { name: '플랭크 버티는 자세' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /시작 자세/ })).toBeNull();
  });

  it('사진을 못 읽으면 막대 그림을 대신 보인다', () => {
    render(<Rest view={restView()} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    fireEvent.error(screen.getByRole('img', { name: '맨몸 스쿼트 시작 자세' }));
    expect(screen.getByRole('img', { name: '맨몸 스쿼트 동작 그림' })).toHaveAttribute('data-exercise', 'squat');
    expect(screen.queryByRole('img', { name: '맨몸 스쿼트 시작 자세' })).toBeNull();
  });

  it('"올바른 자세 보기"로 다음 운동의 자세 화면을 열고 닫는다', () => {
    const routine: Routine = {
      id: 'r', name: '루틴', order: 0, createdAt: 0, updatedAt: 0,
      exercises: [{ exercise: 'squat', equipment: 'dumbbell', sets: 3, target: { kind: 'reps', reps: 5 }, restSec: 90 }],
    };
    render(<Rest view={restView()} routine={routine} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '올바른 자세 보기' }));
    const dlg = screen.getByRole('dialog', { name: '올바른 자세 보기' });
    expect(dlg).toHaveTextContent('고블릿 스쿼트');
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '올바른 자세 보기' })).toBeNull();
  });

  it('매달리기 목표는 초로 쓴다', () => {
    const v = restView({
      rest: { remainingMs: 1000, totalMs: 90000, next: { exerciseIndex: 1, setIndex: 0, exercise: 'deadHang', target: { kind: 'seconds', seconds: 30 } } },
    });
    render(<Rest view={v} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    expect(screen.getByText('매달리기 1세트 · 30초')).toBeInTheDocument();
  });

  it('바로 시작은 skipRest, 일시정지·다시 시작은 pause·resume을 부른다', () => {
    const onSkipRest = vi.fn();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const r = render(<Rest view={restView()} onSkipRest={onSkipRest} onPause={onPause} onResume={onResume} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '바로 시작' }));
    expect(onSkipRest).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '일시정지' }));
    expect(onPause).toHaveBeenCalledTimes(1);
    r.rerender(<Rest view={restView({ paused: true })} onSkipRest={onSkipRest} onPause={onPause} onResume={onResume} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} onShortEnd={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '다시 시작' }));
    expect(onResume).toHaveBeenCalledTimes(1);
  });
});

describe('Rest 화면: +30초와 원형 막대', () => {
  const rv = (remainingMs: number, totalMs: number) =>
    view({ phase: 'rest', set: null, rest: { remainingMs, totalMs, next: { exerciseIndex: 0, setIndex: 1, exercise: 'squat', target: { kind: 'reps', reps: 10 } } } });
  const props = { onSkipRest: vi.fn(), onPause: vi.fn(), onResume: vi.fn(), onExtendRest: vi.fn(), onAdjustWeight: vi.fn(), onShortEnd: vi.fn() };

  it('+30초를 누르면 onExtendRest가 불린다(aria-label은 30초 더 쉬기)', () => {
    const onExtendRest = vi.fn();
    render(<Rest view={rv(30000, 60000)} {...props} onExtendRest={onExtendRest} />);
    fireEvent.click(screen.getByRole('button', { name: '30초 더 쉬기' }));
    expect(onExtendRest).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '30초 더 쉬기' })).toHaveTextContent('+30초');
  });

  it('남은 시간이 10분(REST_MAX_MS)을 넘게 되면 +30초를 막는다', () => {
    expect(REST_MAX_MS).toBe(600_000);
    const { rerender } = render(<Rest view={rv(REST_MAX_MS - 30_000, REST_MAX_MS)} {...props} />);
    expect(screen.getByRole('button', { name: '30초 더 쉬기' })).toBeEnabled();
    rerender(<Rest view={rv(REST_MAX_MS - 29_000, REST_MAX_MS)} {...props} />);
    expect(screen.getByRole('button', { name: '30초 더 쉬기' })).toBeDisabled();
  });

  it('화면 읽기: 원형 막대는 "남은 쉬는 시간 30초", 쪽 바꾸기는 "반대쪽으로 바꾸기까지 4초"로 읽힌다', () => {
    const { rerender } = render(<Rest view={rv(30000, 60000)} {...props} />);
    expect(screen.getByRole('img', { name: '남은 쉬는 시간 30초' })).toHaveClass('rest-ring');
    const v = rv(3200, 5000);
    rerender(<Rest view={{ ...v, rest: { ...v.rest!, switchSide: true } } as never} {...props} />);
    expect(screen.getByRole('img', { name: '반대쪽으로 바꾸기까지 4초' })).toHaveClass('rest-ring');
  });

  it('남은 시간 숫자 옆에 초 글자가 없다', () => {
    const { container } = render(<Rest view={rv(30000, 60000)} {...props} />);
    expect(container.querySelector('.rest-count')?.textContent).toBe('30');
    expect(container.querySelector('.rest-ring')?.textContent).toBe('30');
  });

  it('원형 막대는 남은 비율만큼 stroke-dasharray를 채운다', () => {
    const { container, rerender } = render(<Rest view={rv(30000, 60000)} {...props} />);
    const bar = () => container.querySelector('circle.rest-ring-bar')!;
    const [filled, whole] = bar().getAttribute('stroke-dasharray')!.split(' ').map(Number);
    expect(filled! / whole!).toBeCloseTo(0.5, 5);
    rerender(<Rest view={rv(15000, 60000)} {...props} />);
    const [f2, w2] = bar().getAttribute('stroke-dasharray')!.split(' ').map(Number);
    expect(f2! / w2!).toBeCloseTo(0.25, 5);
  });

  it('totalMs가 0이면 막대는 0이다', () => {
    const { container } = render(<Rest view={rv(0, 0)} {...props} />);
    const [filled] = container.querySelector('circle.rest-ring-bar')!.getAttribute('stroke-dasharray')!.split(' ').map(Number);
    expect(filled).toBe(0);
  });
});

describe('Summary 화면', () => {
  const session: WorkoutSession = {
    id: 's1',
    routineId: 'r1',
    routineName: '아침 루틴',
    startedAt: 1_000_000,
    endedAt: 1_000_000 + 5 * 60_000 + 3_000,
    completed: false,
    sets: [
      { exercise: 'squat', target: { kind: 'reps', reps: 10 }, count: 10, heldMs: 0, negativeDescentMs: [], startT: 0, endT: 1, endReason: 'target', exerciseIndex: 0, setIndex: 0, restTakenMs: null },
      { exercise: 'squat', target: { kind: 'reps', reps: 10 }, count: 8, heldMs: 0, negativeDescentMs: [], startT: 2, endT: 3, endReason: 'idle', exerciseIndex: 0, setIndex: 1, restTakenMs: 61_400 },
      { exercise: 'deadHang', target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 21_600, negativeDescentMs: [], startT: 4, endT: 5, endReason: 'manual', exerciseIndex: 1, setIndex: 0, restTakenMs: 90_000 },
    ],
  };

  it('요약 3칸(총 시간·총 반복·세트), 세트 기록 줄(목표 대비 실제, 쉰 시간), 홈으로', () => {
    const onHome = vi.fn();
    render(<Summary session={session} storage={createMemoryStorage()} onHome={onHome} />);
    // 2세트(8/10회)에는 끝난 이유 카드도 group이라 빼고 본다
    const stats = screen.getAllByRole('group').filter((g) => !g.classList.contains('short-end')).map((g) => g.textContent);
    expect(stats).toEqual(['5:03총 시간', '18총 반복', '3세트']);
    const rows = screen.getAllByRole('listitem').map((r) => r.textContent);
    expect(rows).toEqual([
      '맨몸 스쿼트 1세트목표 달성10/10회 ✓',
      '맨몸 스쿼트 2세트쉰 시간 61초 · 멈춤8/10회',
      '매달리기 1세트쉰 시간 90초 · 그만하기22초/30초',
    ]);
    fireEvent.click(screen.getByRole('button', { name: '홈으로' }));
    expect(onHome).toHaveBeenCalledTimes(1);
  });

  it('mediaStore가 있으면 자세 분석 목록을 끼워 그리고 ▶은 onPlay를 부른다', async () => {
    const store = createMemoryMediaStore();
    await store.putCaptureMeta({ sessionId: 's1', videoEnabled: true, consentAgreed: false, consentVersion: null });
    const key = setKey('s1', 0, 0);
    await store.putAnalysis({
      key, sessionId: 's1', status: 'done', reason: null, metrics: [],
      findings: [{ index: 3, kind: 'heel', value: 0.4 }], notes: [], uncertain: [], frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1,
    });
    const onPlay = vi.fn();
    render(<Summary session={session} storage={createMemoryStorage()} onHome={vi.fn()} mediaStore={store} onPlay={onPlay} />);
    fireEvent.click(await screen.findByRole('button', { name: '3번째 다시 보기' }));
    expect(onPlay).toHaveBeenCalledWith(key, 3);
  });
});

describe('카메라 오류', () => {
  it('카메라 오류는 제목과 설명이 나뉜다', () => {
    render(<CameraErrorView kind="denied" onRetry={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByRole('heading', { name: '카메라 권한이 필요합니다' })).toBeInTheDocument();
  });

  it.each([
    ['denied', '카메라 권한이 필요합니다', '설정에서 카메라를 허용한 뒤 다시 시도해 주시길 바랍니다'],
    ['notFound', '카메라를 찾을 수 없습니다', '카메라가 연결되어 있는지 확인하시길 바랍니다'],
    ['other', '카메라를 켜지 못했습니다', '잠시 뒤 다시 시도해 주시길 바랍니다'],
  ] as const)('%s: 제목·설명과 다시 시도', (kind, text, desc) => {
    const onRetry = vi.fn();
    render(<CameraErrorView kind={kind} onRetry={onRetry} onHome={vi.fn()} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText(desc)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(text + desc);
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('Placement', () => {
  it('paused인 view에서는 배치 안내를 그리지 않는다', () => {
    render(<Placement view={view({ paused: true, set: setPart({ setPhase: 'waitingReady' }) })} routine={ROUTINE} />);
    expect(screen.queryByText('옆에서 허리 높이에 두시길 바랍니다')).toBeNull();
  });

  it('운동이 시작되면 배치 안내를 보여 주고, countdown·active가 되면 닫힌다. 다음 운동에서 다시 열린다', () => {
    const r = render(<Placement view={view({ set: setPart({ setPhase: 'waitingReady' }) })} routine={ROUTINE} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    r.rerender(<Placement view={view({ set: setPart({ setPhase: 'active' }) })} routine={ROUTINE} />);
    expect(screen.queryByText('옆에서 허리 높이에 두시길 바랍니다')).toBeNull();
    // 같은 운동의 다음 세트에서는 다시 열지 않는다
    r.rerender(<Placement view={view({ setIndex: 1, set: setPart({ setPhase: 'waitingReady' }) })} routine={ROUTINE} />);
    expect(screen.queryByText('옆에서 허리 높이에 두시길 바랍니다')).toBeNull();
    // 철봉 운동으로 바뀌면 다시 연다
    const start: RoutineEvent = { type: 'exerciseStart', exerciseIndex: 1, exercise: 'deadHang' };
    r.rerender(<Placement view={view({ exerciseIndex: 1, set: setPart({ setPhase: 'waitingReady' }), lastEvents: [start] })} routine={ROUTINE} />);
    expect(screen.getByText('철봉과 손이 보이게 하시길 바랍니다')).toBeInTheDocument();
    r.rerender(<Placement view={view({ exerciseIndex: 1, set: setPart({ setPhase: 'countdown', countdownRemainingMs: 2000 }) })} routine={ROUTINE} />);
    expect(screen.queryByText('철봉과 손이 보이게 하시길 바랍니다')).toBeNull();
  });

  describe('다시 보지 않기(운동별)', () => {
    const waiting = () => view({ set: setPart({ setPhase: 'waitingReady' }) });
    const SQUAT_LINE = '옆에서 허리 높이에 두시길 바랍니다';
    // 설정 읽기(마이크로태스크·타이머)가 끝나 숨김 판정이 반영될 때까지 비운다. 그 뒤의 부정 단언만 의미가 있다.
    const settle = () => act(async () => { await new Promise((res) => setTimeout(res, 0)); });

    it('다시 보지 않기를 켜고 확인하면 그 운동이 placementHidden에 저장되고, 같은 운동은 다음부터 안내가 안 뜬다', async () => {
      const store = createMemoryMediaStore();
      const r = render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      fireEvent.click(await screen.findByRole('checkbox', { name: '다시 보지 않기' }));
      fireEvent.click(screen.getByRole('button', { name: '확인' }));
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
      await waitFor(async () => expect((await store.getSettings()).placementHidden).toEqual(['squat']));
      r.unmount();
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      await settle();
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
    });

    it('체크한 뒤 확인 없이 세트가 시작돼도 그 운동이 숨김에 저장된다', async () => {
      const store = createMemoryMediaStore();
      const r = render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      fireEvent.click(await screen.findByRole('checkbox', { name: '다시 보지 않기' }));
      r.rerender(<Placement view={view({ set: setPart({ setPhase: 'countdown', countdownRemainingMs: 2000 }) })} routine={ROUTINE} mediaStore={store} />);
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
      await waitFor(async () => expect((await store.getSettings()).placementHidden).toEqual(['squat']));
    });

    it('체크하지 않고 세트가 시작되면 저장하지 않는다', async () => {
      const store = createMemoryMediaStore();
      const r = render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      await screen.findByRole('checkbox', { name: '다시 보지 않기' });
      r.rerender(<Placement view={view({ set: setPart({ setPhase: 'countdown', countdownRemainingMs: 2000 }) })} routine={ROUTINE} mediaStore={store} />);
      await new Promise((res) => setTimeout(res, 10));
      expect((await store.getSettings()).placementHidden).toBeUndefined();
    });

    it('체크 없이 확인하면 저장하지 않는다. 최신 설정과 합쳐 저장한다', async () => {
      const store = createMemoryMediaStore();
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      fireEvent.click(await screen.findByRole('button', { name: '확인' }));
      await new Promise((res) => setTimeout(res, 10));
      expect((await store.getSettings()).placementHidden).toBeUndefined();

      const s2 = createMemoryMediaStore();
      await s2.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['pushup'] });
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={s2} />);
      fireEvent.click((await screen.findAllByRole('checkbox', { name: '다시 보지 않기' })).at(-1)!);
      fireEvent.click(screen.getAllByRole('button', { name: '확인' }).at(-1)!);
      await waitFor(async () => expect((await s2.getSettings()).placementHidden).toEqual(['pushup', 'squat']));
    });

    it('스쿼트를 숨겨도 푸시업 안내는 뜬다', async () => {
      const store = createMemoryMediaStore();
      await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['squat'] });
      const mixed: Routine = { ...ROUTINE, exercises: [
        { exercise: 'squat', sets: 1, target: { kind: 'reps', reps: 5 }, restSec: 60 },
        { exercise: 'pushup', sets: 1, target: { kind: 'reps', reps: 5 }, restSec: 60 },
      ] };
      const r = render(<Placement view={waiting()} routine={mixed} mediaStore={store} />);
      await settle();
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
      const start: RoutineEvent = { type: 'exerciseStart', exerciseIndex: 1, exercise: 'pushup' };
      r.rerender(<Placement view={view({ exerciseIndex: 1, set: setPart({ setPhase: 'waitingReady' }), lastEvents: [start] })} routine={mixed} mediaStore={store} />);
      expect(await screen.findByText(SQUAT_LINE)).toBeInTheDocument();
    });

    it('같은 운동이 루틴에 두 번 나와도 둘 다 숨는다', async () => {
      const store = createMemoryMediaStore();
      await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['squat'] });
      const twice: Routine = { ...ROUTINE, exercises: [ROUTINE.exercises[0]!, ROUTINE.exercises[0]!] };
      const r = render(<Placement view={waiting()} routine={twice} mediaStore={store} />);
      await settle();
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
      const start: RoutineEvent = { type: 'exerciseStart', exerciseIndex: 1, exercise: 'squat' };
      r.rerender(<Placement view={view({ exerciseIndex: 1, set: setPart({ setPhase: 'waitingReady' }), lastEvents: [start] })} routine={twice} mediaStore={store} />);
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
    });

    it('placementHidden이 없는 옛 설정은 모든 안내를 보인다', async () => {
      const store = createMemoryMediaStore();
      await store.putSettings({ videoEnabled: false, consent: null, guideSeen: 0 });
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      expect(await screen.findByText(SQUAT_LINE)).toBeInTheDocument();
    });

    it('getSettings가 실패하면 안내가 보인다', async () => {
      const store = createMemoryMediaStore();
      store.getSettings = () => Promise.reject(new Error('x'));
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      expect(await screen.findByText(SQUAT_LINE)).toBeInTheDocument();
    });

    it('설정을 읽는 동안에는 카드를 그리지 않고, 읽은 뒤 보인다', async () => {
      const store = createMemoryMediaStore();
      let resolve!: (s: Awaited<ReturnType<typeof store.getSettings>>) => void;
      store.getSettings = () => new Promise((res) => { resolve = res; });
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      await settle();
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
      await act(async () => resolve(DEFAULT_SETTINGS));
      expect(screen.getByText(SQUAT_LINE)).toBeInTheDocument();
    });

    it('mediaStore가 없으면 다시 보지 않기 체크를 숨긴다', () => {
      render(<Placement view={waiting()} routine={ROUTINE} />);
      expect(screen.queryByRole('checkbox', { name: '다시 보지 않기' })).toBeNull();
    });

    it('저장이 실패해도 안내는 닫힌다', async () => {
      const store = createMemoryMediaStore();
      store.putSettings = () => Promise.reject(new Error('x'));
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      render(<Placement view={waiting()} routine={ROUTINE} mediaStore={store} />);
      fireEvent.click(await screen.findByRole('checkbox', { name: '다시 보지 않기' }));
      fireEvent.click(screen.getByRole('button', { name: '확인' }));
      expect(screen.queryByText(SQUAT_LINE)).toBeNull();
      await waitFor(() => expect(warn).toHaveBeenCalled());
      warn.mockRestore();
    });
  });
});

describe('WorkoutFlow: 화면 선택', () => {
  const squat2: Routine = {
    ...ROUTINE,
    exercises: [{ exercise: 'squat', sets: 2, target: { kind: 'reps', reps: 1 }, restSec: 60 }],
  };
  const flush = () => act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

  it('시작하면 video로 engine.start를 부르고 Workout 화면(배치 안내 겹침)을 보여 준다', async () => {
    const fw = makeFakeWorkout();
    render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    expect(fw.pose.videos).toHaveLength(1);
    expect(fw.pose.videos[0]).toBeInstanceOf(HTMLVideoElement);
    expect(screen.getByText('맨몸 스쿼트 1/2세트')).toBeInTheDocument();
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
  });

  it('일시정지 중에는 배치 안내를 그리지 않아 "다시 시작" 버튼이 보이고, 다시 시작하면 안내가 돌아온다', async () => {
    const fw = makeFakeWorkout();
    render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    act(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    expect(screen.getByRole('button', { name: '다시 시작' })).toBeInTheDocument();
    expect(screen.queryByText('옆에서 허리 높이에 두시길 바랍니다')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '다시 시작' }));
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
  });

  it('카메라 오류면 오류 화면, 다시 시도하면 start를 다시 부른다', async () => {
    const fw = makeFakeWorkout();
    fw.pose.startError = new CameraError('denied');
    render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    expect(screen.getByText('카메라 권한이 필요합니다')).toBeInTheDocument();
    fw.pose.startError = null;
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await flush();
    expect(fw.pose.videos).toHaveLength(2);
    expect(screen.getByText('맨몸 스쿼트 1/2세트')).toBeInTheDocument();
  });

  it('세트가 끝나면 Rest 화면, 건너뛰면 다시 Workout 화면', async () => {
    const fw = makeFakeWorkout();
    const { container } = render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    act(() => fw.doSquatSet(1));
    expect(screen.getByText('맨몸 스쿼트 2세트 · 1회')).toBeInTheDocument();
    expect(container.querySelector('.rest .rest-count')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '바로 시작' }));
    expect(screen.getByText('맨몸 스쿼트 2/2세트')).toBeInTheDocument();
  });

  it('쉬는 시간에 +30초를 누르면 엔진에 30초를 더해 남은 시간이 늘어난다', async () => {
    const fw = makeFakeWorkout();
    const { container } = render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    act(() => fw.doSquatSet(1));
    const before = Number(container.querySelector('.rest-count')!.textContent);
    fireEvent.click(screen.getByRole('button', { name: '30초 더 쉬기' }));
    expect(Number(container.querySelector('.rest-count')!.textContent)).toBe(before + 30);
  });

  it('세트 화면에서는 분석 대기열을 busy로, 쉬는 시간에는 풀고, 화면을 떠나면 푼다', async () => {
    const fw = makeFakeWorkout();
    const queue = { enqueue: vi.fn(), resumePending: vi.fn(), setBusy: vi.fn(), onProgress: vi.fn(), isIdle: vi.fn(() => true), releaseModel: vi.fn(), hold: vi.fn(() => () => {}), dispose: vi.fn() };
    const { unmount } = render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} analysisQueue={queue} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    expect(queue.setBusy).toHaveBeenLastCalledWith(true);
    act(() => fw.doSquatSet(1));
    expect(screen.getByText('맨몸 스쿼트 2세트 · 1회')).toBeInTheDocument();
    expect(queue.setBusy).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: '바로 시작' }));
    expect(queue.setBusy).toHaveBeenLastCalledWith(true);
    unmount();
    expect(queue.setBusy).toHaveBeenLastCalledWith(false);
  });

  it('목표 전에 "세트 끝"을 누르면 Rest 화면으로 간다', async () => {
    const fw = makeFakeWorkout();
    const r5: Routine = { ...squat2, exercises: [{ ...squat2.exercises[0]!, target: { kind: 'reps', reps: 5 } }] };
    const { container } = render(<WorkoutFlow routine={r5} storage={createMemoryStorage()} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    act(() => fw.doSquatSet(2));
    expect(container.querySelector('.rest')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '세트 끝' }));
    expect(screen.getByText('맨몸 스쿼트 2세트 · 5회')).toBeInTheDocument();
  });

  it('세트 끝 → 쉬는 화면에서 고르면 저장되고, 마지막 세트는 요약 화면에서 묻는다', async () => {
    const fw = makeFakeWorkout();
    const storage = createMemoryStorage();
    const r5: Routine = { ...squat2, exercises: [{ ...squat2.exercises[0]!, target: { kind: 'reps', reps: 5 } }] };
    render(<WorkoutFlow routine={r5} storage={storage} onHome={vi.fn()} deps={fw.deps} />);
    await flush();
    act(() => fw.doSquatSet(2));
    fireEvent.click(screen.getByRole('button', { name: '세트 끝' }));
    fireEvent.click(screen.getByRole('button', { name: '실패 지점 도달' }));
    expect(screen.getByRole('button', { name: '실패 지점 도달' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '바로 시작' }));
    act(() => fw.doSquatSet(2));
    fireEvent.click(screen.getByRole('button', { name: '세트 끝' }));
    await flush();
    fireEvent.click(within(screen.getByRole('group', { name: /2세트/ })).getByRole('button', { name: '그냥 그만둠' }));
    await flush();
    expect((await storage.getSession('s1'))!.sets.map((s) => s.shortEnd)).toEqual(['failure', 'stopped']);
  });

  it('그만하기를 확인하면 Summary로 가고, 홈으로를 눌러야 onHome을 부른다', async () => {
    const fw = makeFakeWorkout();
    const onHome = vi.fn();
    render(<WorkoutFlow routine={squat2} storage={createMemoryStorage()} onHome={onHome} deps={fw.deps} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: '그만하기' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '그만하기' }));
    await flush();
    expect(screen.getByText('총 시간')).toBeInTheDocument();
    expect(onHome).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '홈으로' }));
    expect(onHome).toHaveBeenCalledTimes(1);
  });
});

describe('목표 전에 끝난 세트 카드', () => {
  const log = (setIndex: number, count: number, extra: Partial<WorkoutSession['sets'][number]> = {}): WorkoutSession['sets'][number] => ({
    exercise: 'squat', target: { kind: 'reps', reps: 10 }, count, heldMs: 0, negativeDescentMs: [], startT: 0, endT: 1,
    endReason: 'button', exerciseIndex: 0, setIndex, restTakenMs: null, ...extra,
  });
  const session: WorkoutSession = {
    id: 's1', routineId: 'r1', routineName: '아침 루틴', startedAt: 0, endedAt: 1000, completed: true,
    sets: [log(0, 10), log(1, 8), log(2, 6, { shortEnd: 'failure' }), log(3, 4)],
  };
  const card = (name: string) => screen.getByRole('group', { name: new RegExp(name) });
  const flush = () => act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

  it('Summary: 아직 고르지 않은 대상 세트만 묻고, 고르면 저장된 세션을 고쳐 저장한다. 다시 눌러 바꾼다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(session);
    render(<Summary session={session} storage={storage} onHome={vi.fn()} />);
    expect(screen.getAllByText('목표보다 적게 끝났습니다. 어떻게 끝났습니까?')).toHaveLength(2);
    // 목표를 채운 1세트도 묻는다(질문이 다르다). 이미 고른 3세트는 묻지 않는다
    expect(within(card('1세트')).getByText('마지막 반복에서 실패 지점에 도달했습니까?')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /3세트/ })).toBeNull();

    fireEvent.click(within(card('2세트')).getByRole('button', { name: '실패 지점 도달' }));
    fireEvent.click(within(card('4세트')).getByRole('button', { name: '그냥 그만둠' }));
    await flush();
    expect((await storage.getSession('s1'))!.sets.map((s) => s.shortEnd)).toEqual([undefined, 'failure', 'failure', 'stopped']);
    // 고른 뒤에도 카드는 남는다
    expect(within(card('2세트')).getByRole('button', { name: '실패 지점 도달' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('실패 지점');

    fireEvent.click(within(card('2세트')).getByRole('button', { name: '그냥 그만둠' }));
    await flush();
    expect((await storage.getSession('s1'))!.sets[1]!.shortEnd).toBe('stopped');
  });

  it('Summary: 저장에 실패하면 알린다', async () => {
    const storage = createMemoryStorage();
    storage.saveSession = () => Promise.reject(new Error('가득 참'));
    render(<Summary session={session} storage={storage} onHome={vi.fn()} />);
    fireEvent.click(within(card('2세트')).getByRole('button', { name: '실패 지점 도달' }));
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('저장하지 못했습니다. 다시 시도해 주시길 바랍니다.');
  });

  it('SetTable: shortEnd가 있으면 끝난 이유 칸에 대신 보인다', () => {
    render(<SetTable sets={[log(0, 8, { shortEnd: 'failure' }), log(1, 8, { shortEnd: 'stopped' }), log(2, 8)]} />);
    const rows = screen.getAllByRole('listitem').map((r) => r.textContent);
    expect(rows[0]).toContain('실패 지점');
    expect(rows[0]).not.toContain('세트 끝');
    expect(rows[1]).toContain('그냥 그만둠');
    expect(rows[2]).toContain('세트 끝');
  });

});
