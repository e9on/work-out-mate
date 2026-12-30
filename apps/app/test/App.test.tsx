import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App, SPLASH_MAX_WAIT_MS, SPLASH_MIN_MS, type AppProps } from '../src/App';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { makeFakeWorkout } from './fakeWorkout';
import { DEFAULT_SETTINGS } from '../src/form/types';
import { act } from '@testing-library/react';
import { dispatchBack } from '../src/platform/backButton';
import { CameraError } from '../src/ports/pose';
import { setKey, type SetAnalysis, type SetVideo } from '../src/form/types';
import { makeSession, makeSetLog } from './fixtures';
import { addExercise } from './helpers/pickExercise';

/** 시작 화면이 끝나고 홈이 보일 때까지 기다린다 */
const renderApp = async (props: AppProps = {}) => {
  const view = render(<App splashMinMs={0} {...props} />);
  await screen.findByRole('heading', { name: '오늘도 시작합니다' }, { timeout: 3000 });
  return view;
};

describe('App', () => {
  describe('시작 화면', () => {
    it('시작 화면에서 읽은 루틴을 홈에 넘겨, 홈이 다시 읽는 동안에도 빈 화면 없이 바로 보인다', async () => {
      const storage = createMemoryStorage();
      await storage.saveRoutine({ id: 'r', name: '아침루틴', order: 0, createdAt: 1, updatedAt: 1, exercises: [{ exercise: 'squat', sets: 1, target: { kind: 'reps', reps: 5 }, restSec: 0 }] });
      const real = storage.listRoutines.bind(storage);
      let calls = 0;
      storage.listRoutines = () => (++calls === 1 ? real() : new Promise(() => undefined));
      render(<App storage={storage} mediaStore={createMemoryMediaStore()} splashMinMs={0} />);
      await screen.findByRole('heading', { name: '오늘도 시작합니다' });
      expect(screen.getByRole('button', { name: '아침루틴 편집' })).toBeInTheDocument();
    });


    it('켜자마자 시작 화면이 보이고, 데이터를 읽고 600ms가 지나면 홈이 보인다', async () => {
      vi.useFakeTimers();
      try {
        render(<App storage={createMemoryStorage()} mediaStore={createMemoryMediaStore()} />);
        expect(SPLASH_MIN_MS).toBe(600);
        expect(screen.getByText('준비하는 중입니다')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: '오늘도 시작합니다' })).not.toBeInTheDocument();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SPLASH_MIN_MS - 100);
        });
        expect(screen.getByText('준비하는 중입니다')).toBeInTheDocument();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(200);
        });
        expect(screen.queryByText('준비하는 중입니다')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('데이터 읽기가 실패해도 시작 화면을 거쳐 홈으로 넘어간다', async () => {
      vi.useFakeTimers();
      try {
        const storage = createMemoryStorage();
        storage.listRoutines = () => Promise.reject(new Error('읽기 실패'));
        storage.listSessions = () => Promise.reject(new Error('읽기 실패'));
        render(<App storage={storage} mediaStore={createMemoryMediaStore()} />);
        expect(screen.getByText('준비하는 중입니다')).toBeInTheDocument();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SPLASH_MIN_MS - 100);
        });
        expect(screen.getByText('준비하는 중입니다')).toBeInTheDocument();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(200);
        });
        expect(screen.queryByText('준비하는 중입니다')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('읽기가 끝나지 않아도 3초 뒤 홈으로 간다', async () => {
      vi.useFakeTimers();
      try {
        const storage = createMemoryStorage();
        storage.listRoutines = () => new Promise(() => undefined);
        storage.listSessions = () => new Promise(() => undefined);
        render(<App storage={storage} mediaStore={createMemoryMediaStore()} />);
        expect(SPLASH_MAX_WAIT_MS).toBe(3000);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SPLASH_MAX_WAIT_MS - 100);
        });
        expect(screen.getByText('준비하는 중입니다')).toBeInTheDocument();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(200);
        });
        expect(screen.queryByText('준비하는 중입니다')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('홈 제목 "오늘도 시작합니다"가 보인다', async () => {
    await renderApp({ storage: createMemoryStorage() });
    expect(screen.getByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
    await screen.findByText('루틴을 먼저 만드시길 바랍니다');
  });

  it('홈 → 루틴 만들기 → 저장 → 홈 목록에 보인다', async () => {
    await renderApp({ storage: createMemoryStorage() });
    fireEvent.click(await screen.findByRole('button', { name: '루틴 만들기' }));
    fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: '아침 루틴' } });
    addExercise('squat');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByRole('heading', { name: '아침 루틴 1번째' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: '아침 루틴 시작' })).toBeInTheDocument());
  });

  it('시작하면 운동 화면(WorkoutFlow)이 뜨고, 그만하기 → 완료 화면 → 홈으로 돌아온다', async () => {
    const storage = createMemoryStorage();
    const fw = makeFakeWorkout();
    const media = createMemoryMediaStore();
    await media.putSettings({ ...DEFAULT_SETTINGS, firstRunPrompted: true }); // 첫 실행 안내는 따로 시험
    await renderApp({ storage, mediaStore: media, workoutDeps: fw.deps });
    fireEvent.click(await screen.findByRole('button', { name: '루틴 만들기' }));
    fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: '아침 루틴' } });
    addExercise('squat');
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    fireEvent.click(await screen.findByRole('button', { name: '시작' }));
    expect(await screen.findByText(/^바벨 스쿼트 1\/\d+세트$/)).toBeInTheDocument();
    await waitFor(() => expect(fw.pose.videos).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: '그만하기' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '그만하기' }));
    fireEvent.click(await screen.findByRole('button', { name: '홈으로' }));
    expect(await screen.findByRole('heading', { name: '아침 루틴 1번째' })).toBeInTheDocument();
  });

  describe('처음 켤 때 영상 저장 안내', () => {
    it('설정을 한 번도 정하지 않았으면 안내가 뜨고, 확인하면 영상 저장이 켜진다', async () => {
      const media = createMemoryMediaStore();
      await renderApp({ storage: createMemoryStorage(), mediaStore: media });
      const dlg = await screen.findByRole('dialog', { name: '영상 저장 안내' });
      fireEvent.click(within(dlg).getByRole('checkbox'));
      fireEvent.click(within(dlg).getByRole('button', { name: '확인' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: '영상 저장 안내' })).not.toBeInTheDocument());
      const s = await media.getSettings();
      expect(s.videoEnabled).toBe(true);
      expect(s.consent?.agreed).toBe(true);
      expect(s.firstRunPrompted).toBe(true);
    });

    it('영상 없이 쓰기를 고르면 영상 저장은 꺼진 채로 두고, 다시 켜도 안내가 뜨지 않는다', async () => {
      const media = createMemoryMediaStore();
      const first = await renderApp({ storage: createMemoryStorage(), mediaStore: media });
      const dlg = await screen.findByRole('dialog', { name: '영상 저장 안내' });
      // 처음 켤 때 안내 창에는 면책 한 줄이 함께 보인다
      expect(within(dlg).getByText('자세 분석과 코치 말은 운동을 돕는 참고 정보이며 의료 조언이 아닙니다.')).toBeInTheDocument();
      fireEvent.click(within(dlg).getByRole('button', { name: '영상 없이 쓰기' }));
      await waitFor(async () => expect((await media.getSettings()).firstRunPrompted).toBe(true));
      const s = await media.getSettings();
      expect(s.videoEnabled).toBe(false);
      expect(s.consent).toBeNull();
      first.unmount();
      await renderApp({ storage: createMemoryStorage(), mediaStore: media });
      await screen.findByRole('heading', { name: '오늘도 시작합니다' });
      await new Promise((r) => setTimeout(r, 20));
      expect(screen.queryByRole('dialog', { name: '영상 저장 안내' })).not.toBeInTheDocument();
    });

    it('이미 동의 여부를 정한 사용자에게는 안내가 뜨지 않는다', async () => {
      const media = createMemoryMediaStore();
      await media.putSettings({ ...DEFAULT_SETTINGS, videoEnabled: true, consent: { agreed: false, version: 'v2', at: 1 } });
      await renderApp({ storage: createMemoryStorage(), mediaStore: media });
      await screen.findByRole('heading', { name: '오늘도 시작합니다' });
      await new Promise((r) => setTimeout(r, 20));
      expect(screen.queryByRole('dialog', { name: '영상 저장 안내' })).not.toBeInTheDocument();
    });

    it('체크하지 않고 확인하면 영상 저장은 켜고 학습 데이터 동의는 하지 않은 것으로 남긴다', async () => {
      const media = createMemoryMediaStore();
      await renderApp({ storage: createMemoryStorage(), mediaStore: media });
      const dlg = await screen.findByRole('dialog', { name: '영상 저장 안내' });
      fireEvent.click(within(dlg).getByRole('button', { name: '확인' }));
      await waitFor(async () => expect((await media.getSettings()).firstRunPrompted).toBe(true));
      const s = await media.getSettings();
      expect(s.videoEnabled).toBe(true);
      expect(s.consent).toMatchObject({ agreed: false, version: 'v2' });
    });

    it('안내가 떠 있는 동안 다른 곳에서 동의 여부가 정해졌으면 그 설정을 덮어쓰지 않는다', async () => {
      const media = createMemoryMediaStore();
      await renderApp({ storage: createMemoryStorage(), mediaStore: media });
      const dlg = await screen.findByRole('dialog', { name: '영상 저장 안내' });
      const decided = { ...DEFAULT_SETTINGS, videoEnabled: true, consent: { agreed: true, version: 'v2', at: 5 } };
      await media.putSettings(decided);
      fireEvent.click(within(dlg).getByRole('button', { name: '영상 없이 쓰기' }));
      await waitFor(async () => expect((await media.getSettings()).firstRunPrompted).toBe(true));
      expect(await media.getSettings()).toEqual({ ...decided, firstRunPrompted: true });
    });
  });

  describe('아래 탭 바', () => {
    const settledMedia = async () => {
      const media = createMemoryMediaStore();
      await media.putSettings({ ...DEFAULT_SETTINGS, firstRunPrompted: true });
      return media;
    };

    it('홈·기록·설정 화면에 주 메뉴가 있고, 루틴 편집·기록 상세에는 없다', async () => {
      const storage = createMemoryStorage();
      await storage.saveSession({
        id: 's1', routineId: 'r', routineName: '아침 루틴', startedAt: 1, endedAt: 2, completed: true, sets: [],
      } as never);
      await renderApp({ storage, mediaStore: await settledMedia() });
      const nav = () => screen.queryByRole('navigation', { name: '주 메뉴' });
      const current = () => within(nav()!).getByRole('button', { current: 'page' });
      expect(within(nav()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['홈', '자세', '코치', '기록', '설정']);
      expect(current()).toHaveTextContent('홈');
      fireEvent.click(within(nav()!).getByRole('button', { name: '기록' }));
      await screen.findByRole('heading', { name: '기록' });
      expect(current()).toHaveTextContent('기록');
      fireEvent.click(await screen.findByText('아침 루틴'));
      await screen.findByRole('button', { name: '기록으로' });
      expect(nav()).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '기록으로' }));
      fireEvent.click(within(nav()!).getByRole('button', { name: '설정' }));
      await screen.findByRole('heading', { name: '설정' });
      expect(current()).toHaveTextContent('설정');
      fireEvent.click(within(nav()!).getByRole('button', { name: '홈' }));
      fireEvent.click(await screen.findByRole('button', { name: '루틴 만들기' }));
      await screen.findByRole('heading', { name: '새 루틴' });
      expect(nav()).not.toBeInTheDocument();
    });

    it('주 메뉴의 기록을 누르면 기록 화면, 설정을 누르면 설정 화면이 열린다', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settledMedia() });
      const nav = screen.getByRole('navigation', { name: '주 메뉴' });
      fireEvent.click(within(nav).getByRole('button', { name: '기록' }));
      expect(await screen.findByRole('heading', { name: '기록' })).toBeInTheDocument();
      fireEvent.click(within(nav).getByRole('button', { name: '설정' }));
      expect(await screen.findByRole('heading', { name: '설정' })).toBeInTheDocument();
      fireEvent.click(within(nav).getByRole('button', { name: '홈' }));
      expect(await screen.findByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
    });

    it('자세 탭에서 운동을 고르면 그 운동의 자세 화면이 열리고, 뒤로 가면 목록, 한 번 더 가면 홈으로 간다', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settledMedia() });
      const nav = () => screen.getByRole('navigation', { name: '주 메뉴' });
      fireEvent.click(within(nav()).getByRole('button', { name: '자세' }));
      expect(await screen.findByRole('heading', { name: '운동 자세' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^스쿼트$/ }));
      expect(await screen.findByRole('heading', { level: 2, name: '바벨 스쿼트' })).toBeInTheDocument();
      expect(within(nav()).getByRole('button', { current: 'page' })).toHaveTextContent('자세');
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      expect(await screen.findByRole('heading', { name: '운동 자세' })).toBeInTheDocument();
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      expect(await screen.findByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
    });

    it('코치 탭은 대화 화면이고 아직 준비 중이라 입력칸이 꺼져 있다', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settledMedia() });
      fireEvent.click(within(screen.getByRole('navigation', { name: '주 메뉴' })).getByRole('button', { name: '코치' }));
      expect(await screen.findByRole('heading', { name: '코치' })).toBeInTheDocument();
      expect(screen.getByRole('list', { name: '코치 대화' })).toHaveTextContent('컨디션으로 루틴 받기는 준비 중입니다.');
      expect(screen.getByRole('textbox', { name: '코치에게 보낼 말' })).toBeDisabled();
    });

    it('설정에서 오픈소스 라이선스를 열고, 뒤로 가면 설정으로 돌아온다', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settledMedia() });
      fireEvent.click(within(screen.getByRole('navigation', { name: '주 메뉴' })).getByRole('button', { name: '설정' }));
      fireEvent.click(await screen.findByRole('button', { name: '오픈소스 라이선스' }));
      expect(await screen.findByRole('heading', { name: '오픈소스 라이선스' })).toBeInTheDocument();
      expect(await screen.findByText('llama.cpp (ggml)')).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: '주 메뉴' })).not.toBeInTheDocument();
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      expect(await screen.findByRole('heading', { name: '설정' })).toBeInTheDocument();
    });
  });

  describe('폰 뒤로 가기', () => {
    const settled = async () => {
      const media = createMemoryMediaStore();
      await media.putSettings({ ...DEFAULT_SETTINGS, firstRunPrompted: true });
      return media;
    };

    it('설정·기록·루틴 편집에서 뒤로 가면 홈으로 간다', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settled() });
      for (const [button, title] of [['설정', '설정'], ['기록', '기록'], ['루틴 만들기', '새 루틴']] as const) {
        const opener = button === '루틴 만들기' ? await screen.findByRole('button', { name: button }) : within(screen.getByRole('navigation', { name: '주 메뉴' })).getByRole('button', { name: button });
        fireEvent.click(opener);
        await screen.findByRole('heading', { name: title });
        act(() => {
          expect(dispatchBack()).toBe(true);
        });
        await screen.findByRole('heading', { name: '오늘도 시작합니다' });
      }
    });

    it('홈에서는 처리하지 않는다(앱이 기본 동작으로 닫히거나 뒤로 간다)', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settled() });
      await screen.findByRole('heading', { name: '오늘도 시작합니다' });
      expect(dispatchBack()).toBe(false);
    });

    it('대화 상자가 떠 있으면 뒤로 가기는 대화 상자만 닫는다', async () => {
      await renderApp({ storage: createMemoryStorage(), mediaStore: createMemoryMediaStore() });
      await screen.findByRole('dialog', { name: '영상 저장 안내' });
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      await waitFor(() => expect(screen.queryByRole('dialog', { name: '영상 저장 안내' })).not.toBeInTheDocument());
      expect(screen.getByRole('heading', { name: '오늘도 시작합니다' })).toBeInTheDocument();
    });

    it('기록 상세에서 뒤로 가면 기록, 영상 재생에서 뒤로 가면 기록 상세, LLM 확인에서 뒤로 가면 설정으로 간다', async () => {
      const storage = createMemoryStorage();
      const media = await settled();
      const SID = 's1';
      await storage.saveSession(
        makeSession({
          id: SID,
          routineId: 'r',
          routineName: '아침 루틴',
          startedAt: 100_000,
          endedAt: 190_000,
          sets: [makeSetLog({ target: { kind: 'reps', reps: 5 }, count: 5, startT: 100_000, endT: 160_000, endReason: 'button', setIndex: 0 })],
        }),
      );
      await media.putCaptureMeta({ sessionId: SID, videoEnabled: true, consentAgreed: true, consentVersion: '1' });
      const video: SetVideo = { key: setKey(SID, 0, 0), sessionId: SID, routineId: 'r', exerciseIndex: 0, setIndex: 0, startedAt: 100_000, mimeType: 'video/webm', blob: new Blob([new Uint8Array(1)]), boxes: [] };
      await media.putVideo(video);
      const analysis: SetAnalysis = { key: video.key, sessionId: SID, status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [], frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1 };
      await media.putAnalysis(analysis);
      await renderApp({ storage, mediaStore: media });
      const nav = () => within(screen.getByRole('navigation', { name: '주 메뉴' }));
      fireEvent.click(nav().getByRole('button', { name: '기록' }));
      fireEvent.click(await screen.findByText('아침 루틴'));
      fireEvent.click(await screen.findByRole('button', { name: '영상 보기' }));
      await screen.findByRole('button', { name: '뒤로' });
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      await screen.findByRole('button', { name: '기록으로' });
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      await screen.findByRole('heading', { name: '기록' });
      fireEvent.click(nav().getByRole('button', { name: '설정' }));
      fireEvent.click(await screen.findByRole('button', { name: 'LLM 확인(개발용)' }));
      await screen.findByRole('button', { name: '돌아가기' });
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      await screen.findByRole('heading', { name: '설정' });
    });

    it('루틴 편집에서 저장한 새 루틴의 order는 기존 루틴 order의 최댓값 + 1이다', async () => {
      const storage = createMemoryStorage();
      const old = (id: string, order: number) => ({ id, name: id, order, createdAt: 1, updatedAt: 1, exercises: [{ exercise: 'squat' as const, sets: 1, target: { kind: 'reps' as const, reps: 5 }, restSec: 0 }] });
      await storage.saveRoutine(old('a', 2));
      await storage.saveRoutine(old('b', 5));
      await renderApp({ storage, mediaStore: await settled() });
      fireEvent.click(await screen.findByRole('button', { name: '+ 새 루틴' }));
      fireEvent.change(await screen.findByLabelText('루틴 이름'), { target: { value: '새 루틴' } });
      addExercise('squat');
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      await screen.findByRole('heading', { name: '오늘도 시작합니다' });
      const saved = (await storage.listRoutines()).find((r) => r.name === '새 루틴');
      expect(saved?.order).toBe(6);
    });

    it('운동 흐름에 운동 화면이 없을 때(카메라 오류)도 뒤로 가기는 App이 받아 화면을 그대로 둔다', async () => {
      const fw = makeFakeWorkout();
      fw.pose.startError = new CameraError('denied');
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settled(), workoutDeps: fw.deps });
      fireEvent.click(await screen.findByRole('button', { name: '루틴 만들기' }));
      fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: '아침 루틴' } });
      addExercise('squat');
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      fireEvent.click(await screen.findByRole('button', { name: '시작' }));
      await screen.findByText('카메라 권한이 필요합니다');
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      expect(screen.getByText('카메라 권한이 필요합니다')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: '오늘도 시작합니다' })).not.toBeInTheDocument();
    });

    it('운동 중 뒤로 가기는 그만할지 묻고, 한 번 더 누르면 묻는 창만 닫고 운동을 이어 간다', async () => {
      const fw = makeFakeWorkout();
      await renderApp({ storage: createMemoryStorage(), mediaStore: await settled(), workoutDeps: fw.deps });
      fireEvent.click(await screen.findByRole('button', { name: '루틴 만들기' }));
      fireEvent.change(screen.getByLabelText('루틴 이름'), { target: { value: '아침 루틴' } });
      addExercise('squat');
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
      fireEvent.click(await screen.findByRole('button', { name: '시작' }));
      expect(await screen.findByText(/^바벨 스쿼트 1\/\d+세트$/)).toBeInTheDocument();
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      expect(await screen.findByText('운동을 그만하겠습니까? 지금까지 한 세트는 저장됩니다.')).toBeInTheDocument();
      act(() => {
        expect(dispatchBack()).toBe(true);
      });
      await waitFor(() => expect(screen.queryByText('운동을 그만하겠습니까? 지금까지 한 세트는 저장됩니다.')).not.toBeInTheDocument());
      expect(screen.getByText(/^바벨 스쿼트 1\/\d+세트$/)).toBeInTheDocument();
    });
  });
});
