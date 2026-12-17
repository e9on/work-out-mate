import { describe, expect, it } from 'vitest';
import { completedCount, recommendNext } from '../src/session/recommend';
import type { Routine, WorkoutSession } from '../src/session/model';

function r(id: string, order: number): Routine {
  return { id, name: `루틴 ${id}`, order, exercises: [], createdAt: 0, updatedAt: 0 };
}
function s(routineId: string, endedAt: number, completed = true): WorkoutSession {
  return { id: `s-${routineId}-${endedAt}`, routineId, routineName: routineId, startedAt: endedAt - 10, endedAt, completed, sets: [] };
}
/** 미완료 세션에 세트 하나(반복 count, 버틴 heldMs) */
function partial(routineId: string, endedAt: number, count: number, heldMs: number): WorkoutSession {
  const set = { exerciseIndex: 0, setIndex: 0, restTakenMs: null, count, heldMs } as unknown as WorkoutSession['sets'][number];
  return { ...s(routineId, endedAt, false), sets: [set] };
}
// 일부러 order와 다른 순서로 둔다
const ROUTINES = [r('C', 3), r('A', 1), r('B', 2)];

describe('recommendNext', () => {
  it('세션이 없으면 order가 가장 앞인 루틴', () => {
    expect(recommendNext(ROUTINES, [])!.id).toBe('A');
  });
  it('마지막 완료 세션이 B면 C', () => {
    expect(recommendNext(ROUTINES, [s('B', 200), s('A', 100)])!.id).toBe('C');
  });
  it('세션 배열 순서가 아니라 endedAt이 가장 큰 세션을 본다', () => {
    expect(recommendNext(ROUTINES, [s('A', 300), s('B', 200)])!.id).toBe('B');
  });
  it('마지막이 마지막 순서 루틴이면 처음으로', () => {
    expect(recommendNext(ROUTINES, [s('C', 100)])!.id).toBe('A');
  });
  it('미완료 세션도 반복이나 버틴 시간이 있는 세트가 하나라도 있으면 한 것으로 본다', () => {
    expect(recommendNext(ROUTINES, [s('A', 100), partial('B', 200, 3, 0)])!.id).toBe('C');
    expect(recommendNext(ROUTINES, [partial('B', 200, 0, 15000)])!.id).toBe('C');
  });
  it('세트가 없거나 반복·버틴 시간이 모두 0인 미완료 세션은 무시한다', () => {
    expect(recommendNext(ROUTINES, [s('A', 100), s('B', 200, false)])!.id).toBe('B');
    expect(recommendNext(ROUTINES, [s('A', 100), partial('B', 200, 0, 0)])!.id).toBe('B');
    expect(recommendNext(ROUTINES, [s('B', 200, false)])!.id).toBe('A');
  });
  it('마지막 완료 루틴이 지워졌으면 첫 루틴', () => {
    expect(recommendNext(ROUTINES, [s('A', 100), s('X', 200)])!.id).toBe('A');
  });
  it('루틴이 없으면 null', () => {
    expect(recommendNext([], [s('A', 100)])).toBeNull();
  });
  it('입력 배열을 바꾸지 않는다', () => {
    const rs = [...ROUTINES];
    recommendNext(rs, []);
    expect(rs.map((x) => x.id)).toEqual(['C', 'A', 'B']);
  });
});

describe('completedCount', () => {
  it('그 루틴의 완료 세션만 센다', () => {
    const ss = [s('A', 1), s('A', 2), s('A', 3, false), s('B', 4)];
    expect(completedCount('A', ss)).toBe(2);
    expect(completedCount('B', ss)).toBe(1);
    expect(completedCount('C', ss)).toBe(0);
  });
});

describe('recommendNext: 경계 동작 고정', () => {
  it('완료 세션의 endedAt이 같으면 배열에서 먼저 나온 세션을 마지막으로 본다', () => {
    // A·B가 같은 시각에 끝났으면 먼저 나온 A가 기준 → 다음은 B
    expect(recommendNext(ROUTINES, [s('A', 100), s('B', 100)])!.id).toBe('B');
    expect(recommendNext(ROUTINES, [s('B', 100), s('A', 100)])!.id).toBe('C');
  });
  it('order가 같으면 입력 배열 순서를 유지한다(안정 정렬)', () => {
    const rs = [r('Y', 1), r('X', 1), r('Z', 2)];
    expect(recommendNext(rs, [])!.id).toBe('Y');
    expect(recommendNext(rs, [s('Y', 100)])!.id).toBe('X');
    expect(recommendNext(rs, [s('X', 100)])!.id).toBe('Z');
  });
});
