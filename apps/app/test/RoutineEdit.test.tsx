import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Routine } from '@wom/core';
import { RoutineEdit } from '../src/screens/RoutineEdit';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import type { Storage } from '../src/ports/storage';

function setup(opts: { routine?: Routine; storage?: Storage } = {}) {
  const storage = opts.storage ?? createMemoryStorage();
  const onDone = vi.fn();
  render(
    <RoutineEdit storage={storage} routine={opts.routine} nextOrder={3} onDone={onDone} now={() => 5000} makeId={() => 'new-id'} />,
  );
  return { storage, onDone };
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const addExercise = (id: string) => {
  fireEvent.change(screen.getByLabelText('추가할 운동'), { target: { value: id } });
  fireEvent.click(screen.getByRole('button', { name: '운동 추가' }));
};

const existing: Routine = {
  id: 'r1', name: '기존', order: 1, createdAt: 100, updatedAt: 200,
  exercises: [
    { exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 },
    { exercise: 'pushup', sets: 2, target: { kind: 'reps', reps: 8 }, restSec: 30 },
  ],
};

describe('RoutineEdit', () => {
  it('이름·운동·세트·목표·쉬는 시간을 입력해 저장하면 storage에 들어간다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', ' 아침 루틴 ');
    addExercise('squat');
    type('1번 세트', '4');
    type('1번 횟수', '12');
    type('1번 쉬는 시간(초)', '45');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(await storage.listRoutines()).toEqual([
      {
        id: 'new-id', name: '아침 루틴', order: 3, createdAt: 5000, updatedAt: 5000,
        exercises: [{ exercise: 'squat', sets: 4, target: { kind: 'reps', reps: 12 }, restSec: 45 }],
      },
    ]);
  });

  it('새 운동의 기본값은 세트 3, 쉬는 시간 60, 반복 10 / 매달리기 30초', () => {
    setup();
    addExercise('squat');
    addExercise('deadHang');
    expect(screen.getByLabelText('1번 세트')).toHaveValue(3);
    expect(screen.getByLabelText('1번 횟수')).toHaveValue(10);
    expect(screen.getByLabelText('1번 쉬는 시간(초)')).toHaveValue(60);
    expect(screen.getByLabelText('2번 초')).toHaveValue(30);
    expect(screen.queryByLabelText('2번 횟수')).toBeNull();
  });

  it('잘못된 값이면 저장되지 않고 오류 문구가 보인다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', '아침');
    addExercise('squat');
    type('1번 세트', '0');
    type('1번 횟수', '');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('세트');
    expect(alert.textContent).toContain('횟수');
    expect(await storage.listRoutines()).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('소수 횟수와 이름 없음도 오류', async () => {
    const { storage } = setup();
    addExercise('squat');
    type('1번 횟수', '2.5');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('이름');
    expect(alert.textContent).toContain('횟수');
    expect(await storage.listRoutines()).toEqual([]);
  });

  it('운동 순서를 위아래로 옮긴다', async () => {
    const { storage } = setup({ routine: existing });
    fireEvent.click(screen.getByRole('button', { name: '1번 아래로' }));
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(async () => expect((await storage.listRoutines()).length).toBe(1));
    expect((await storage.listRoutines())[0]!.exercises.map((e) => e.exercise)).toEqual(['pushup', 'squat']);
  });

  it('위로 이동, 맨 위의 위로·맨 아래의 아래로는 비활성', () => {
    setup({ routine: existing });
    expect(screen.getByRole('button', { name: '1번 위로' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '2번 아래로' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '2번 위로' }));
    expect(screen.getByLabelText('1번 세트')).toHaveValue(2);
  });

  it('운동을 제거할 수 있다', () => {
    setup({ routine: existing });
    fireEvent.click(screen.getByRole('button', { name: '1번 제거' }));
    expect(screen.queryByLabelText('2번 세트')).toBeNull();
    expect(screen.getByLabelText('1번 세트')).toHaveValue(2);
  });

  it('기존 루틴 저장은 createdAt·id·order를 유지하고 updatedAt만 바꾼다', async () => {
    const { storage } = setup({ routine: existing });
    type('루틴 이름', '바뀜');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(async () => expect((await storage.listRoutines()).length).toBe(1));
    const [r] = await storage.listRoutines();
    expect(r).toMatchObject({ id: 'r1', order: 1, createdAt: 100, updatedAt: 5000, name: '바뀜' });
  });

  it('삭제는 확인 대화상자에서 "삭제"를 눌러야만 지워진다', async () => {
    const storage = createMemoryStorage();
    await storage.saveRoutine(existing);
    const { onDone } = setup({ routine: existing, storage });
    fireEvent.click(screen.getByRole('button', { name: '루틴 삭제' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveClass('sheet');
    expect(within(dialog).getByRole('button', { name: '삭제' })).toHaveClass('btn', 'btn-danger');
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await storage.listRoutines()).toHaveLength(1);
    expect(onDone).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '루틴 삭제' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(await storage.listRoutines()).toEqual([]);
  });

  it('삭제 버튼 이름은 루틴 삭제이고 위쪽 머리 줄에 있다', () => {
    setup({ routine: existing });
    const head = screen.getByRole('heading', { name: '루틴 편집' }).closest('header')!;
    expect(within(head).getByRole('button', { name: '루틴 삭제' })).toBeInTheDocument();
    expect(within(head).getByRole('button', { name: '편집 취소' })).toBeInTheDocument();
  });

  it('새 루틴에는 삭제 버튼이 없다', () => {
    setup();
    expect(screen.queryByRole('button', { name: '루틴 삭제' })).toBeNull();
  });

  it('취소하면 저장 없이 onDone', async () => {
    const { storage, onDone } = setup();
    fireEvent.click(screen.getByRole('button', { name: '편집 취소' }));
    expect(onDone).toHaveBeenCalled();
    expect(await storage.listRoutines()).toEqual([]);
  });

  it('매달리기를 고르면 목표 입력이 "초"로 바뀐다 (운동 종류 변경 포함)', () => {
    setup({ routine: existing });
    expect(screen.getByLabelText('1번 횟수')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('1번 운동'), { target: { value: 'deadHang' } });
    expect(screen.getByLabelText('1번 초')).toHaveValue(30);
    expect(screen.queryByLabelText('1번 횟수')).toBeNull();
    fireEvent.change(screen.getByLabelText('1번 운동'), { target: { value: 'pullup' } });
    expect(screen.getByLabelText('1번 횟수')).toHaveValue(10);
  });
  it('저장 버튼을 두 번 눌러도 루틴은 1개만 생긴다', async () => {
    const storage = createMemoryStorage();
    let n = 0;
    render(<RoutineEdit storage={storage} nextOrder={0} onDone={() => {}} now={() => 1} makeId={() => `id-${++n}`} />);
    type('루틴 이름', '아침');
    addExercise('squat');
    const save = screen.getByRole('button', { name: '저장' });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(async () => expect((await storage.listRoutines()).length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 20));
    expect(await storage.listRoutines()).toHaveLength(1);
  });

  it('저장이 reject되면 오류 문구가 보이고 onDone은 호출되지 않으며 버튼은 다시 눌린다', async () => {
    const storage = createMemoryStorage();
    storage.saveRoutine = async () => {
      throw new Error('fail');
    };
    const { onDone } = setup({ storage });
    type('루틴 이름', '아침');
    addExercise('squat');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('저장하지 못했습니다. 다시 시도하십시오.');
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '저장' })).toBeEnabled();
  });

  it('삭제가 reject되면 오류 문구가 보이고 onDone은 호출되지 않는다', async () => {
    const storage = createMemoryStorage();
    storage.deleteRoutine = async () => {
      throw new Error('fail');
    };
    const { onDone } = setup({ routine: existing, storage });
    fireEvent.click(screen.getByRole('button', { name: '루틴 삭제' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('삭제하지 못했습니다. 다시 시도하십시오.');
    expect(alert.textContent).not.toContain('저장하지 못했습니다');
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('RoutineEdit 무게', () => {
  it('무게를 넣고 저장하면 weightKg가 저장되고, 빈칸이면 필드가 없다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', '하체');
    addExercise('squat');
    addExercise('pushup');
    type('1번 무게(kg)', '42.5');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [r] = await storage.listRoutines();
    expect(r!.exercises[0]).toEqual({ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 42.5 });
    expect(r!.exercises[1]).not.toHaveProperty('weightKg');
  });

  it('기존 루틴의 무게를 칸에 채워 보여 준다', () => {
    setup({ routine: { ...existing, exercises: [{ ...existing.exercises[0]!, weightKg: 60 }, existing.exercises[1]!] } });
    expect(screen.getByLabelText('1번 무게(kg)')).toHaveValue(60);
    expect(screen.getByLabelText('2번 무게(kg)')).toHaveValue(null);
  });

  it('플랭크도 버티기 운동이라 목표는 초(기본 30), 무게 칸이 없다', () => {
    setup({ routine: existing });
    fireEvent.change(screen.getByLabelText('1번 운동'), { target: { value: 'plank' } });
    expect(screen.getByLabelText('1번 초')).toHaveValue(30);
    expect(screen.queryByLabelText('1번 무게(kg)')).toBeNull();
  });

  it('운동 고르기 목록에 새 운동(데드리프트·덤벨 컬)도 있다', () => {
    setup({ routine: existing });
    const opts = [...(screen.getByLabelText('1번 운동') as HTMLSelectElement).options].map((o) => o.textContent);
    expect(opts).toContain('바벨 데드리프트');
    expect(opts).toHaveLength(17);
  });

  it('매달리기에는 무게 칸이 없다', () => {
    setup();
    addExercise('deadHang');
    expect(screen.queryByLabelText('1번 무게(kg)')).toBeNull();
  });

  it('무게가 0.5 단위가 아니거나 500 넘으면 오류', async () => {
    const { storage } = setup();
    type('루틴 이름', '하체');
    addExercise('squat');
    addExercise('pullup');
    type('1번 무게(kg)', '600');
    type('2번 무게(kg)', '10.3');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('1번 스쿼트: 무게');
    expect(alert.textContent).toContain('2번 턱걸이: 무게');
    expect(await storage.listRoutines()).toEqual([]);
  });

  it('무게 0은 맨몸으로 보고 저장하지 않는다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', '하체');
    addExercise('squat');
    type('1번 무게(kg)', '0');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [r] = await storage.listRoutines();
    expect(r!.exercises[0]).not.toHaveProperty('weightKg');
  });
});

describe('RoutineEdit 끌어서 순서 바꾸기', () => {
  // jsdom에는 PointerEvent가 없어 clientY가 사라지므로 MouseEvent 기반으로 채운다
  if (!('PointerEvent' in window)) {
    class PE extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    (window as unknown as { PointerEvent: typeof PE }).PointerEvent = PE;
  }
  const three: Routine = {
    ...existing,
    exercises: [...existing.exercises, { exercise: 'pullup', sets: 1, target: { kind: 'reps', reps: 5 }, restSec: 90 }],
  };
  /** 운동 칸 i의 세로 위치를 [i*100, i*100+100)으로 둔다 */
  const layout = () => {
    document.querySelectorAll<HTMLElement>('.re-ex').forEach((el, i) => {
      el.getBoundingClientRect = () => ({ top: i * 100, bottom: i * 100 + 100, height: 100, left: 0, right: 300, width: 300, x: 0, y: i * 100, toJSON: () => ({}) });
    });
  };
  const handles = () => [...document.querySelectorAll<HTMLElement>('.re-drag')];
  const order = () => screen.getAllByRole('combobox').slice(0, -1).map((s) => (s as HTMLSelectElement).value);

  it('손잡이를 끌어 다른 운동의 가운데를 지나면 그 자리로 옮기고, 놓으면 끝난다', () => {
    setup({ routine: three });
    layout();
    const h = handles()[0]!;
    fireEvent.pointerDown(h, { clientY: 50, pointerId: 1 });
    expect(document.querySelectorAll('.re-ex')[0]).toHaveClass('re-ex-dragging');
    fireEvent.pointerMove(h, { clientY: 160, pointerId: 1 });
    expect(order()).toEqual(['pushup', 'squat', 'pullup']);
    layout();
    fireEvent.pointerMove(h, { clientY: 260, pointerId: 1 });
    expect(order()).toEqual(['pushup', 'pullup', 'squat']);
    fireEvent.pointerUp(h, { clientY: 260, pointerId: 1 });
    expect(document.querySelector('.re-ex-dragging')).toBeNull();
    layout();
    fireEvent.pointerMove(h, { clientY: 0, pointerId: 1 });
    expect(order()).toEqual(['pushup', 'pullup', 'squat']);
  });

  it('가운데를 넘기 전에는 그대로 둔다', () => {
    setup({ routine: three });
    layout();
    const h = handles()[1]!;
    fireEvent.pointerDown(h, { clientY: 150, pointerId: 1 });
    fireEvent.pointerMove(h, { clientY: 240, pointerId: 1 });
    expect(order()).toEqual(['squat', 'pushup', 'pullup']);
    fireEvent.pointerMove(h, { clientY: 40, pointerId: 1 });
    expect(order()).toEqual(['pushup', 'squat', 'pullup']);
  });

  it('손잡이는 화면 읽기에서 숨기고(위로·아래로 버튼이 같은 일을 한다) 터치 스크롤을 막는 class가 있다', () => {
    setup({ routine: three });
    expect(handles()).toHaveLength(3);
    for (const h of handles()) expect(h).toHaveAttribute('aria-hidden', 'true');
  });
});
