import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Routine, SetLog, WorkoutSession } from '@wom/core';
import { Settings } from '../src/screens/Settings';
import { SessionDetail } from '../src/screens/SessionDetail';
import { Home } from '../src/screens/Home';
import { Placement } from '../src/screens/Placement';
import type { EngineView } from '../src/workout/engine';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { DEFAULT_SETTINGS, type SetVideo, type VideoClip } from '../src/form/types';
import { APP_VERSION, GIT_COMMIT, versionLabel } from '../src/appVersion';

const CONSENT_TEXT = '자세 분석 AI를 개선하는 데 내 운동 데이터(관절 좌표, 영상 구간, 맞음/틀림 정답)를 학습 데이터로 쓰는 데 동의합니다.';

const video = (sessionId: string, exerciseIndex = 0, setIndex = 0): SetVideo => ({
  key: `${sessionId}/${exerciseIndex}/${setIndex}`, sessionId, routineId: 'r', exerciseIndex, setIndex,
  startedAt: 1, mimeType: 'video/webm', blob: new Blob(['x']), boxes: [],
});
const clip = (setKey: string, index: number): VideoClip => ({ key: `${setKey}#${index}`, setKey, index, startedAt: 1, mimeType: 'video/webm', blob: new Blob(['y']) });

describe('Settings 새 디자인', () => {
  it('동의 토글 이름은 짧은 제목이고 동의 문장은 설명으로 연결된다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    const sw = await screen.findByRole('switch', { name: 'AI 개선에 데이터 제공' });
    expect(screen.getByText(CONSENT_TEXT)).toBeInTheDocument();
    expect(sw).toHaveAccessibleDescription(expect.stringContaining(CONSENT_TEXT));
    expect(sw).toHaveAccessibleDescription(expect.stringContaining('데이터는 내가 직접 내보내기 전에는 폰 밖으로 나가지 않습니다.'));
  });

  it('이용 안내(면책 문구)를 모두 보인다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.getByText('이용 안내')).toBeInTheDocument();
    expect(screen.getByText('자세 분석과 코치 말은 운동을 돕는 참고 정보이며 의료 조언이 아닙니다.')).toBeInTheDocument();
    expect(screen.getByText('운동 중 통증이나 어지러움이 있으면 바로 멈춰야 합니다.')).toBeInTheDocument();
  });

  it('맨 아래에 앱 버전을 보인다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.getByText(versionLabel(APP_VERSION, GIT_COMMIT))).toBeInTheDocument();
  });

  it('영상 저장 토글은 switch 역할로 찾을 수 있다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    const sw = await screen.findByRole('switch', { name: '영상 저장' });
    expect(sw).toHaveAttribute('type', 'checkbox');
    expect(sw).not.toBeChecked();
  });

  it('무리 제목과 영상 용량 meter(1GB 기준)를 보인다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.getByText('영상과 자세 분석')).toBeInTheDocument();
    expect(screen.getByText('저장 공간')).toBeInTheDocument();
    const meter = await screen.findByRole('meter');
    expect(meter).toHaveAttribute('max', String(1024 * 1024 * 1024));
  });

  it('용량을 알 수 없으면 meter를 숨긴다', async () => {
    const store = createMemoryMediaStore();
    vi.spyOn(store, 'usageBytes').mockRejectedValue(new Error('x'));
    render(<Settings mediaStore={store} />);
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.queryByRole('meter')).toBeNull();
  });

  it('삭제·확인 버튼은 공통 버튼 모양을 쓰고 대화상자는 아래 시트다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    fireEvent.click(await screen.findByRole('button', { name: '영상 전체 삭제' }));
    const dlg = await screen.findByRole('alertdialog');
    expect(dlg).toHaveClass('sheet');
    expect(dlg.parentElement).toHaveClass('backdrop');
    expect(within(dlg).getByRole('button', { name: '삭제' })).toHaveClass('btn', 'btn-danger');
    expect(within(dlg).getByRole('button', { name: '취소' })).toHaveClass('btn', 'btn-ghost');
  });
});

