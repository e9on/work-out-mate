import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Routine, SetLog } from '@wom/core';
import { Settings } from '../src/screens/Settings';
import { LlmProbe } from '../src/screens/LlmProbe';
import type { LlmEngine } from '../src/platform/llm';
import { SetTable } from '../src/screens/SetTable';
import { Workout } from '../src/screens/Workout';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { FakePose } from './fakeWorkout';

afterEach(cleanup);

const HANGUL = /[가-힣]/;
/** .num(라틴 글자만 있는 숫자 글꼴) 안에 한글이 있는 요소의 글자 */
const hangulInNum = (root: HTMLElement) => [...root.querySelectorAll('.num')].map((e) => e.textContent ?? '').filter((t) => HANGUL.test(t));

const sec: SetLog = {
  exercise: 'deadHang', target: { kind: 'seconds', seconds: 30 }, count: 0, heldMs: 22_000, negativeDescentMs: [],
  startT: 0, endT: 1, endReason: 'button', exerciseIndex: 0, setIndex: 0, restTakenMs: 30_000,
};

describe('숫자 글꼴(.num)에는 한글을 넣지 않는다', () => {
  it('설정의 영상 용량은 숫자 부분만 .num이다', async () => {
    const store = createMemoryMediaStore();
    vi.spyOn(store, 'usageBytes').mockResolvedValue(Math.round(12.3 * 1024 * 1024));
    const { container } = render(<Settings mediaStore={store} />);
    await screen.findByText('12.3MB');
    expect(hangulInNum(container)).toEqual([]);
  });

  it('세트 기록의 "22초/30초"와 "8/10회"는 숫자만 .num이다', () => {
    const reps: SetLog = { ...sec, exercise: 'squat', target: { kind: 'reps', reps: 10 }, count: 8 };
    const { container } = render(<SetTable sets={[sec, reps]} />);
    expect(hangulInNum(container)).toEqual([]);
    expect([...container.querySelectorAll('.set-row-actual')].map((e) => e.textContent)).toEqual(['22초/30초', '8/10회']);
  });

  it('운동 중 "초"는 .num이 아니다', () => {
    const view = {
      phase: 'set', paused: false, exerciseIndex: 0, setIndex: 0, rest: null, lastEvents: [], cameraError: null, ended: null,
      set: { setPhase: 'active', tracker: {}, count: 0, heldMs: 12_400, waitingForBreak: false, countdownRemainingMs: null },
    } as never;
    const routine: Routine = { id: 'r', name: 'r', order: 0, createdAt: 0, updatedAt: 0, exercises: [{ exercise: 'deadHang', sets: 1, target: { kind: 'seconds', seconds: 30 }, restSec: 60 }] };
    const fn = vi.fn();
    const { container } = render(<Workout view={view} routine={routine} pose={new FakePose()} onPause={fn} onResume={fn} onSkip={fn} onStop={fn} onEndSet={fn} />);
    expect(container.querySelector('.hud-count')?.textContent).toBe('12초');
    expect(hangulInNum(container)).toEqual([]);
  });
  it('LLM 확인의 전체 시간 "초"는 .num 밖에 있다', async () => {
    const engine: LlmEngine = {
      load: vi.fn().mockResolvedValue(undefined),
      generate: vi.fn().mockResolvedValue({ text: '답', timings: { promptTokens: 1, promptMs: 440, genTokens: 1, genMs: 7000, device: 'npu' } }),
      generateRaw: vi.fn(),
      fileExists: vi.fn(),
      unload: vi.fn().mockResolvedValue(undefined),
    };
    const { container } = render(<LlmProbe engine={engine} onBack={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Q4_0 NPU' }));
    await screen.findByText('7.4');
    expect(hangulInNum(container)).toEqual([]);
  });
});
