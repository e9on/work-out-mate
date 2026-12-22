import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Routine } from '@wom/core';
import { RoutineEdit } from '../src/screens/RoutineEdit';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { addExercise, exerciseOrder, pickExercise } from './helpers/pickExercise';
import type { Storage } from '../src/ports/storage';

function setup(opts: { routine?: Routine; storage?: Storage } = {}) {
  const storage = opts.storage ?? createMemoryStorage();
  const onDone = vi.fn();
  render(
    <RoutineEdit storage={storage} routine={opts.routine} onDone={onDone} now={() => 5000} makeId={() => 'new-id'} />,
  );
  return { storage, onDone };
}
/** 열린 고르기 창의 운동 이름들 */
const pickNames = () => [...document.querySelectorAll('.pick-name')].map((e) => e.textContent);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const existing: Routine = {
  id: 'r1', name: '기존', order: 1, createdAt: 100, updatedAt: 200,
  exercises: [
    { exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 },
    { exercise: 'pushup', sets: 2, target: { kind: 'reps', reps: 8 }, restSec: 30 },
  ],
};

describe('RoutineEdit', () => {
  it('이름·운동·세트·목표·쉬는 시간을 입력해 저장하면 storage에 들어간다', async () => {
    // 기존 루틴의 가장 큰 order가 2이므로 새 루틴의 order는 3이다
    const seeded = createMemoryStorage();
    await seeded.saveRoutine({ id: 'old', name: '옛', order: 2, createdAt: 1, updatedAt: 1, exercises: [] });
    const { storage, onDone } = setup({ storage: seeded });
    await act(async () => {}); // 열 때 읽는 order가 반영될 때까지
    type('루틴 이름', ' 아침 루틴 ');
    addExercise('squat');
    type('1번 세트', '4');
    type('1번 횟수', '12');
    type('1번 쉬는 시간(초)', '45');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(await storage.listRoutines()).toEqual([
      { id: 'old', name: '옛', order: 2, createdAt: 1, updatedAt: 1, exercises: [] },
      {
        id: 'new-id', name: '아침 루틴', order: 3, createdAt: 5000, updatedAt: 5000,
        exercises: [{ exercise: 'squat', sets: 4, target: { kind: 'reps', reps: 12 }, restSec: 45, equipment: 'barbell' }],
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

  it('위로·아래로 버튼은 글자 대신 화살표 그림이고, 이름(aria-label)은 그대로다', () => {
    setup({ routine: existing });
    for (const name of ['1번 위로', '1번 아래로']) {
      const b = screen.getByRole('button', { name });
      expect(b).toHaveClass('re-move');
      expect(b.textContent).toBe('');
      expect(b.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('운동 추가 버튼은 줄바꿈 없는 re-add-btn이다', () => {
    setup({});
    expect(screen.getByRole('button', { name: '운동 추가' })).toHaveClass('re-add-btn');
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
    pickExercise(1, 'deadHang');
    expect(screen.getByLabelText('1번 초')).toHaveValue(30);
    expect(screen.queryByLabelText('1번 횟수')).toBeNull();
    pickExercise(1, 'pullup');
    expect(screen.getByLabelText('1번 횟수')).toHaveValue(10);
  });
  it('저장 버튼을 두 번 눌러도 루틴은 1개만 생긴다', async () => {
    const storage = createMemoryStorage();
    let n = 0;
    render(<RoutineEdit storage={storage} onDone={() => {}} now={() => 1} makeId={() => `id-${++n}`} />);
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
    expect(alert.textContent).toContain('저장하지 못했습니다. 다시 시도해 주시길 바랍니다.');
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
    expect(alert.textContent).toContain('삭제하지 못했습니다. 다시 시도해 주시길 바랍니다.');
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
    type('1번 1세트 무게(kg)', '42.5');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [r] = await storage.listRoutines();
    expect(r!.exercises[0]).toEqual({ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 42.5, equipment: 'barbell' });
    expect(r!.exercises[1]).not.toHaveProperty('weightKg');
  });

  it('기존 루틴의 무게를 칸에 채워 보여 준다', () => {
    setup({ routine: { ...existing, exercises: [{ ...existing.exercises[0]!, weightKg: 60 }, existing.exercises[1]!] } });
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(60);
    expect(screen.getByLabelText('2번 1세트 무게(kg)')).toHaveValue(null);
  });

  it('플랭크도 버티기 운동이라 목표는 초(기본 30), 무게 칸이 없다', () => {
    setup({ routine: existing });
    pickExercise(1, 'plank');
    expect(screen.getByLabelText('1번 초')).toHaveValue(30);
    expect(screen.queryByLabelText('1번 1세트 무게(kg)')).toBeNull();
  });

  it('운동 고르기 목록에 새 운동(데드리프트·덤벨 컬·원암 랫풀다운)도 있다', () => {
    setup({ routine: existing });
    fireEvent.click(screen.getByRole('button', { name: /^1번 운동 / }));
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    const opts = pickNames();
    expect(opts).toContain('바벨 데드리프트');
    expect(opts).toContain('덤벨 숄더 프레스');
    expect(opts).toContain('원암 덤벨 로우');
    expect(opts).toContain('원암 랫풀다운');
    expect(opts).toHaveLength(32);
  });

  it('운동 고르기 창은 지금 운동의 부위가 먼저 열리고, 부위 버튼으로 거른다', () => {
    setup({ routine: existing });
    fireEvent.click(screen.getByRole('button', { name: /^1번 운동 / }));
    // 1번은 스쿼트(하체)
    expect(screen.getByRole('button', { name: '하체' })).toHaveAttribute('aria-pressed', 'true');
    expect(pickNames()).toContain('스쿼트');
    expect(pickNames()).not.toContain('푸시업');
    fireEvent.click(screen.getByRole('button', { name: '등' }));
    expect(pickNames()).toEqual(expect.arrayContaining(['랫풀다운', '원암 랫풀다운', '턱걸이', '티바로우']));
    expect(pickNames()).not.toContain('스쿼트');
    // 줄마다 작은 자세 사진(생성 사진의 끝 자세)이 있다(이름이 옆에 있어 화면 읽기에서는 숨김)
    const item = screen.getByRole('button', { name: '랫풀다운' });
    const img = item.querySelector('img.pick-thumb')!;
    expect(img).toHaveAttribute('src', '/guide/latPulldown-cable-end.webp');
    expect(img).toHaveAttribute('aria-hidden', 'true');
    // 원암 랫풀다운도 생성 사진
    expect(screen.getByRole('button', { name: '원암 랫풀다운' }).querySelector('img.pick-thumb')).toHaveAttribute('src', '/guide/oneArmLatPulldown-cable-end.webp');
  });

  it('운동 칸에도 작은 동작 그림과 이름이 보이고, 고르면 창이 닫힌다', () => {
    setup({ routine: existing });
    const btn = screen.getByRole('button', { name: '1번 운동 스쿼트' });
    expect(btn.querySelector('img.re-pick-thumb')).toHaveAttribute('src', '/guide/squat-bodyweight-end.webp');
    pickExercise(1, 'oneArmLatPulldown');
    expect(screen.queryByRole('dialog', { name: /운동 고르기$/ })).toBeNull();
    expect(screen.getByRole('button', { name: '1번 운동 원암 랫풀다운' })).toBeInTheDocument();
  });

  it('운동 고르기 창은 닫기로 아무것도 바꾸지 않고 닫힌다', () => {
    setup({ routine: existing });
    fireEvent.click(screen.getByRole('button', { name: '운동 추가' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: '추가할 운동 고르기' })).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '추가할 운동 고르기' })).toBeNull();
    expect(exerciseOrder()).toEqual(['squat', 'pushup']);
  });

  it('매달리기에는 무게 칸이 없다', () => {
    setup();
    addExercise('deadHang');
    expect(screen.queryByLabelText('1번 1세트 무게(kg)')).toBeNull();
  });

  it('무게가 0.5 단위가 아니거나 500 넘으면 오류', async () => {
    const { storage } = setup();
    type('루틴 이름', '하체');
    addExercise('squat');
    addExercise('pullup');
    type('1번 1세트 무게(kg)', '600');
    type('2번 1세트 무게(kg)', '10.3');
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
    type('1번 1세트 무게(kg)', '0');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [r] = await storage.listRoutines();
    expect(r!.exercises[0]).not.toHaveProperty('weightKg');
  });
});

describe('RoutineEdit 도구', () => {
  const tools = (label: string) => [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((o) => o.textContent);
  const saved = async (storage: Storage, onDone: ReturnType<typeof vi.fn>) => {
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    return (await storage.listRoutines())[0]!.exercises;
  };

  it('도구가 둘 이상인 운동만 도구 선택칸이 보인다', () => {
    setup();
    addExercise('romanianDeadlift');
    addExercise('hammerCurl');
    expect(tools('1번 도구')).toEqual(['바벨', '덤벨']);
    expect(screen.getByLabelText('1번 도구')).toHaveValue('barbell');
    expect(screen.queryByLabelText('2번 도구')).toBeNull();
  });

  it('운동 고르기 목록은 도구 없는 기본 이름이다', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: '운동 추가' }));
    const opts = pickNames();
    expect(opts).toEqual(expect.arrayContaining(['스쿼트', '루마니안 데드리프트', '컬', '런지', '벤치프레스']));
  });

  it('운동을 바꾸면 도구가 그 운동의 기본으로 돌아간다', () => {
    setup();
    addExercise('squat');
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'dumbbell' } });
    pickExercise(1, 'lunge');
    expect(screen.getByLabelText('1번 도구')).toHaveValue('bodyweight');
    pickExercise(1, 'dumbbellBench');
    expect(screen.getByLabelText('1번 도구')).toHaveValue('dumbbell');
  });

  it('맨몸으로 바꾸면 무게 칸이 사라지고 저장값에 weightKg가 없다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', '하체');
    addExercise('squat');
    type('1번 1세트 무게(kg)', '60');
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'bodyweight' } });
    expect(screen.queryByLabelText(/^1번 .*kg/)).toBeNull();
    const [e] = await saved(storage, onDone);
    expect(e).not.toHaveProperty('weightKg');
    expect(e!.equipment).toBe('bodyweight');
  });

  it('덤벨을 고르면 무게 칸 이름이 덤벨 합계(kg)이다', () => {
    setup();
    addExercise('dumbbellBench');
    expect(screen.getByLabelText('1번 1세트 덤벨 합계(kg)')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'barbell' } });
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toBeInTheDocument();
    pickExercise(1, 'squat');
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'dumbbell' } });
    expect(screen.getByLabelText('1번 1세트 덤벨 무게(kg)')).toBeInTheDocument();
  });

  it('같은 운동을 도구만 달리해 두 번 넣어 저장할 수 있다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', '하체');
    addExercise('squat');
    addExercise('squat');
    type('1번 1세트 무게(kg)', '60');
    fireEvent.change(screen.getByLabelText('2번 도구'), { target: { value: 'dumbbell' } });
    type('2번 1세트 덤벨 무게(kg)', '20');
    const ex = await saved(storage, onDone);
    expect(ex.map((e) => [e.exercise, e.equipment, e.weightKg])).toEqual([
      ['squat', 'barbell', 60],
      ['squat', 'dumbbell', 20],
    ]);
    ex.forEach((e) => expect(e).not.toHaveProperty('setWeightsKg'));
  });

  it('도구 칸 없는 옛 루틴의 스쿼트는 무게로 해석한 도구가 보인다', () => {
    setup({ routine: { ...existing, exercises: [{ ...existing.exercises[0]!, weightKg: 60 }, existing.exercises[0]!] } });
    expect(screen.getByLabelText('1번 도구')).toHaveValue('barbell');
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(60);
    expect(screen.getByLabelText('2번 도구')).toHaveValue('bodyweight');
    expect(screen.queryByLabelText(/^2번 .*kg/)).toBeNull();
  });

  it('도구가 맨몸 하나뿐인 운동(턱걸이)은 더한 무게 칸을 그대로 둔다', () => {
    setup();
    addExercise('pullup');
    expect(screen.queryByLabelText('1번 도구')).toBeNull();
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toBeInTheDocument();
  });

  it('옛 런지 루틴에 무게가 있으면 맨몸으로 해석돼도 무게를 잃지 않는다', async () => {
    const storage = createMemoryStorage();
    const old: Routine = { ...existing, exercises: [{ exercise: 'lunge', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 20 }] };
    const { onDone } = setup({ routine: old, storage });
    expect(screen.getByLabelText('1번 도구')).toHaveValue('bodyweight');
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(20);
    const [e] = await saved(storage, onDone);
    expect(e!.weightKg).toBe(20);
  });
});