describe('Settings', () => {
  it('영상 저장을 처음 켜면 동의 화면이 뜨고, 체크 없이 확인해도 videoEnabled true·consent agreed false', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    fireEvent.click(await screen.findByRole('switch', { name: '영상 저장' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText(CONSENT_TEXT)).toBeInTheDocument();
    expect(within(dlg).getByText('데이터는 내가 직접 내보내기 전에는 폰 밖으로 나가지 않습니다.')).toBeInTheDocument();
    expect(within(dlg).getByText('설정에서 언제든 끌 수 있습니다. 끄면 그 뒤 기록은 내보내기에 포함되지 않습니다.')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: '확인' }));
    await waitFor(async () => {
      const s = await store.getSettings();
      expect(s.videoEnabled).toBe(true);
      expect(s.consent).toMatchObject({ agreed: false, version: 'v2' });
    });
  });

  it('동의를 체크하고 확인하면 consent {agreed:true, version:v2}', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    fireEvent.click(await screen.findByRole('switch', { name: '영상 저장' }));
    const dlg = await screen.findByRole('dialog');
    fireEvent.click(within(dlg).getByRole('checkbox'));
    fireEvent.click(within(dlg).getByRole('button', { name: '확인' }));
    await waitFor(async () => expect((await store.getSettings()).consent).toMatchObject({ agreed: true, version: 'v2' }));
    expect((await store.getSettings()).videoEnabled).toBe(true);
  });

  it('동의를 끄면 "이미 내보낸 파일은 지울 수 없습니다" 안내가 보이고 저장된다. 영상 저장을 끄면 videoEnabled false', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ videoEnabled: true, consent: { agreed: true, version: 'v2', at: 1 }, guideSeen: 0 });
    render(<Settings mediaStore={store} />);
    expect(screen.queryByText('이미 내보낸 파일은 지울 수 없습니다.')).toBeNull();
    fireEvent.click(await screen.findByRole('switch', { name: 'AI 개선에 데이터 제공' }));
    expect(await screen.findByText('이미 내보낸 파일은 지울 수 없습니다.')).toBeInTheDocument();
    await waitFor(async () => expect((await store.getSettings()).consent?.agreed).toBe(false));
    fireEvent.click(screen.getByRole('switch', { name: '영상 저장' }));
    await waitFor(async () => expect((await store.getSettings()).videoEnabled).toBe(false));
  });

  it('영상 전체 삭제는 확인 뒤에만 deleteVideo를 부른다(클립 포함)', async () => {
    const store = createMemoryMediaStore();
    await store.putVideo(video('s1'));
    await store.putVideo(video('s2'));
    await store.putClip(clip('s1/0/0', 0));
    const del = vi.spyOn(store, 'deleteVideo');
    render(<Settings mediaStore={store} />);
    fireEvent.click(await screen.findByRole('button', { name: '영상 전체 삭제' }));
    const dlg = await screen.findByRole('alertdialog');
    fireEvent.click(within(dlg).getByRole('button', { name: '취소' }));
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '영상 전체 삭제' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(del).toHaveBeenCalledTimes(2));
    expect(await store.listVideoKeys()).toEqual([]);
    expect(await store.listClips('s1/0/0')).toEqual([]);
  });

  it('영상 용량을 MB 소수 한 자리로 보인다', async () => {
    const store = createMemoryMediaStore();
    vi.spyOn(store, 'usageBytes').mockResolvedValue(Math.round(12.3 * 1024 * 1024));
    render(<Settings mediaStore={store} />);
    const num = await screen.findByText('12.3MB');
    expect(num).toHaveClass('num');
    expect(num.parentElement).toHaveTextContent('영상 용량 12.3MB');
  });

  it('내보내기 버튼은 onExport가 있을 때만 보인다', async () => {
    const store = createMemoryMediaStore();
    const r = render(<Settings mediaStore={store} />);
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.queryByRole('button', { name: '학습 데이터 내보내기' })).toBeNull();
    const onExport = vi.fn();
    r.rerender(<Settings mediaStore={store} onExport={onExport} />);
    fireEvent.click(screen.getByRole('button', { name: '학습 데이터 내보내기' }));
    expect(onExport).toHaveBeenCalled();
  });

  it('내보내기 결과 문구를 화면에 보인다', async () => {
    const store = createMemoryMediaStore();
    const onExport = vi.fn().mockResolvedValue('내보낼 기록이 없습니다');
    render(<Settings mediaStore={store} onExport={onExport} />);
    fireEvent.click(await screen.findByRole('button', { name: '학습 데이터 내보내기' }));
    expect(await screen.findByRole('status')).toHaveTextContent('내보낼 기록이 없습니다');
  });
});

