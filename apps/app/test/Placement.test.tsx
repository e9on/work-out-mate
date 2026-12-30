import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Equipment, ExerciseId, Routine } from '@wom/core';
import type { EngineView } from '../src/workout/engine';
import { Placement } from '../src/screens/Placement';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { DEFAULT_SETTINGS } from '../src/form/types';

afterEach(cleanup);

const BENCH_NOTE = '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.';
const TRICEPS_NOTE = '덤벨이 머리 뒤로 지나갑니다. 팔꿈치를 굽힐 때 덤벨을 천천히 내려야 합니다.';

const routineOf = (exercise: ExerciseId, equipment?: Equipment): Routine => ({
  id: 'r1', name: '루틴', order: 0, createdAt: 0, updatedAt: 0,
  exercises: [{ exercise, ...(equipment ? { equipment } : {}), sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }],
});
const waiting: EngineView = {
  phase: 'set', paused: false, exerciseIndex: 0, setIndex: 0,
  set: { setPhase: 'waitingReady', tracker: {} as never, count: 0, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null },
  rest: null, lastEvents: [], cameraError: null, ended: null, nextWeightKg: null, shortEndAsk: null,
};
const settle = () => act(async () => { await new Promise((res) => setTimeout(res, 0)); });

describe('안전 안내 상자', () => {
  it('바벨 벤치프레스는 다시 보지 않기를 눌러도 안전 안내가 보인다', async () => {
    const store = createMemoryMediaStore();
    const routine = routineOf('dumbbellBench', 'barbell');
    const r = render(<Placement view={waiting} routine={routine} mediaStore={store} />);
    expect(await screen.findByText(BENCH_NOTE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: '다시 보지 않기' }));
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    await waitFor(async () => expect((await store.getSettings()).placementHidden).toEqual(['dumbbellBench']));
    r.unmount();

    render(<Placement view={waiting} routine={routine} mediaStore={store} />);
    await settle();
    expect(screen.getByText(BENCH_NOTE)).toBeInTheDocument();
    // 촬영 안내 줄은 숨고 안전 안내만 남는다. 다시 닫을 수 있다
    expect(screen.queryByText('옆에서 허리 높이에 두시길 바랍니다')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: '다시 보지 않기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.queryByText(BENCH_NOTE)).toBeNull();
  });

  it('덤벨 벤치프레스에는 안전 안내가 없다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellBench')} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.queryByText(BENCH_NOTE)).toBeNull();
    expect(screen.queryByRole('note', { name: '안전 안내' })).toBeNull();
  });

  it('안전 안내는 카드 위쪽(촬영 안내 줄보다 앞)에 있다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellBench', 'barbell')} />);
    const note = screen.getByRole('note', { name: '안전 안내' });
    const line = screen.getByText('옆에서 허리 높이에 두시길 바랍니다');
    expect(note.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note).toHaveTextContent(BENCH_NOTE);
  });

  it('오버헤드 트라이셉스 익스텐션도 숨겨도 안전 안내가 보인다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['overheadTricepsExtension'] });
    render(<Placement view={waiting} routine={routineOf('overheadTricepsExtension')} mediaStore={store} />);
    expect(await screen.findByText(TRICEPS_NOTE)).toBeInTheDocument();
  });

  it('안전 안내가 없는 운동은 숨기면 아무것도 그리지 않는다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['dumbbellBench'] });
    render(<Placement view={waiting} routine={routineOf('dumbbellBench')} mediaStore={store} />);
    await settle();
    expect(screen.queryByRole('region', { name: '카메라 배치 안내' })).toBeNull();
  });
});

describe('새 운동 촬영 안내', () => {
  it('바벨 벤치프레스는 옆에서 찍고 발 쪽 촬영을 말하지 않는다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellBench', 'barbell')} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.queryByText(/발 쪽/)).toBeNull();
  });

  it('원암 로우는 당기는 팔이 카메라 쪽이 되게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('oneArmRow')} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('왼쪽 팔로 당기고, 당기는 팔이 카메라를 향하게 서시길 바랍니다')).toBeInTheDocument();
  });

  it('불가리안은 왼쪽 다리를 카메라 쪽으로, 가벼운 무게부터 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('bulgarianSplitSquat', 'dumbbell')} />);
    expect(screen.getByText('왼쪽 다리가 카메라를 향하게 서시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('균형을 잃기 쉬우니 가벼운 무게부터 시작하시길 바랍니다.')).toBeInTheDocument();
  });

  it('숄더 프레스는 정면에서, 앉아서 하도록 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('shoulderPress')} />);
    expect(screen.getByText('정면에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('등받이 있는 벤치에 앉아서 하시길 바랍니다.')).toBeInTheDocument();
  });

  it('오버헤드 프레스는 랙 안에서 안전 바를 맞추도록 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('overheadPress')} />);
    expect(screen.getByText('랙 안에서 안전 바 높이를 맞추고 하시길 바랍니다.')).toBeInTheDocument();
  });

  it('힙 쓰러스트는 엉덩이가 가리지 않게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('hipThrust')} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('벤치나 원판이 엉덩이를 가리지 않게 하시길 바랍니다.')).toBeInTheDocument();
  });
});