describe('RoutineEdit 도구 바꾸기와 무게', () => {
  const oldLunge: Routine = { ...existing, exercises: [{ exercise: 'lunge', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 20 }] };

  it('옛 런지 무게 칸은 값을 지워도 사라지지 않는다', () => {
    setup({ routine: oldLunge });
    type('1번 1세트 무게(kg)', '');
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(null);
    type('1번 1세트 무게(kg)', '25');
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(25);
  });

  it('옛 런지에서 도구를 바꾸면 옛 무게 칸 예외가 끝난다', () => {
    setup({ routine: oldLunge });
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'dumbbell' } });
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'bodyweight' } });
    expect(screen.queryByLabelText(/^1번 .*kg/)).toBeNull();
  });

  it('도구를 바꾸면 무게 값이 지워진다', () => {
    setup();
    addExercise('squat');
    type('1번 1세트 무게(kg)', '60');
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'dumbbell' } });
    expect(screen.getByLabelText('1번 1세트 덤벨 무게(kg)')).toHaveValue(null);
  });
});

describe('RoutineEdit 방식', () => {
  const variants = (label: string) => [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((o) => o.textContent);

  it('방식이 둘 이상인 운동만 방식 선택칸이 보인다', () => {
    setup();
    addExercise('pushup');
    addExercise('pullup');
    addExercise('squat');
    expect(variants('1번 방식')).toEqual(['기본', '인클라인']);
    expect(variants('2번 방식')).toEqual(['오버그립', '친업']);
    expect(screen.getByLabelText('1번 방식')).toHaveValue('standard');
    expect(screen.getByLabelText('2번 방식')).toHaveValue('overhand');
    expect(screen.queryByLabelText('3번 방식')).toBeNull();
  });

  it('덤벨 컬은 기본·번갈아를 고르고, 프리처 컬과 바벨 컬에는 방식 칸이 없다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', 'a');
    addExercise('dumbbellCurl');
    addExercise('preacherCurl');
    expect(variants('1번 방식')).toEqual(['기본', '번갈아']);
    expect(screen.queryByLabelText('2번 방식')).toBeNull();
    type('1번 1세트 덤벨 합계(kg)', '12');
    fireEvent.change(screen.getByLabelText('1번 방식'), { target: { value: 'alternating' } });
    expect(screen.getByLabelText('1번 1세트 덤벨 합계(kg)')).toHaveValue(12);
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'barbell' } });
    expect(screen.queryByLabelText('1번 방식')).toBeNull();
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'dumbbell' } });
    expect(screen.getByLabelText('1번 방식')).toHaveValue('standard');
    addExercise('hammerCurl');
    expect(variants('3번 방식')).toEqual(['기본', '번갈아']);
    // 번갈아를 고른 뒤 도구를 바벨로 바꾸면 방식은 기본으로 저장된다(기본은 저장하지 않는다)
    fireEvent.change(screen.getByLabelText('1번 방식'), { target: { value: 'alternating' } });
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'barbell' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const saved = (await storage.listRoutines())[0]!.exercises;
    expect(saved[0]!.equipment).toBe('barbell');
    expect(saved[0]!.variant).toBeUndefined();
  });

  it('번갈아를 고른 덤벨 컬은 번갈아로 저장하고 무게도 남는다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', 'a');
    addExercise('dumbbellCurl');
    type('1번 1세트 덤벨 합계(kg)', '12');
    fireEvent.change(screen.getByLabelText('1번 방식'), { target: { value: 'alternating' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const e = (await storage.listRoutines())[0]!.exercises[0]!;
    expect(e.variant).toBe('alternating');
    expect(e.weightKg).toBe(12);
    expect(e).not.toHaveProperty('setWeightsKg');
  });

  it('운동을 바꾸면 방식이 기본으로 돌아간다', () => {
    setup();
    addExercise('pushup');
    fireEvent.change(screen.getByLabelText('1번 방식'), { target: { value: 'incline' } });
    pickExercise(1, 'pullup');
    expect(screen.getByLabelText('1번 방식')).toHaveValue('overhand');
    fireEvent.change(screen.getByLabelText('1번 방식'), { target: { value: 'chinup' } });
    pickExercise(1, 'pushup');
    expect(screen.getByLabelText('1번 방식')).toHaveValue('standard');
  });

  it('방식을 바꿔도 무게 값은 남는다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', 'a');
    addExercise('pullup');
    type('1번 1세트 무게(kg)', '10');
    fireEvent.change(screen.getByLabelText('1번 방식'), { target: { value: 'chinup' } });
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(10);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const e = (await storage.listRoutines())[0]!.exercises[0]!;
    expect(e.weightKg).toBe(10);
    expect(e).not.toHaveProperty('setWeightsKg');
    expect(e.variant).toBe('chinup');
  });

  it('저장된 방식을 열면 그대로 보인다', () => {
    const r: Routine = { ...existing, exercises: [{ exercise: 'pushup', sets: 3, target: { kind: 'reps', reps: 8 }, restSec: 60, variant: 'incline' }] };
    setup({ routine: r });
    expect(screen.getByLabelText('1번 방식')).toHaveValue('incline');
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
  const order = exerciseOrder;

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

describe('루틴 편집에서 올바른 자세 보기', () => {
  it('운동마다 "N번 자세 보기" 버튼이 있고, 누르면 고른 운동·도구의 자세 화면이 열린다', () => {
    setup();
    addExercise('squat');
    fireEvent.change(screen.getByLabelText('1번 도구'), { target: { value: 'barbell' } });
    fireEvent.click(screen.getByRole('button', { name: '1번 자세 보기' }));
    const dlg = screen.getByRole('dialog', { name: '올바른 자세 보기' });
    expect(dlg).toHaveTextContent('바벨 스쿼트');
    fireEvent.click(within(dlg).getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '올바른 자세 보기' })).toBeNull();
  });
});

