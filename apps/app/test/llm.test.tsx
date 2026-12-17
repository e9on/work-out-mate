import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createLlmEngine, type LlmEngine, type LlmPluginApi } from '../src/platform/llm';
import { Settings } from '../src/screens/Settings';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { LlmProbe, PROBE_MODELS, PROBE_SYSTEM, PROBE_USER } from '../src/screens/LlmProbe';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('createLlmEngine', () => {
  it('플러그인 Llm의 load·generate·unload로 인자를 그대로 넘긴다', async () => {
    const timings = { promptTokens: 10, promptMs: 5, genTokens: 3, genMs: 7, device: 'npu' as const };
    const p: LlmPluginApi = {
      load: vi.fn().mockResolvedValue(undefined),
      generate: vi.fn().mockResolvedValue({ text: '답입니다', timings }),
      generateRaw: vi.fn().mockResolvedValue({ text: '조립 답', timings }),
      fileExists: vi.fn().mockResolvedValue({ exists: true }),
      unload: vi.fn().mockResolvedValue(undefined),
    };
    const e = createLlmEngine(p);
    await e.load('/m.gguf', 'npu');
    const opts = { maxTokens: 5, temperature: 0.3, stop: ['<|eot_id|>'] };
    await expect(e.generate('S', 'U', opts)).resolves.toEqual({ text: '답입니다', timings });
    await e.unload();
    expect(p.load).toHaveBeenCalledWith({ modelPath: '/m.gguf', device: 'npu' });
    expect(p.generate).toHaveBeenCalledWith({ system: 'S', user: 'U', opts });
    expect(p.unload).toHaveBeenCalledTimes(1);
  });

  it('generateRaw는 조립된 문자열을 prompt로 그대로 넘긴다', async () => {
    const timings = { promptTokens: 1, promptMs: 2, genTokens: 3, genMs: 4, device: 'npu' as const };
    const p = { generateRaw: vi.fn().mockResolvedValue({ text: 'R', timings }) } as unknown as LlmPluginApi;
    const opts = { maxTokens: 500, temperature: 0.3, stop: ['<|eot_id|>'] };
    await expect(createLlmEngine(p).generateRaw('<|begin_of_text|>x', opts)).resolves.toEqual({ text: 'R', timings });
    expect(p.generateRaw).toHaveBeenCalledWith({ prompt: '<|begin_of_text|>x', opts });
  });

  it('fileExists는 플러그인의 exists 값을 불리언으로 낸다', async () => {
    const fileExists = vi.fn().mockResolvedValueOnce({ exists: true }).mockResolvedValueOnce({ exists: false });
    const e = createLlmEngine({ fileExists } as unknown as LlmPluginApi);
    await expect(e.fileExists('/x')).resolves.toBe(true);
    await expect(e.fileExists('/y')).resolves.toBe(false);
    expect(fileExists).toHaveBeenCalledWith({ path: '/x' });
  });
});

describe('LlmProbe 문구', () => {
  it('지시문은 ml/llm_coach/system_prompt.txt와 같다', () => {
    const txt = readFileSync(join(repo, 'ml', 'llm_coach', 'system_prompt.txt'), 'utf-8').replace(/\r\n/g, '\n').trimEnd();
    expect(PROBE_SYSTEM).toBe(txt);
  });

  it('입력은 평가 세트 첫 사례를 파이썬 user_message로 만든 것과 같다(결론만 새 말투로 바꿨다)', () => {
    const py = readFileSync(join(repo, 'packages', 'core', 'test', 'fixtures', 'coach_user_msg_0.txt'), 'utf-8');
    // 최종 검토 M11: 픽스처는 동결한 옛 평가 세트 그대로 두고, 시험 화면의 예시 결론만 지금 결론 꼴("~하시길 바랍니다")로 바꿨다
    const oldEnd = '다음 운동은 55kg으로 평행 깊이를 먼저 지키십시오';
    const newEnd = '다음 운동은 55kg으로 더 깊이 앉는 데 집중하시길 바랍니다';
    expect(py).toContain(oldEnd);
    expect(PROBE_USER).toBe(py.replace(oldEnd, newEnd));
    expect(PROBE_USER).not.toContain('십시오"');
  });
});

