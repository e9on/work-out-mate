import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckResult, ExerciseId, RepItem, SetLog, WorkoutSession } from '@wom/core';
import { setKey, type SetAnalysis, type SetVideo } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { FormFindings } from '../src/screens/FormFindings';

afterEach(cleanup);

const SID = 's1';
const T = 100_000;
const repsOf = (n: number) => Array.from({ length: n }, (_, i) => ({ index: i + 1, startT: T + i * 3000, bottomT: T + i * 3000 + 1500, endT: T + i * 3000 + 2800 }));

const log = (exercise: ExerciseId, exerciseIndex: number, n: number, over: Partial<SetLog> = {}): SetLog => ({
  exercise,
  target: { kind: 'reps', reps: n },
  count: n,
  heldMs: 0,
  negativeDescentMs: [],
  startT: T,
  endT: T + 60_000,
  endReason: 'target',
  exerciseIndex,
  setIndex: 0,
  restTakenMs: null,
  reps: repsOf(n),
  ...over,
});
const session = (sets: SetLog[]): WorkoutSession => ({ id: SID, routineId: 'r', routineName: '루틴', startedAt: T, endedAt: T + 90_000, completed: true, sets });
const video = (exerciseIndex: number): SetVideo => ({
  key: setKey(SID, exerciseIndex, 0), sessionId: SID, routineId: 'r', exerciseIndex, setIndex: 0, startedAt: T,
  mimeType: 'video/webm', blob: new Blob([new Uint8Array(1)]), boxes: [],
});
const cr = (p: Partial<CheckResult> & { id: string; tier: CheckResult['tier'] }): CheckResult => ({
  value: null, hit: false, hitIndexes: [], judged: 8, total: 8, skipped: null, ...p,
});
const items = (n: number, ids: string[]): RepItem[] =>
  Array.from({ length: n }, (_, i) => ({ index: i + 1, bottomT: 0, values: Object.fromEntries(ids.map((id) => [id, 1])), skipped: Object.fromEntries(ids.map((id) => [id, null])) }));
const analysis = (exerciseIndex: number, exercise: string, checks: CheckResult[], n = 8): SetAnalysis => ({
  key: setKey(SID, exerciseIndex, 0), sessionId: SID, status: 'done', reason: null, metrics: [], findings: [], notes: [],
  uncertain: [], frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1, videoStartedAt: T,
  items: items(n, checks.map((c) => c.id)),
  judgement: { exercise, view: 'side', checks },
});

async function setup(analyses: SetAnalysis[], exerciseIndexes: number[]) {
  const store = createMemoryMediaStore();
  await store.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
  for (const i of exerciseIndexes) await store.putVideo(video(i));
  for (const a of analyses) await store.putAnalysis(a);
  return store;
}

const PUSHUP = [
  cr({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [5, 2] }),
  cr({ id: 'chestFloor', tier: 'guide' }),
  cr({ id: 'lockout', tier: 'guide', hit: true, hitIndexes: [1, 3, 4] }),
  cr({ id: 'bodyLine', tier: 'guide', judged: 0, skipped: 'lowScore' }),
  cr({ id: 'knees', tier: 'info', value: 170 }),
  cr({ id: 'fatigue', tier: 'info', hit: true, value: 1.6 }),
];

