import { fireEvent, screen, within } from '@testing-library/react';
import type { ExerciseId } from '@wom/core';
import { EXERCISE_NAMES } from '../../src/domain/validate';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 열린 운동 고르기 창에서 '전체'를 누르고 그 운동 줄을 누른다 */
export function chooseInPicker(id: ExerciseId): void {
  const dlg = screen.getByRole('dialog', { name: /운동 고르기$/ });
  fireEvent.click(within(dlg).getByRole('button', { name: '전체' }));
  fireEvent.click(within(dlg).getByRole('button', { name: new RegExp(`^${esc(EXERCISE_NAMES[id])}( 지금)?$`) }));
}

/** n번 운동 칸을 눌러 운동을 바꾼다 */
export function pickExercise(n: number, id: ExerciseId): void {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${n}번 운동 `) }));
  chooseInPicker(id);
}

/** "운동 추가"를 눌러 운동 하나를 더한다 */
export function addExercise(id: ExerciseId): void {
  fireEvent.click(screen.getByRole('button', { name: '운동 추가' }));
  chooseInPicker(id);
}

/** 운동 칸들의 지금 운동 id(위에서부터) */
export const exerciseOrder = (): string[] =>
  screen.getAllByRole('button', { name: /^\d+번 운동 / }).map((b) => (b as HTMLElement).dataset.value ?? '');
