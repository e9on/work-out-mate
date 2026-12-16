import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setKey } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { describe, expect, it, vi } from 'vitest';
import type { SetLog, WorkoutSession } from '@wom/core';
import { History } from '../src/screens/History';
import { SessionDetail } from '../src/screens/SessionDetail';
import { createMemoryStorage } from '../src/storage/memoryStorage';

const log = (p: Partial<SetLog>): SetLog => ({
  exercise: 'squat', target: { kind: 'reps', reps: 10 }, count: 8, heldMs: 0, negativeDescentMs: [],
  startT: 0, endT: 1, endReason: 'target', exerciseIndex: 0, setIndex: 0, restTakenMs: null, ...p,
});
const mk = (id: string, name: string, endedAt: number, completed: boolean, sets: SetLog[] = []): WorkoutSession => ({
  id, routineId: 'r', routineName: name, startedAt: endedAt - 1000, endedAt, completed, sets,
});

describe('History', () => {
  it('endedAt 내림차순으로 날짜 숫자·저장 당시 루틴 이름·시각과 걸린 시간·완료 여부를 보이고, 누르면 onOpen', async () => {
    const storage = createMemoryStorage();
    const t1 = new Date(2026, 10, 1, 9, 5).getTime();
    const t2 = new Date(2026, 10, 23, 18, 30).getTime();
    await storage.saveSession({ ...mk('old', '지운루틴', t1, true), startedAt: t1 - 18 * 60000 });
    await storage.saveSession({ ...mk('new', '하체데이', t2, false), startedAt: t2 - 65 * 60000 });
    const onOpen = vi.fn();
    render(<History storage={storage} onOpen={onOpen} />);
    const items = await screen.findAllByRole('button', { name: /데이|루틴/ });
    expect(items[0]).toHaveTextContent('23');
    expect(items[0]).toHaveTextContent('하체데이');
    expect(items[0]).toHaveTextContent('오후 6:30, 1시간 5분');
    expect(items[0]).toHaveTextContent('미완료');
    expect(items[1]).toHaveTextContent('1');
    expect(items[1]).toHaveTextContent('지운루틴');
    expect(items[1]).toHaveTextContent('오전 9:05, 18분');
    expect(items[1]).toHaveTextContent('완료');
    expect(items[1]).not.toHaveTextContent('미완료');
    fireEvent.click(items[0]!);
    expect(onOpen).toHaveBeenCalledWith('new');
  });

  it('탭 여백 class는 App 바깥 div에만 있고 화면 main에는 없다', async () => {
    const { container } = render(<History storage={createMemoryStorage()} onOpen={vi.fn()} />);
    await screen.findByRole('heading', { name: '기록' });
    expect(container.querySelector('main')).not.toHaveClass('with-tabbar');
  });

  it('월 제목으로 묶고 통계 2칸을 보인다', async () => {
    const storage = createMemoryStorage();
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1, 12, 0).getTime();
    const old = new Date(now.getFullYear() - 1, 0, 5, 12, 0).getTime();
    await storage.saveSession(mk('a', '이번달', thisMonth, true));
    await storage.saveSession(mk('b', '작년', old, true));
    render(<History storage={storage} onOpen={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: `${now.getMonth() + 1}월` })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: `${now.getFullYear() - 1}년 1월` })).toBeInTheDocument();
    expect(screen.getByText('이번 달 운동').previousElementSibling).toHaveTextContent('1');
    expect(screen.getByText('연속 일수')).toBeInTheDocument();
  });

  it('기록이 없으면 안내하고 통계는 0이다', async () => {
    render(<History storage={createMemoryStorage()} onOpen={vi.fn()} />);
    expect(await screen.findByText('아직 기록이 없습니다')).toBeInTheDocument();
    expect(screen.getByText('이번 달 운동').previousElementSibling).toHaveTextContent('0');
    expect(screen.getByText('연속 일수').previousElementSibling).toHaveTextContent('0');
  });
});

