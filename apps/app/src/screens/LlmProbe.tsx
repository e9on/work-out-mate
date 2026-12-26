import { useEffect, useRef, useState } from 'react';
import { COACH_SYSTEM, coachUserMessage, type CoachFacts } from '@wom/core';
import { createLlmEngine, type LlmDevice, type LlmEngine, type LlmTimings } from '../platform/llm';

/**
 * 개발용 LLM 확인 화면: 앱 프로세스(JNI)에서 llama.cpp가 Hexagon NPU로 도는지 잰다.
 * 개발 빌드(import.meta.env.DEV)나 npm run build:probe(.env.probe의 VITE_LLM_PROBE=1)로 만든 빌드에서만 보인다.
 * 모델(1.3~1.4GB)이 둘 동시에 올라가지 않도록, 버튼마다 이전 모델을 unload한 뒤 load하고 화면을 떠날 때도 unload한다.
 */
export const LLM_PROBE_ENABLED = import.meta.env.DEV || import.meta.env.VITE_LLM_PROBE === '1';

const MODEL_DIR = '/sdcard/Android/data/io.github.e9on.sologym/files/models';
export const PROBE_MODELS = {
  Q4_0: `${MODEL_DIR}/kanana-1.5-2.1b-instruct-Q4_0.gguf`,
  Q4_K_M: `${MODEL_DIR}/kanana-1.5-2.1b-instruct-Q4_K_M.gguf`,
  /** 계획 3 재학습 모델(보강 4, 2026-12-16). 코치에 쓸 형식은 Q4_K_M(2026-12-16 S23 측정 뒤 바꿈. Q8_0은 메모리 부족으로 앱이 꺼짐), Q8_0은 비교용 */
  'v3e Q8_0': `${MODEL_DIR}/lora_v3e-Q8_0.gguf`,
  'v3e Q4_K_M': `${MODEL_DIR}/lora_v3e-Q4_K_M.gguf`,
} as const;
type ProbeFormat = keyof typeof PROBE_MODELS;

/** 앱이 실제로 쓰는 코치 지시문(ml/llm_coach/system_prompt.txt와 같다) */
export const PROBE_SYSTEM = COACH_SYSTEM;

/** ml/llm_coach/eval_cases.jsonl 첫 사례(sq_weight_up_worse)와 같은 코치 사실 */
const PROBE_FACTS: CoachFacts = {
  운동: '바벨 스쿼트',
  오늘: { 날짜: '12/03', 무게: '60kg', 세트: '3세트 10·10·8회', '덜 앉은 반복': '28회 중 7회', '평균 내려가는 시간': '1.6초' },
  지난번: { 날짜: '11/26', 무게: '55kg', 세트: '3세트 10·10·10회', '덜 앉은 반복': '30회 중 1회', '평균 내려가는 시간': '1.8초' },
  '좋아진 점': [],
  '나빠진 점': ['덜 앉은 반복이 1회에서 7회로 늘었습니다', '무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다'],
  결론: '아직 무게를 올릴 때가 아닙니다. 다음 운동은 55kg으로 더 깊이 앉는 데 집중하시길 바랍니다',
  근거: ['평행보다 깊게 앉을수록 둔근·내전근이 더 컸습니다', '평행은 엉덩이 관절이 무릎 관절 높이와 같거나 낮은 자세입니다'],
  kind: 'weightUpWorse',
  mustTerms: ['55kg'],
  forbidden: ['60kg을 유지', '무게를 더 올리'],
};

export const PROBE_USER = coachUserMessage(PROBE_FACTS);

/** Kanana 답 끝에 <|eot_id|>가 글자로 새어 나오는 일이 있어 stop에 넣는다 */
const GEN_OPTS = { maxTokens: 400, temperature: 0.3, stop: ['<|eot_id|>'] };

type Result = { label: string; loadMs: number; timings: LlmTimings; text: string };

const tokPerSec = (tokens: number, ms: number) => (ms > 0 ? ((tokens * 1000) / ms).toFixed(1) : '-');

