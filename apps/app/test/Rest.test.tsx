import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EngineView } from '../src/workout/engine';
import { weightFieldLabel, type Routine } from '@wom/core';
import { Rest } from '../src/screens/Rest';

const restView = (nextWeightKg: number | null): EngineView =>
  ({
    phase: 'rest',
    paused: false,
    set: null,
    setIndex: 0,
    rest: { remainingMs: 30000, totalMs: 60000, next: { exerciseIndex: 0, setIndex: 1, exercise: 'squat', target: { kind: 'reps', reps: 10 } } },
    lastEvents: [],
    cameraError: null,
    ended: null,
    nextWeightKg,
  }) as unknown as EngineView;

const renderRest = (nextWeightKg: number | null, onAdjustWeight = vi.fn()) => {
  render(<Rest view={restView(nextWeightKg)} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={onAdjustWeight} />);
  return onAdjustWeight;
};

describe('Rest 다음 세트 무게', () => {
  it('다음 세트 무게를 보이고 ±5 버튼이 onAdjustWeight를 부른다', () => {
    const on = renderRest(33);
    expect(screen.getByText('33 kg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '다음 세트 무게 5kg 더하기' }));
    expect(on).toHaveBeenLastCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: '다음 세트 무게 5kg 빼기' }));
    expect(on).toHaveBeenLastCalledWith(-1);
    expect(screen.getByRole('button', { name: '다음 세트 무게 5kg 더하기' })).toHaveTextContent('+5');
    expect(screen.getByRole('button', { name: '다음 세트 무게 5kg 빼기' })).toHaveTextContent('-5');
  });
  it('nextWeightKg가 null이면 무게와 버튼이 없다', () => {
    renderRest(null);
    expect(screen.queryByText(/ kg$/)).toBeNull();
    expect(screen.queryByRole('button', { name: /다음 세트 무게/ })).toBeNull();
  });
  it('0이면 0 kg을 보이고 빼기 버튼은 누를 수 없다', () => {
    renderRest(0);
    expect(screen.getByText('0 kg')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다음 세트 무게 5kg 빼기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '다음 세트 무게 5kg 더하기' })).toBeEnabled();
  });
  it('500이면 더하기 버튼은 누를 수 없다', () => {
    renderRest(500);
    expect(screen.getByRole('button', { name: '다음 세트 무게 5kg 더하기' })).toBeDisabled();
  });
  it('소수는 그대로 보인다', () => {
    renderRest(37.5);
    expect(screen.getByText('37.5 kg')).toBeInTheDocument();
  });
  it('덤벨 도구 다음 세트면 무게 칸 이름을 작은 글자로 보인다', () => {
    const view = restView(20);
    (view.rest!.next as { exercise: string }).exercise = 'squat';
    const routine = { id: 'r', name: 'r', exercises: [{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, equipment: 'dumbbell', weightKg: 20 }] } as unknown as Routine;
    render(<Rest view={view} routine={routine} onSkipRest={vi.fn()} onPause={vi.fn()} onResume={vi.fn()} onExtendRest={vi.fn()} onAdjustWeight={vi.fn()} />);
    const name = weightFieldLabel('squat', 'dumbbell')!.replace('(kg)', '');
    expect(screen.getByText(name)).toBeInTheDocument();
  });
});
