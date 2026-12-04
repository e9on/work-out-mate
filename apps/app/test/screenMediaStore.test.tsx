import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ExerciseId, SetJudgement, SetLog, WorkoutSession } from '@wom/core';
import { screenMediaStore } from '../src/form/screenMediaStore';
import { setKey, type SetAnalysis, type SetVideo } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { FormFindings } from '../src/screens/FormFindings';
import { SessionDetail } from '../src/screens/SessionDetail';
import { buildExportRows } from '../src/form/exportData';

afterEach(cleanup);

const SID = 's1';
const T = 100_000;

const log = (exercise: ExerciseId, exerciseIndex: number): SetLog => ({
  exercise,
  target: { kind: 'reps', reps: 5 },
  count: 5,
  heldMs: 0,
  negativeDescentMs: [],
  startT: T,
  endT: T + 60_000,
  endReason: 'button',
  exerciseIndex,
  setIndex: 0,
  restTakenMs: null,
  reps: [],
});

const session: WorkoutSession = {
  id: SID,
  routineId: 'r',
  routineName: '루틴',
  startedAt: T,
  endedAt: T + 90_000,
  completed: true,
  sets: [log('squat', 0), { ...log('pushup', 1), reps: [{ index: 1, startT: T + 1000, bottomT: T + 2000, endT: T + 3000 }] }],
};

const video = (exerciseIndex: number): SetVideo => ({
  key: setKey(SID, exerciseIndex, 0),
  sessionId: SID,
  routineId: 'r',
  exerciseIndex,
  setIndex: 0,
  startedAt: T,
  mimeType: 'video/webm',
  blob: new Blob([new Uint8Array(1)]),
  boxes: [],
});

const analysis = (exerciseIndex: number, exercise?: ExerciseId): SetAnalysis => ({
  key: setKey(SID, exerciseIndex, 0),
  sessionId: SID,
  status: 'done',
  reason: null,
  metrics: [],
  findings: [],
  notes: [],
  uncertain: [],
  frames: [],
  model: 'rtmpose-m-halpe26',
  analyzedAt: 1,
  ...(exercise ? { judgement: { exercise } as unknown as SetJudgement } : {}),
});

async function seed(opts: { videos?: boolean; squatJudgement?: boolean } = {}) {
  const store = createMemoryMediaStore();
  await store.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
  if (opts.videos !== false) {
    await store.putVideo(video(0));
    await store.putVideo(video(1));
  }
  await store.putAnalysis(analysis(0, opts.squatJudgement === false ? undefined : 'squat'));
  await store.putAnalysis(analysis(1, 'pushup'));
  const storage = createMemoryStorage();
  await storage.saveSession(session);
  return { store, storage };
}

describe('screenMediaStore', () => {
  it('화면용 저장소는 스쿼트 분석만, 원래 저장소는 둘 다 돌려준다', async () => {
    const { store, storage } = await seed();
    const screenStore = screenMediaStore(store, storage);
    expect((await screenStore.listAnalyses(SID)).map((a) => a.key)).toEqual([setKey(SID, 0, 0)]);
    expect(await screenStore.getAnalysis(setKey(SID, 1, 0))).toBeNull();
    expect(await screenStore.getAnalysis(setKey(SID, 0, 0))).not.toBeNull();
    expect((await store.listAnalyses(SID)).map((a) => a.key).sort()).toEqual([setKey(SID, 0, 0), setKey(SID, 1, 0)]);
    expect(await screenStore.listVideoKeys()).toEqual([setKey(SID, 0, 0)]);
    expect((await store.listVideoKeys()).length).toBe(2);
  });

  it('judgement가 없는 옛 분석은 스쿼트로 본다', async () => {
    const { store, storage } = await seed({ squatJudgement: false });
    expect((await screenMediaStore(store, storage).listAnalyses(SID)).map((a) => a.key)).toEqual([setKey(SID, 0, 0)]);
  });

  it('삭제는 원래 저장소로 통과해 스쿼트 외 영상도 지운다', async () => {
    const { store, storage } = await seed();
    const screenStore = screenMediaStore(store, storage);
    await screenStore.deleteVideo(setKey(SID, 1, 0));
    await screenStore.deleteClipsOfSet(setKey(SID, 1, 0));
    expect(await store.getVideo(setKey(SID, 1, 0))).toBeNull();
  });

  it('FormFindings: 스쿼트 외 세트가 "자세 지적 없음"이나 "분석 중"으로 나오지 않는다', async () => {
    const { store, storage } = await seed();
    render(<FormFindings store={screenMediaStore(store, storage)} sessionId={SID} session={session} />);
    expect(await screen.findByText('자세 지적 없음')).toBeInTheDocument();
    expect(screen.getAllByText('자세 지적 없음')).toHaveLength(1);
    expect(screen.queryByText(/푸시업/)).toBeNull();
    expect(screen.queryByText(/분석 중…/)).toBeNull();
  });

  it('분석이 아직 없는 스쿼트 외 영상은 "분석 중"으로 보이지 않는다', async () => {
    const { store, storage } = await seed();
    const empty = createMemoryMediaStore();
    await empty.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
    await empty.putVideo(video(1));
    const { container } = render(<FormFindings store={screenMediaStore(empty, storage)} sessionId={SID} session={{ ...session, sets: [log('pushup', 1)] }} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container).toBeEmptyDOMElement();
    expect(store).toBeDefined();
  });

  it('SessionDetail에서도 스쿼트 외 세트가 보이지 않는다', async () => {
    const { store, storage } = await seed();
    render(<SessionDetail storage={storage} sessionId={SID} mediaStore={screenMediaStore(store, storage)} onBack={() => undefined} />);
    expect(await screen.findByText('자세 지적 없음')).toBeInTheDocument();
    expect(screen.getAllByText('자세 지적 없음')).toHaveLength(1);
  });

  it('내보내기는 원래 저장소를 쓰므로 스쿼트 외 분석도 담는다', async () => {
    const { store, storage } = await seed();
    const rows = await buildExportRows({ storage, store, appVersion: 't' });
    expect(rows.map((r) => r.exercise)).toContain('pushup');
  });
});
