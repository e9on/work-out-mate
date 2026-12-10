import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { COACH_SYSTEM, coachUserMessage } from '../../src/coach/prompt';
import type { CoachFacts } from '../../src/coach/types';

const firstCase = JSON.parse((readFileSync('../../ml/llm_coach/eval_cases.jsonl', 'utf-8').split('\n')[0]) ?? '{}');
const facts: CoachFacts = { ...firstCase.input, kind: 'weightUpWorse', mustTerms: firstCase.must, forbidden: firstCase.forbidden };

describe('coach prompt', () => {
  test('COACH_SYSTEM is identical to ml/llm_coach/system_prompt.txt', () => {
    const txt = readFileSync('../../ml/llm_coach/system_prompt.txt', 'utf-8').replace(/\r\n/g, '\n').trimEnd();
    expect(COACH_SYSTEM).toBe(txt);
  });

  test('system prompt forbids citing paper names, authors, years', () => {
    expect(COACH_SYSTEM).toContain('7. 논문 이름, 저자, 연도를 말하지 마십시오.');
  });

  test('system prompt rule 8 forbids other exercises', () => {
    expect(COACH_SYSTEM.endsWith('\n8. 다른 운동 이름이나 그 운동의 자세를 말하지 마십시오.')).toBe(true);
  });

  test('coachUserMessage is byte-identical to python user_message', () => {
    const py = readFileSync('test/fixtures/coach_user_msg_0.txt', 'utf-8');
    expect(coachUserMessage(facts)).toBe(py);
  });

  test('empty arrays and null previous follow python json.dumps layout', () => {
    const m = coachUserMessage({ ...facts, 지난번: null, '나빠진 점': [], 근거: [] });
    expect(m).toContain('"지난번": null');
    expect(m).toContain('"나빠진 점": []');
  });
});