describe('SessionDetail', () => {
  it('세트 기록 줄에 +1 세트 번호, 실제/목표, 쉰 시간, 종료 사유(한국어)를 보인다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(
      mk('s', '하체데이', 5000, true, [
        log({ setIndex: 0, count: 8, endReason: 'idle', restTakenMs: null }),
        log({ setIndex: 1, count: 10, endReason: 'target', restTakenMs: 61400 }),
        log({ exercise: 'deadHang', exerciseIndex: 1, target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 24600, endReason: 'released', restTakenMs: 30000 }),
        log({ exerciseIndex: 2, endReason: 'manual', restTakenMs: 5000 }),
      ]),
    );
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    await screen.findByRole('list', { name: '세트 기록' });
    const rows = screen.getAllByRole('listitem').map((r) => r.textContent);
    expect(rows[0]).toBe('맨몸 스쿼트 1세트멈춤8/10회');
    expect(rows[1]).toBe('맨몸 스쿼트 2세트쉰 시간 61초 · 목표 달성10/10회 ✓');
    expect(rows[2]).toBe('매달리기 1세트쉰 시간 30초 · 손 놓음25초/30초');
    expect(rows[3]).toContain('쉰 시간 5초 · 그만하기');
    expect(screen.getAllByRole('group').map((g) => g.textContent)).toEqual(['0:01총 시간', '26총 반복', '4세트']);
  });

  it('세션이 없으면 안내한다', async () => {
    render(<SessionDetail storage={createMemoryStorage()} sessionId="none" onBack={vi.fn()} />);
    expect(await screen.findByText('기록을 찾을 수 없습니다')).toBeInTheDocument();
  });

  it('녹화한 세션이면 자세 분석 지적 줄과 ▶을 보이고, 누르면 onPlay(setKey, index)', async () => {
    const storage = createMemoryStorage();
    const reps = [{ index: 1, startT: 1000, bottomT: 1500, endT: 2000 }];
    await storage.saveSession(mk('s', '하체데이', 5000, true, [log({ count: 1, reps })]));
    const store = createMemoryMediaStore();
    await store.putCaptureMeta({ sessionId: 's', videoEnabled: true, consentAgreed: false, consentVersion: null });
    const key = setKey('s', 0, 0);
    await store.putVideo({ key, sessionId: 's', routineId: 'r', exerciseIndex: 0, setIndex: 0, startedAt: 0, mimeType: 'video/webm', blob: new Blob([new Uint8Array(1)]), boxes: [] });
    await store.putAnalysis({
      key, sessionId: 's', status: 'done', reason: null,
      metrics: [{ index: 1, bottomT: 1500, kneeDeg: 120, kneeAnkleRatio: 1.3, heelRise: 0, descentMs: 800, skipped: null }],
      findings: [{ index: 1, kind: 'depth', value: 120 }], notes: [], uncertain: [], frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1,
    });
    const onPlay = vi.fn();
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} mediaStore={store} onPlay={onPlay} />);
    expect(await screen.findByRole('region', { name: '자세 분석' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '1번째 다시 보기' }));
    expect(onPlay).toHaveBeenCalledWith(key, 1);
  });
});

describe('SessionDetail 무게', () => {
  it('무게가 있는 세트 줄에 "40kg"을 보인다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(mk('s', '하체', 1000, true, [log({ weightKg: 40 }), log({ setIndex: 1 })]));
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    const rows = await screen.findAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('40kg');
    expect(rows[1]).not.toHaveTextContent('kg');
  });

  it('무게 고치기 → 값 바꾸고 저장하면 세션에 저장되고, 빈칸은 무게를 지운다. 매달리기 세트엔 칸이 없다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(
      mk('s', '하체', 1000, true, [
        log({ weightKg: 40 }),
        log({ setIndex: 1, weightKg: 40 }),
        log({ exercise: 'deadHang', target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 30000, exerciseIndex: 1 }),
      ]),
    );
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '무게 고치기' }));
    expect(screen.getByLabelText('바벨 스쿼트 1세트 무게(kg)')).toHaveValue(40);
    expect(screen.queryByLabelText('매달리기 1세트 무게(kg)')).toBeNull();
    fireEvent.change(screen.getByLabelText('바벨 스쿼트 1세트 무게(kg)'), { target: { value: '45' } });
    fireEvent.change(screen.getByLabelText('바벨 스쿼트 2세트 무게(kg)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '무게 저장' }));
    await screen.findByRole('button', { name: '무게 고치기' });
    const s = (await storage.getSession('s'))!;
    expect(s.sets[0]!.weightKg).toBe(45);
    expect(s.sets[1]).not.toHaveProperty('weightKg');
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('45kg');
  });

  it('무게 칸 이름은 도구를 따르고, 맨몸으로 고른 세트는 칸이 없다(맨몸 하나뿐인 운동·도구 칸 없는 옛 세트는 칸이 있다)', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(
      mk('s', '전신', 1000, true, [
        log({ exercise: 'dumbbellBench', equipment: 'dumbbell', weightKg: 40 }),
        log({ exercise: 'squat', equipment: 'dumbbell', weightKg: 16, exerciseIndex: 1 }),
        log({ exercise: 'squat', equipment: 'bodyweight', exerciseIndex: 2 }),
        log({ exercise: 'lunge', equipment: 'bodyweight', exerciseIndex: 3 }),
        log({ exercise: 'bulgarianSplitSquat', equipment: 'bodyweight', exerciseIndex: 4 }),
        log({ exercise: 'pullup', equipment: 'bodyweight', exerciseIndex: 5 }),
        log({ exercise: 'pushup', exerciseIndex: 6 }),
        log({ exercise: 'squat', exerciseIndex: 7 }), // 옛 스쿼트 세트: 도구 칸·무게 없음(맨몸 해석)
      ]),
    );
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '무게 고치기' }));
    expect(screen.getByLabelText('덤벨 벤치프레스 1세트 덤벨 합계(kg)')).toHaveValue(40);
    expect(screen.getByLabelText('고블릿 스쿼트 1세트 덤벨 무게(kg)')).toHaveValue(16);
    expect(screen.queryByLabelText(/맨몸 스쿼트 1세트/)).not.toBeNull(); // 옛 세트(도구 칸 없음)만
    expect(screen.getAllByLabelText(/맨몸 스쿼트 1세트/)).toHaveLength(1);
    expect(screen.queryByLabelText(/런지 1세트/)).toBeNull();
    expect(screen.queryByLabelText(/불가리안 스플릿 스쿼트 1세트/)).toBeNull();
    expect(screen.getByLabelText('턱걸이 1세트 무게(kg)')).toBeInTheDocument();
    expect(screen.getByLabelText('푸시업 1세트 무게(kg)')).toBeInTheDocument();
    // 옛 스쿼트 세트에 무게를 적을 수 있다
    fireEvent.change(screen.getByLabelText('맨몸 스쿼트 1세트 무게(kg)'), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: '무게 저장' }));
    await screen.findByRole('button', { name: '무게 고치기' });
    const saved = (await storage.getSession('s'))!;
    expect(saved.sets[7]!.weightKg).toBe(60);
    expect(saved.sets[2]).not.toHaveProperty('weightKg');
  });

  it('세트가 모두 맨몸으로 고른 세트면 무게 고치기 버튼이 없다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(mk('s', '맨몸', 1000, true, [log({ equipment: 'bodyweight' }), log({ exercise: 'lunge', equipment: 'bodyweight', exerciseIndex: 1 })]));
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    await screen.findAllByRole('listitem');
    expect(screen.queryByRole('button', { name: '무게 고치기' })).toBeNull();
  });

  it('범위 밖 무게는 저장하지 않고 오류를 보인다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(mk('s', '하체', 1000, true, [log({ weightKg: 40 })]));
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '무게 고치기' }));
    fireEvent.change(screen.getByLabelText('바벨 스쿼트 1세트 무게(kg)'), { target: { value: '12.3' } });
    fireEvent.click(screen.getByRole('button', { name: '무게 저장' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('0.5kg 단위');
    expect((await storage.getSession('s'))!.sets[0]!.weightKg).toBe(40);
  });

  it('취소하면 바꾼 값을 버린다', async () => {
    const storage = createMemoryStorage();
    await storage.saveSession(mk('s', '하체', 1000, true, [log({ weightKg: 40 })]));
    render(<SessionDetail storage={storage} sessionId="s" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '무게 고치기' }));
    fireEvent.change(screen.getByLabelText('바벨 스쿼트 1세트 무게(kg)'), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('40kg');
    expect((await storage.getSession('s'))!.sets[0]!.weightKg).toBe(40);
  });
});