export function LlmProbe({ engine: injected, onBack }: { engine?: LlmEngine; onBack: () => void }) {
  const engine = useRef<LlmEngine | null>(injected ?? null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');

  // 화면을 떠날 때(돌아가기·폰 뒤로 가기로 사라질 때) 모델을 내린다. 네이티브 쪽이 호출을 차례로 처리하므로 실행 중이어도 그 뒤에 내려간다.
  useEffect(
    () => () => {
      engine.current?.unload().catch((e) => console.warn('LLM 모델 내리기 실패', e));
    },
    [],
  );

  const run = async (format: ProbeFormat, device: LlmDevice) => {
    const label = `${format} ${device.toUpperCase()}`;
    engine.current ??= createLlmEngine();
    const e = engine.current;
    setBusy(label);
    setError('');
    setResult(null);
    try {
      // 형식·장치를 바꿀 때 이전 모델을 반드시 먼저 내린다(두 모델이 함께 메모리에 오르지 않게)
      await e.unload();
      const t0 = performance.now();
      await e.load(PROBE_MODELS[format], device);
      const loadMs = performance.now() - t0;
      const { text, timings } = await e.generate(PROBE_SYSTEM, PROBE_USER, GEN_OPTS);
      setResult({ label, loadMs, timings, text });
    } catch (err) {
      setError(`${label} 실패: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy('');
    }
  };

  const buttons: Array<[ProbeFormat, LlmDevice]> = [
    ['Q4_0', 'npu'],
    ['Q4_0', 'cpu'],
    ['Q4_K_M', 'npu'],
    ['Q4_K_M', 'cpu'],
    ['v3e Q8_0', 'npu'],
    ['v3e Q4_K_M', 'npu'],
  ];

  return (
    <main className="screen settings">
      <header className="re-top">
        <button type="button" className="btn btn-ghost re-back" aria-label="뒤로" disabled={busy !== ''} onClick={onBack}>
          ‹
        </button>
        <h1 className="settings-title">LLM 확인(개발용)</h1>
        <span className="re-top-gap" />
      </header>
      <p className="label settings-note">Kanana 2.1B로 코치 답 하나를 만들고 시간을 잽니다. 모델 파일은 {MODEL_DIR}에 있어야 합니다.</p>
      {buttons.map(([format, device]) => (
        <button key={`${format}-${device}`} type="button" className="btn btn-primary" disabled={busy !== ''} onClick={() => void run(format, device)}>
          {format} {device.toUpperCase()}
        </button>
      ))}
      {busy && <p role="status" className="label settings-note">{busy} 실행 중입니다…</p>}
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {result && (
        <section className="panel" aria-label="측정 결과">
          <p className="label settings-group">{result.label} 결과</p>
          <p className="list-item">장치 <span className="num">{result.timings.device}</span></p>
          <p className="list-item">
            모델 불러오기 <span className="num">{Math.round(result.loadMs)} ms</span>
          </p>
          <p className="list-item">
            질문 읽기 <span className="num">{Math.round(result.timings.promptMs)} ms</span> · <span className="num">{result.timings.promptTokens}</span>토큰 ·{' '}
            <span className="num">{tokPerSec(result.timings.promptTokens, result.timings.promptMs)}</span> tok/s
          </p>
          <p className="list-item">
            답 만들기 <span className="num">{Math.round(result.timings.genMs)} ms</span> · <span className="num">{result.timings.genTokens}</span>토큰 ·{' '}
            <span className="num">{tokPerSec(result.timings.genTokens, result.timings.genMs)}</span> tok/s
          </p>
          <p className="list-item">
            전체(질문 읽기+답 만들기) <span className="num">{((result.timings.promptMs + result.timings.genMs) / 1000).toFixed(1)}</span>초
          </p>
          <p className="label settings-group">답 본문</p>
          <p className="list-item">{result.text}</p>
        </section>
      )}
      <button type="button" className="btn btn-ghost" disabled={busy !== ''} onClick={onBack}>
        돌아가기
      </button>
    </main>
  );
}