describe('2026-12-11 맨몸 운동 8개의 안내', () => {
  const NOTES: [ExerciseId, string][] = [
    ['nordicCurl', '두 발목을 단단히 고정하고 앞쪽 바닥에 푹신한 매트를 깔아 두어야 합니다. 처음에는 세트와 반복 수를 적게 하고 몇 주에 걸쳐 차츰 늘려야 합니다.'],
    ['hangingKneeRaise', '허리가 아프면 멈춰야 합니다. 무릎을 굽혀도 허리 부담은 줄지 않습니다.'],
    ['invertedRow', '튼튼한 바나 받침을 써야 합니다. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인해야 합니다.'],
  ];
  for (const [id, note] of NOTES) {
    it(`${id}는 다시 보지 않기를 눌러도 안전 안내가 보인다`, async () => {
      const store = createMemoryMediaStore();
      await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: [id] });
      render(<Placement view={waiting} routine={routineOf(id)} mediaStore={store} />);
      expect(await screen.findByText(note)).toBeInTheDocument();
      expect(screen.queryByRole('checkbox', { name: '다시 보지 않기' })).toBeNull();
    });
  }

  it('카프 레이즈에는 안전 안내 상자가 없다', () => {
    render(<Placement view={waiting} routine={routineOf('calfRaise')} />);
    expect(screen.queryByRole('note', { name: '안전 안내' })).toBeNull();
    expect(screen.getByText('옆에서 낮게 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('휴대폰을 조금 멀리 두어 머리와 발뒤꿈치가 함께 화면에 들어오게 하시길 바랍니다. 계단 턱에서 하면 난간이나 벽을 잡으시길 바랍니다.')).toBeInTheDocument();
  });

  it('행잉 니 레이즈는 철봉 안내와 함께 옆에서 찍게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('hangingKneeRaise')} />);
    expect(screen.getByText('철봉과 손이 보이게 하시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('옆에서 철봉부터 발끝까지 보이게 두시길 바랍니다')).toBeInTheDocument();
  });

  it('번갈아 덤벨 컬은 정면에서 양팔이 다 보이게 서라고 안내한다', () => {
    const r = routineOf('dumbbellCurl');
    r.exercises[0]!.variant = 'alternating';
    render(<Placement view={waiting} routine={r} />);
    expect(screen.getByText('정면에서 양팔이 다 보이게 서서 한 팔씩 번갈아 들어 올리시길 바랍니다')).toBeInTheDocument();
    expect(screen.queryByText(/카메라를 향하게/)).toBeNull();
  });

  it('기본 방식 덤벨 컬은 왼쪽 팔 안내 그대로다', () => {
    render(<Placement view={waiting} routine={routineOf('dumbbellCurl')} />);
    expect(screen.getByText('왼쪽 팔이 카메라를 향하게 서시길 바랍니다')).toBeInTheDocument();
    expect(screen.queryByText(/한 팔씩 번갈아/)).toBeNull();
  });

  it('턱걸이 안내는 그대로다(철봉과 손 한 줄, 옆 촬영 줄 없음)', () => {
    render(<Placement view={waiting} routine={routineOf('pullup')} />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent?.replace('✓', ''));
    expect(items).toEqual(['철봉과 손이 보이게 하시길 바랍니다']);
  });

  it('사이드 플랭크는 정면에서, 가슴이 카메라 쪽이 되게, 어려우면 무릎을 대고 하게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('sidePlank')} />);
    expect(screen.getByText('정면에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('왼쪽 팔꿈치로 받치고 가슴이 카메라를 향하게 하시길 바랍니다')).toBeInTheDocument();
    expect(screen.getByText('어려우면 무릎을 굽혀 바닥에 대고 하시길 바랍니다.')).toBeInTheDocument();
  });

  it('노르딕 컬은 낮고 멀리, 프리처 컬은 일하는 팔 쪽 옆에서 찍게 안내한다', () => {
    const r = render(<Placement view={waiting} routine={routineOf('nordicCurl')} />);
    expect(screen.getByText('옆에서 낮고 멀리 두시길 바랍니다')).toBeInTheDocument();
    r.unmount();
    render(<Placement view={waiting} routine={routineOf('preacherCurl')} />);
    expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
    // 앉아서 하므로 '서시길 바랍니다'가 아니고, 일하는 팔 쪽 촬영 안내는 한 줄로 합친다
    expect(screen.getByText('왼쪽 팔로 하고, 받침대 반대쪽인 일하는 팔 쪽 옆에서 찍으시길 바랍니다')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(items.filter((t) => t.includes('일하는 팔'))).toHaveLength(1);
    expect(items.some((t) => t.includes('서시길 바랍니다'))).toBe(false);
  });

  it('인클라인 덤벨 프레스는 휴대폰을 멀리 두게 안내한다', () => {
    render(<Placement view={waiting} routine={routineOf('inclineDumbbellPress')} />);
    expect(screen.getByText('휴대폰을 벤치에서 멀리 두어 팔을 다 폈을 때 덤벨까지 화면에 들어오게 하시길 바랍니다.')).toBeInTheDocument();
  });

  it('나머지 새 운동은 옆에서 찍는다', () => {
    for (const id of ['inclineDumbbellPress', 'gluteBridge', 'invertedRow'] as ExerciseId[]) {
      render(<Placement view={waiting} routine={routineOf(id)} />);
      expect(screen.getByText('옆에서 허리 높이에 두시길 바랍니다')).toBeInTheDocument();
      cleanup();
    }
  });
});

describe('카메라 위치 그림(위에서 본 모습)', () => {
  const map = () => screen.getByRole('img', { name: /^카메라 위치: / });

  it('옆에서 찍는 운동은 폰이 사람 옆에 있고, 사람이 보는 쪽 화살표가 있다', () => {
    const { container } = render(<Placement view={waiting} routine={routineOf('squat')} />);
    expect(map()).toHaveAccessibleName('카메라 위치: 옆에서, 서서 하는 운동');
    expect(map()).toHaveAttribute('data-view', 'side');
    expect(container.querySelector('.pm-facing')).not.toBeNull();
    expect(container.querySelector('.pm-phone')).not.toBeNull();
    expect(container.querySelector('.pm-cone')).not.toBeNull();
    // 예전 막대 사람 그림은 없다
    expect(container.querySelector('.silhouette')).toBeNull();
  });

  it('정면에서 찍는 운동(사이드 레터럴 레이즈)은 폰이 사람 앞에 있다', () => {
    render(<Placement view={waiting} routine={routineOf('lateralRaise')} />);
    expect(map()).toHaveAttribute('data-view', 'front');
    expect(map()).toHaveAccessibleName('카메라 위치: 정면에서, 서서 하는 운동');
  });

  it('덤벨 플라이는 누운 몸의 발 쪽에 폰이 있다', () => {
    const { container } = render(<Placement view={waiting} routine={routineOf('dumbbellFly')} />);
    expect(map()).toHaveAttribute('data-view', 'feet');
    expect(map()).toHaveAccessibleName('카메라 위치: 발 쪽에서, 누워서 하는 운동');
    expect(container.querySelector('.pm-bench')).not.toBeNull();
  });

  it('철봉 운동은 정면이고 철봉을 그린다', () => {
    const { container } = render(<Placement view={waiting} routine={routineOf('pullup')} />);
    expect(map()).toHaveAttribute('data-view', 'front');
    expect(map()).toHaveAccessibleName('카메라 위치: 정면에서, 철봉에 매달려 하는 운동');
    expect(container.querySelector('.pm-bar')).not.toBeNull();
  });

  it('번갈아 덤벨 컬은 정면, 그냥 덤벨 컬은 옆이다', () => {
    const routine: Routine = { ...routineOf('dumbbellCurl'), exercises: [{ ...routineOf('dumbbellCurl').exercises[0]!, variant: 'alternating' }] };
    const r = render(<Placement view={waiting} routine={routine} />);
    expect(map()).toHaveAttribute('data-view', 'front');
    r.unmount();
    render(<Placement view={waiting} routine={routineOf('dumbbellCurl')} />);
    expect(map()).toHaveAttribute('data-view', 'side');
  });
});

describe('올바른 자세 보기로 가는 길', () => {
  it('배치 안내에서 "올바른 자세 보기"를 누르면 그 운동·도구의 자세 화면이 열리고 닫을 수 있다', async () => {
    render(<Placement view={waiting} routine={routineOf('squat', 'dumbbell')} />);
    fireEvent.click(screen.getByRole('button', { name: '올바른 자세 보기' }));
    const dlg = screen.getByRole('dialog', { name: '올바른 자세 보기' });
    expect(dlg).toHaveTextContent('고블릿 스쿼트');
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '올바른 자세 보기' })).toBeNull();
    expect(screen.getByRole('region', { name: '카메라 배치 안내' })).toBeInTheDocument();
  });
});
