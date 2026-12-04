import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CoachFacts } from '../../src/coach/types';

/** 평가 세트(ml/llm_coach/eval_cases.jsonl) 한 줄. */
export type EvalCase = {
  id: string;
  input: Omit<CoachFacts, 'kind' | 'mustTerms' | 'forbidden'>;
  must: string[];
  forbidden: string[];
};

const EVAL_CASES_PATH = fileURLToPath(new URL('../../../../ml/llm_coach/eval_cases.jsonl', import.meta.url));

/** 평가 세트 사례 → CoachFacts. 평가 세트에는 kind가 없고 검사는 kind를 쓰지 않으므로 'keepGoing'으로 둔다(Ruling 1). */
export function evalCaseToFacts(c: EvalCase): CoachFacts {
  return { ...c.input, mustTerms: c.must, forbidden: c.forbidden, kind: 'keepGoing' };
}

export function loadEvalCases(): { id: string; facts: CoachFacts }[] {
  return readFileSync(EVAL_CASES_PATH, 'utf-8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as EvalCase)
    .map((c) => ({ id: c.id, facts: evalCaseToFacts(c) }));
}
