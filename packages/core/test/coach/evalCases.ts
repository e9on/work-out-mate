import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CoachFacts } from '../../src/coach/types';

/** 평가 세트(ml/llm_coach/eval_cases.jsonl) 한 줄. */
export type EvalCase = {
  id: string;
  exercise?: string;
  kind?: CoachFacts['kind'];
  input: Omit<CoachFacts, 'kind' | 'mustTerms' | 'forbidden'>;
  must: string[];
  forbidden: string[];
};

const EVAL_CASES_PATH = fileURLToPath(new URL('../../../../ml/llm_coach/eval_cases.jsonl', import.meta.url));

/** 평가 세트 사례 → CoachFacts. 새 평가 세트(core coach-inputs)는 kind가 있다. 없는 옛 사례는 'keepGoing'으로 둔다(검사는 kind를 쓰지 않는다, Ruling 1). */
export function evalCaseToFacts(c: EvalCase): CoachFacts {
  return { ...c.input, mustTerms: c.must, forbidden: c.forbidden, kind: c.kind ?? 'keepGoing' };
}

export function loadEvalCases(): { id: string; facts: CoachFacts }[] {
  return readFileSync(EVAL_CASES_PATH, 'utf-8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as EvalCase)
    .map((c) => ({ id: c.id, facts: evalCaseToFacts(c) }));
}

/**
 * 옛 평가 세트(계획 1의 eval_cases.jsonl) 첫 사례 sq_weight_up_worse. 평가 세트를 core coach-inputs 형식으로 바꾸면서 여기에 고정했다.
 * 앱 LlmProbe 화면의 PROBE_FACTS와 test/fixtures/coach_user_msg_0.txt(파이썬 user_message로 만든 것)가 이 사례다.
 */
export const SQ_WEIGHT_UP_WORSE: CoachFacts = {
  운동: '바벨 스쿼트',
  오늘: { 날짜: '12/03', 무게: '60kg', 세트: '3세트 10·10·8회', '덜 앉은 반복': '28회 중 7회', '평균 내려가는 시간': '1.6초' },
  지난번: { 날짜: '11/26', 무게: '55kg', 세트: '3세트 10·10·10회', '덜 앉은 반복': '30회 중 1회', '평균 내려가는 시간': '1.8초' },
  '좋아진 점': [],
  '나빠진 점': ['덜 앉은 반복이 1회에서 7회로 늘었습니다', '무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다'],
  결론: '아직 무게를 올릴 때가 아닙니다. 다음 운동은 55kg으로 평행 깊이를 먼저 지키십시오',
  근거: ['평행보다 깊게 앉을수록 둔근·내전근이 더 컸습니다', '평행은 엉덩이 관절이 무릎 관절 높이와 같거나 낮은 자세입니다'],
  kind: 'keepGoing',
  mustTerms: ['55kg'],
  forbidden: ['60kg을 유지', '무게를 더 올리'],
};