describe('LlmProbe 화면', () => {
  it('버튼을 누르면 모델을 불러와 답을 만들고 시간과 답 본문을 보여 준다', async () => {
    const engine: LlmEngine = {
      load: vi.fn().mockResolvedValue(undefined),
      generate: vi.fn().mockResolvedValue({
        text: '오늘 바벨 스쿼트 기록을 보면 깊이가 얕아졌습니다.',
        timings: { promptTokens: 626, promptMs: 440, genTokens: 190, genMs: 7000, device: 'npu' },
      }),
      generateRaw: vi.fn(),
      fileExists: vi.fn(),
      unload: vi.fn().mockResolvedValue(undefined),
    };
    render(<LlmProbe engine={engine} onBack={() => undefined} />);
    for (const name of ['Q4_0 NPU', 'Q4_0 CPU', 'Q4_K_M NPU', 'Q4_K_M CPU', 'v3e Q8_0 NPU', 'v3e Q4_K_M NPU']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Q4_K_M NPU' }));
    expect(await screen.findByText('오늘 바벨 스쿼트 기록을 보면 깊이가 얕아졌습니다.')).toBeInTheDocument();
    expect(engine.load).toHaveBeenCalledWith(PROBE_MODELS.Q4_K_M, 'npu');
    expect(engine.generate).toHaveBeenCalledWith(PROBE_SYSTEM, PROBE_USER, expect.objectContaining({ temperature: 0.3 }));
    expect(screen.getByText('440 ms')).toBeInTheDocument();
    expect(screen.getByText('7000 ms')).toBeInTheDocument();
    expect(screen.getByText('7.4')).toBeInTheDocument();
    expect(PROBE_MODELS['v3e Q8_0']).toMatch(/lora_v3e-Q8_0\.gguf$/);
  });

  it('형식·장치를 바꿀 때 이전 모델을 먼저 내리고, 화면을 떠나면 모델을 내린다', async () => {
    const calls: string[] = [];
    const engine: LlmEngine = {
      load: vi.fn(async (path: string, device: string) => void calls.push(`load ${path.endsWith('Q4_0.gguf') ? 'Q4_0' : 'Q4_K_M'} ${device}`)),
      generate: vi.fn(async () => {
        calls.push('generate');
        return { text: '답입니다.', timings: { promptTokens: 1, promptMs: 1, genTokens: 1, genMs: 1, device: 'cpu' as const } };
      }),
      generateRaw: vi.fn(),
      fileExists: vi.fn(),
      unload: vi.fn(async () => void calls.push('unload')),
    };
    const { unmount } = render(<LlmProbe engine={engine} onBack={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Q4_0 NPU' }));
    await screen.findByText('답입니다.');
    fireEvent.click(screen.getByRole('button', { name: 'Q4_K_M CPU' }));
    await waitFor(() => expect(calls.filter((c) => c === 'generate')).toHaveLength(2));
    unmount();
    expect(calls).toEqual(['unload', 'load Q4_0 npu', 'generate', 'unload', 'load Q4_K_M cpu', 'generate', 'unload']);
  });

  it('실패하면 오류를 보여 준다', async () => {
    const engine: LlmEngine = {
      load: vi.fn().mockRejectedValue(new Error('HTP0 장치가 없습니다. 보이는 장치: CPU')),
      generate: vi.fn(),
      generateRaw: vi.fn(),
      fileExists: vi.fn(),
      unload: vi.fn().mockResolvedValue(undefined),
    };
    render(<LlmProbe engine={engine} onBack={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Q4_0 NPU' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Q4_0 NPU 실패: HTP0 장치가 없습니다');
    expect(engine.generate).not.toHaveBeenCalled();
  });

  it('위쪽 뒤로 가기 버튼이 onBack을 부른다', () => {
    const onBack = vi.fn();
    render(<LlmProbe engine={{ load: vi.fn(), generate: vi.fn(), generateRaw: vi.fn(), fileExists: vi.fn(), unload: vi.fn().mockResolvedValue(undefined) }} onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: '뒤로' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('Settings devSlot', () => {
  it('devSlot은 설정 화면(main.screen.settings) 안에 그려진다', async () => {
    const { container } = render(<Settings mediaStore={createMemoryMediaStore()} devSlot={<button type="button">LLM 확인(개발용)</button>} />);
    const btn = await screen.findByRole('button', { name: 'LLM 확인(개발용)' });
    expect(container.querySelector('main.screen.settings')).toContainElement(btn);
  });
});