describe('History 든 무게', () => {
  const cellValue = (label: string) => screen.getByText(label).parentElement!.querySelector('.history-volume-value')!;

  it('이번 주(월요일 0시~)·이번 달·연도별로 무게×횟수를 더해 kg으로 보인다', async () => {
    const storage = createMemoryStorage();
    const thu = new Date(2026, 11, 3, 20, 0).getTime();
    const mon = new Date(2026, 10, 30, 9, 0).getTime();
    const lastSun = new Date(2026, 10, 29, 23, 0).getTime();
    const dec1 = new Date(2026, 11, 1, 9, 0).getTime();
    const lastYear = new Date(2025, 5, 1, 9, 0).getTime();
    await storage.saveSession(mk('a', '하체', thu, true, [log({ weightKg: 60, count: 10 }), log({ weightKg: 62.5, count: 8 })]));
    await storage.saveSession(mk('b', '상체', mon, true, [log({ weightKg: 20, count: 10 }), log({ count: 12 })]));
    await storage.saveSession(mk('c', '지난주', lastSun, true, [log({ weightKg: 100, count: 10 })]));
    await storage.saveSession(mk('d', '전신', dec1, true, [log({ weightKg: 10, count: 10 })]));
    await storage.saveSession(mk('e', '작년', lastYear, true, [log({ weightKg: 50, count: 4 })]));
    render(<History storage={storage} onOpen={vi.fn()} now={() => thu + 3600000} />);
    const panel = await screen.findByRole('region', { name: '든 무게' });
    expect(panel).toBeInTheDocument();
    await waitFor(() => expect(cellValue('이번 주')).toHaveTextContent('1,400kg'));
    expect(cellValue('이번 주').querySelector('.num')).toHaveTextContent(/^1,400$/);
    // 11월 30일(월) 세션은 이번 주지만 이번 달(12월)이 아니다
    expect(cellValue('이번 달')).toHaveTextContent('1,200kg');
    const years = [...panel.querySelectorAll('.history-year')].map((li) => li.textContent);
    expect(years).toEqual(['2026년2,400kg', '2025년200kg']);
  });

  it('무게 기록이 없으면 0kg이고 연도 줄은 없다', async () => {
    render(<History storage={createMemoryStorage()} onOpen={vi.fn()} />);
    await screen.findByRole('region', { name: '든 무게' });
    expect(cellValue('이번 주')).toHaveTextContent('0kg');
    expect(cellValue('이번 달')).toHaveTextContent('0kg');
    expect(document.querySelectorAll('.history-year')).toHaveLength(0);
  });
});