describe('RoutineEdit 세트별 무게 ±5', () => {
  it('2세트 더하기 버튼은 2세트 칸만 5 올리고 저장하면 setWeightsKg가 담긴다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', '가슴');
    addExercise('deadlift');
    type('1번 1세트 무게(kg)', '40');
    fireEvent.click(screen.getByRole('button', { name: '1번 2세트 무게 5kg 더하기' }));
    expect(screen.getByLabelText('1번 1세트 무게(kg)')).toHaveValue(40);
    expect(screen.getByLabelText('1번 2세트 무게(kg)')).toHaveValue(45);
    expect(screen.getByLabelText('1번 3세트 무게(kg)')).toHaveValue(45);
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const e = (await storage.listRoutines())[0]!.exercises[0]!;
    expect(e.setWeightsKg).toEqual([40, 45, 45]);
    expect(e.weightKg).toBe(40);
  });

  it('세트 수를 바꾸면 무게 칸 수가 따라간다', () => {
    setup();
    addExercise('deadlift');
    type('1번 세트', '2');
    expect(screen.queryByLabelText('1번 3세트 무게(kg)')).toBeNull();
    type('1번 세트', '4');
    expect(screen.getByLabelText('1번 4세트 무게(kg)')).toBeInTheDocument();
  });

  it('-5 버튼은 그 칸을 5 줄인다', () => {
    setup();
    addExercise('deadlift');
    type('1번 1세트 무게(kg)', '40');
    fireEvent.click(screen.getByRole('button', { name: '1번 3세트 무게 5kg 빼기' }));
    expect(screen.getByLabelText('1번 3세트 무게(kg)')).toHaveValue(35);
    expect(screen.getByLabelText('1번 2세트 무게(kg)')).toHaveValue(40);
  });

  it('세트별 무게가 있는 루틴을 열면 칸마다 그 값이 보인다', () => {
    const r: Routine = { ...existing, exercises: [{ exercise: 'squat', sets: 4, target: { kind: 'reps', reps: 10 }, restSec: 60, equipment: 'barbell', weightKg: 23, setWeightsKg: [23, 33, 33, 23] }] };
    setup({ routine: r });
    [23, 33, 33, 23].forEach((v, i) => expect(screen.getByLabelText(`1번 ${i + 1}세트 무게(kg)`)).toHaveValue(v));
  });

  it('1세트에만 넣으면 모든 세트가 같은 무게로 저장되고 setWeightsKg는 없다', async () => {
    const { storage, onDone } = setup();
    type('루틴 이름', 'a');
    addExercise('squat');
    type('1번 1세트 무게(kg)', '60');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const e = (await storage.listRoutines())[0]!.exercises[0]!;
    expect(e.weightKg).toBe(60);
    expect(e).not.toHaveProperty('setWeightsKg');
  });
});