describe('SessionDetail: 이 기록의 영상 삭제', () => {
  it('확인 뒤 그 세션의 영상·클립만 지우고 분석은 남긴다', async () => {
    const storage = createMemoryStorage();
    const log: SetLog = {
      exercise: 'squat', target: { kind: 'reps', reps: 10 }, count: 8, heldMs: 0, negativeDescentMs: [],
      startT: 0, endT: 1, endReason: 'target', exerciseIndex: 0, setIndex: 0, restTakenMs: null,
    };
    const ws: WorkoutSession = { id: 's1', routineId: 'r', routineName: '하체', startedAt: 1, endedAt: 2, completed: true, sets: [log] };
    await storage.saveSession(ws);
    const store = createMemoryMediaStore();
    await store.putVideo(video('s1'));
    await store.putVideo(video('s2'));
    await store.putClip(clip('s1/0/0', 0));
    await store.putClip(clip('s2/0/0', 0));
    await store.putAnalysis({
      key: 's1/0/0', sessionId: 's1', status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [], frames: [],
      model: 'rtmpose-m-halpe26', analyzedAt: 1,
    });
    render(<SessionDetail storage={storage} sessionId="s1" mediaStore={store} onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '이 기록의 영상 삭제' }));
    expect(await store.listVideoKeys()).toEqual(['s1/0/0', 's2/0/0']);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' }));
    await waitFor(async () => expect(await store.listVideoKeys()).toEqual(['s2/0/0']));
    expect(await store.listClips('s1/0/0')).toEqual([]);
    expect(await store.listClips('s2/0/0')).toHaveLength(1);
    expect(await store.getAnalysis('s1/0/0')).not.toBeNull();
  });
});

const ROUTINE: Routine = {
  id: 'r1', name: '루틴', order: 0, createdAt: 0, updatedAt: 0,
  exercises: [
    { exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 },
    { exercise: 'deadHang', sets: 2, target: { kind: 'seconds', seconds: 30 }, restSec: 90 },
  ],
};
const view = (p: Partial<EngineView> = {}): EngineView => ({
  phase: 'set', paused: false, exerciseIndex: 0, setIndex: 0,
  set: { setPhase: 'waitingReady', tracker: {} as never, count: 0, heldMs: 0, waitingForBreak: false, countdownRemainingMs: null },
  rest: null, lastEvents: [], cameraError: null, ended: null, nextWeightKg: null, ...p,
});
const GUIDE = '폰을 몸 바로 옆(측면), 허리 높이에 두시길 바랍니다.';

describe('Placement 스쿼트 촬영 안내', () => {
  it('영상 저장이 켜진 스쿼트에서 안내를 보이고 본 횟수를 1 올린다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, videoEnabled: true });
    render(<Placement view={view()} routine={ROUTINE} mediaStore={store} />);
    expect(await screen.findByText(GUIDE)).toBeInTheDocument();
    expect(screen.getByText('머리부터 발끝까지 여유 있게 나오게 하시길 바랍니다.')).toBeInTheDocument();
    expect(screen.getByText('무릎이 보이는 옷(반바지나 붙는 바지)을 입고, 신발은 평소대로 신으시길 바랍니다.')).toBeInTheDocument();
    expect(screen.getByText('팔은 앞으로 뻗거나 가슴 앞에 모으시길 바랍니다.')).toBeInTheDocument();
    await waitFor(async () => expect((await store.getSettings()).guideSeen).toBe(1));
  });

  it('영상 저장이 꺼져 있거나 3번 봤거나 스쿼트가 아니면 보이지 않는다', async () => {
    const off = createMemoryMediaStore();
    const r1 = render(<Placement view={view()} routine={ROUTINE} mediaStore={off} />);
    await screen.findByText('옆에서 허리 높이에 두시길 바랍니다');
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByText(GUIDE)).toBeNull();
    expect((await off.getSettings()).guideSeen).toBe(0);
    r1.unmount();

    const seen = createMemoryMediaStore();
    await seen.putSettings({ ...DEFAULT_SETTINGS, videoEnabled: true, guideSeen: 3 });
    const r2 = render(<Placement view={view()} routine={ROUTINE} mediaStore={seen} />);
    await screen.findByText('옆에서 허리 높이에 두시길 바랍니다');
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByText(GUIDE)).toBeNull();
    r2.unmount();

    const bar = createMemoryMediaStore();
    await bar.putSettings({ ...DEFAULT_SETTINGS, videoEnabled: true });
    render(<Placement view={view({ exerciseIndex: 1 })} routine={ROUTINE} mediaStore={bar} />);
    await screen.findByText('철봉과 손이 보이게 하시길 바랍니다');
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByText(GUIDE)).toBeNull();
    expect((await bar.getSettings()).guideSeen).toBe(0);
  });

  it('"이 설명 닫기"는 guideSeen을 3으로 하고 안내를 닫는다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, videoEnabled: true });
    render(<Placement view={view()} routine={ROUTINE} mediaStore={store} />);
    await screen.findByText(GUIDE);
    await waitFor(async () => expect((await store.getSettings()).guideSeen).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: '이 설명 닫기' }));
    expect(screen.queryByText(GUIDE)).toBeNull();
    await waitFor(async () => expect((await store.getSettings()).guideSeen).toBe(3));
  });
});