describe('FormFindings: 스쿼트 외 운동 판정', () => {
  it('문장표가 없는 새 운동(사이드 레터럴 레이즈)은 "올바른 자세" 데이터의 문장을 조언으로 붙인다', async () => {
    const checks = [cr({ id: 'height', tier: 'judge', hit: true, hitIndexes: [3] })];
    const store = await setup([analysis(0, 'lateralRaise', checks)], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([log('lateralRaise', 0, 8)])} />);
    expect(await screen.findByText('팔을 몸 옆으로 들어 위팔이 바닥과 수평이 될 때까지 올리시길 바랍니다.')).toHaveClass('form-advice');
  });

  it('판정 항목은 걸린 반복마다 ⚠ 줄·조언·▶·맞음/틀림, 안내는 "N회 중 M회", 걸린 참고, 판정 못 한 항목 줄', async () => {
    const store = await setup([analysis(0, 'pushup', PUSHUP)], [0]);
    const onPlay = vi.fn();
    render(<FormFindings store={store} sessionId={SID} session={session([log('pushup', 0, 8)])} onPlay={onPlay} />);
    const set = (await screen.findByRole('heading', { name: /푸시업 1세트/ })).parentElement!;
    const lines = within(set).getAllByText(/번째/).map((e) => e.textContent);
    expect(lines).toEqual(['2번째 (0:03)  덜 내려감', '5번째 (0:12)  덜 내려감']);
    expect(within(set).getAllByText('팔꿈치가 직각보다 더 굽을 때까지 가슴을 내리시길 바랍니다.')).toHaveLength(2);
    expect(within(set).getByText('덜 폄: 8회 중 3회')).toBeInTheDocument();
    expect(within(set).getByText('올라올 때 팔을 끝까지 펴시길 바랍니다.')).toBeInTheDocument();
    expect(within(set).getByText('반복 속도 저하')).toBeInTheDocument();
    expect(within(set).queryByText(/무릎 대고 함/)).toBeNull();
    expect(within(set).getByText('몸 일직선은 관절이 잘 보이지 않아 판정하지 못했습니다')).toBeInTheDocument();
    expect(within(set).queryByText('자세 지적 없음')).toBeNull();
    fireEvent.click(within(set).getByRole('button', { name: '2번째 다시 보기' }));
    expect(onPlay).toHaveBeenCalledWith(setKey(SID, 0, 0), 2);
  });

  it('바벨 벤치 조언에는 덤벨이라는 말이 없다', async () => {
    const BENCH = [
      cr({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [2] }),
      cr({ id: 'descent', tier: 'guide', hit: true, hitIndexes: [1, 3] }),
      cr({ id: 'lockout', tier: 'guide', hit: true, hitIndexes: [4] }),
    ];
    const store = await setup([analysis(0, 'dumbbellBench', BENCH)], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([log('dumbbellBench', 0, 8, { equipment: 'barbell', weightKg: 60 })])} />);
    const set = (await screen.findByRole('heading', { name: /바벨 벤치프레스 1세트/ })).parentElement!;
    expect(within(set).getByText('팔꿈치가 직각보다 더 굽을 때까지 바를 내리시길 바랍니다.')).toBeInTheDocument();
    expect(within(set).getByText('1초 이상 걸려 바를 천천히 내리시길 바랍니다.')).toBeInTheDocument();
    expect(set.textContent).not.toMatch(/덤벨/);
  });

  it('덤벨 벤치 조언은 그대로 덤벨로 말한다', async () => {
    const store = await setup([analysis(0, 'dumbbellBench', [cr({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [2] })])], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([log('dumbbellBench', 0, 8, { equipment: 'dumbbell', weightKg: 20 })])} />);
    const set = (await screen.findByRole('heading', { name: /덤벨 벤치프레스 1세트/ })).parentElement!;
    expect(within(set).getByText('팔꿈치가 직각보다 더 굽을 때까지 덤벨을 내리시길 바랍니다.')).toBeInTheDocument();
  });

  it('맞음을 누르면 항목 id로 라벨을 저장한다', async () => {
    const store = await setup([analysis(0, 'pushup', PUSHUP)], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([log('pushup', 0, 8)])} />);
    const row = (await screen.findByText((_, el) => el?.classList.contains('form-finding-line') === true && el.textContent === '2번째 (0:03)  덜 내려감')).closest('.form-finding')!;
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: '맞음' }));
    await waitFor(async () => expect((await store.listLabels(SID))[0]?.verdicts).toEqual([{ kind: 'depth', agree: true }]));
    expect(within(row as HTMLElement).getByRole('button', { name: '맞음' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('걸린 판정·안내가 없으면 "자세 지적 없음"', async () => {
    const store = await setup([analysis(0, 'pullup', [cr({ id: 'hangExtension', tier: 'judge' }), cr({ id: 'symmetry', tier: 'guide' })])], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([log('pullup', 0, 8)])} />);
    const set = (await screen.findByRole('heading', { name: /턱걸이 1세트/ })).parentElement!;
    expect(within(set).getByText('자세 지적 없음')).toBeInTheDocument();
  });

  it('매달리기: 제목은 버틴 초, 안내 줄은 반복 수 없이 이름만', async () => {
    const hang = log('deadHang', 0, 0, { target: { kind: 'seconds', seconds: 30 }, heldMs: 31_400, reps: [] });
    const store = await setup([analysis(0, 'deadHang', [cr({ id: 'sway', tier: 'guide', hit: true, hitIndexes: [1], judged: 1, total: 1 }), cr({ id: 'holdTime', tier: 'info', value: 31 })], 1)], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([hang])} />);
    const title = await screen.findByRole('heading', { name: /매달리기 1세트/ });
    expect(title.textContent).toContain('31초');
    expect(title.textContent).not.toContain('회');
    const set = title.parentElement!;
    expect(within(set).getByText('몸 흔들림')).toBeInTheDocument();
    expect(within(set).getByText('배에 힘을 주어 몸이 흔들리지 않게 하시길 바랍니다.')).toBeInTheDocument();
  });

  it('요약 판에 판정 항목을 "운동 이름 + 항목"으로 합치고 보기는 그 세트의 첫 걸린 반복을 연다', async () => {
    const store = await setup([analysis(0, 'pushup', PUSHUP)], [0]);
    const onPlay = vi.fn();
    render(<FormFindings store={store} sessionId={SID} session={session([log('pushup', 0, 8)])} onPlay={onPlay} />);
    const head = await screen.findByText((_, el) => el?.classList.contains('form-summary-head') === true && el.textContent === '푸시업 덜 내려감 2회');
    expect(head).toBeInTheDocument();
    expect(screen.getByText('나머지 6회는 좋았습니다')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '푸시업 덜 내려감 보기' }));
    expect(onPlay).toHaveBeenCalledWith(setKey(SID, 0, 0), 2);
  });

  it('영상이 아직 분석 전인 푸시업 세트는 "분석 중…"으로 보인다', async () => {
    const store = await setup([], [0]);
    render(<FormFindings store={store} sessionId={SID} session={session([log('pushup', 0, 8)])} />);
    const set = (await screen.findByRole('heading', { name: /푸시업 1세트/ })).parentElement!;
    expect(within(set).getByText('분석 중…')).toBeInTheDocument();
  });
});
