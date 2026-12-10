import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { EVIDENCE, EVIDENCE_SOURCES, evidenceFor } from '../../src/coach/evidence';

describe('coach evidence', () => {
  test('EVIDENCE matches ml/llm_coach/cases.py EV verbatim', () => {
    const py = readFileSync('../../ml/llm_coach/cases.py', 'utf-8');
    expect(Object.keys(EVIDENCE).length).toBe(15);
    for (const v of Object.values(EVIDENCE)) expect(py).toContain(v);
  });

  test('EVIDENCE sentences carry no source (no latin letters, no 4-digit year)', () => {
    for (const v of Object.values(EVIDENCE)) {
      expect(v).not.toMatch(/[A-Za-z]/);
      expect(v).not.toMatch(/\d{4}/);
    }
  });

  test('EVIDENCE_SOURCES has the same keys and non-empty values', () => {
    expect(Object.keys(EVIDENCE_SOURCES).sort()).toEqual(Object.keys(EVIDENCE).sort());
    for (const v of Object.values(EVIDENCE_SOURCES)) expect(v.length).toBeGreaterThan(0);
  });

  test('cases.py uses the renamed unjudged key', () => {
    const py = readFileSync('../../ml/llm_coach/cases.py', 'utf-8');
    expect(py).not.toContain('판정한 반복');
    expect(py).toContain('판정 못 한 반복');
  });

  test('every conclusion kind has evidence for squat', () => {
    for (const k of ['camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'fatigue', 'allBetter', 'keepGoing'] as const) {
      expect(evidenceFor(k, 'squat', []).length).toBeGreaterThan(0);
    }
  });
});