describe('Settings 카메라 배치 안내 다시 보기', () => {
  it('placementHidden이 비어 있으면 버튼이 안 보인다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} />);
    await screen.findByRole('switch', { name: '영상 저장' });
    expect(screen.queryByRole('button', { name: '카메라 배치 안내 다시 보기' })).toBeNull();
  });

  it('설정에서 다시 보기를 누르면 placementHidden이 []가 된다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, placementHidden: ['squat'] });
    render(<Settings mediaStore={store} />);
    fireEvent.click(await screen.findByRole('button', { name: '카메라 배치 안내 다시 보기' }));
    await waitFor(async () => expect((await store.getSettings()).placementHidden).toEqual([]));
    expect(screen.queryByRole('button', { name: '카메라 배치 안내 다시 보기' })).toBeNull();
  });
});

describe('Settings 저장은 바꾼 값만 합친다', () => {
  it('화면을 연 뒤 다른 곳에서 바뀐 설정(guideSeen)을 영상 저장 토글이 덮어쓰지 않는다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ ...DEFAULT_SETTINGS, videoEnabled: true, consent: { agreed: false, version: 'v2', at: 1 }, guideSeen: 0 });
    render(<Settings mediaStore={store} />);
    const sw = await screen.findByRole('switch', { name: '영상 저장' });
    await store.putSettings({ ...(await store.getSettings()), guideSeen: 3 });
    fireEvent.click(sw);
    await waitFor(async () => expect((await store.getSettings()).videoEnabled).toBe(false));
    expect((await store.getSettings()).guideSeen).toBe(3);
  });
});

describe('Settings 코치 모델 줄', () => {
  it('settings_model_missing: 파일이 없으면 정해진 문장 안내, 있으면 준비됨', async () => {
    const store = createMemoryMediaStore();
    const { unmount } = render(<Settings mediaStore={store} coachModelExists={async () => false} />);
    expect(await screen.findByText('없음 — 정해진 문장으로 말합니다')).toBeInTheDocument();
    expect(screen.getByText('코치 모델')).toBeInTheDocument();
    unmount();
    render(<Settings mediaStore={store} coachModelExists={async () => true} />);
    expect(await screen.findByText('준비됨')).toBeInTheDocument();
  });

  it('코치 모델 줄은 누를 수 없는 표시 줄이고 값은 settings-value로 오른쪽에 둔다', async () => {
    const store = createMemoryMediaStore();
    render(<Settings mediaStore={store} coachModelExists={async () => false} />);
    const value = await screen.findByText('없음 — 정해진 문장으로 말합니다');
    expect(value).toHaveClass('settings-value');
    expect(value.closest('.settings-row')).toHaveClass('settings-row-static');
  });

  it('확인에 실패하면 없음으로 보고, 함수가 없으면 줄을 그리지 않는다', async () => {
    const store = createMemoryMediaStore();
    const { unmount } = render(<Settings mediaStore={store} coachModelExists={async () => { throw new Error('x'); }} />);
    expect(await screen.findByText('없음 — 정해진 문장으로 말합니다')).toBeInTheDocument();
    unmount();
    render(<Settings mediaStore={store} />);
    await screen.findByText('영상 저장');
    expect(screen.queryByText('코치 모델')).toBeNull();
  });
});
