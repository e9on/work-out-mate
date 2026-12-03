import { registerPlugin } from '@capacitor/core';

export type LlmDevice = 'npu' | 'cpu';
export type LlmTimings = { promptTokens: number; promptMs: number; genTokens: number; genMs: number; device: LlmDevice };
export interface LlmEngine {
  load(modelPath: string, device: LlmDevice): Promise<void>;
  generate(system: string, user: string, opts: { maxTokens: number; temperature: number; stop: string[] }): Promise<{ text: string; timings: LlmTimings }>;
  unload(): Promise<void>;
}

/** 네이티브 플러그인 'Llm'(android/.../llm/LlmPlugin.java)의 모양 */
export interface LlmPluginApi {
  load(args: { modelPath: string; device: LlmDevice }): Promise<void>;
  generate(args: {
    system: string;
    user: string;
    opts: { maxTokens: number; temperature: number; stop: string[] };
  }): Promise<{ text: string; timings: LlmTimings }>;
  unload(): Promise<void>;
}

let plugin: LlmPluginApi | null = null;
const defaultPlugin = () => (plugin ??= registerPlugin<LlmPluginApi>('Llm'));

/** Capacitor 플러그인 'Llm' 래퍼. 안드로이드 앱에서만 동작한다(웹·PC에서는 호출이 실패한다). */
export function createLlmEngine(p: LlmPluginApi = defaultPlugin()): LlmEngine {
  return {
    load: (modelPath, device) => p.load({ modelPath, device }),
    generate: (system, user, opts) => p.generate({ system, user, opts }),
    unload: () => p.unload(),
  };
}
