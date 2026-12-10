import { describe, expect, test } from 'vitest';
import { EVIDENCE, EVIDENCE_SOURCES, evidenceFor } from '../../src/coach/evidence';

describe('coach evidence', () => {
  // 옛 원본 ml/llm_coach/cases.py는 평가 세트를 core coach-inputs가 만들게 되면서 지웠다. 이제 이 파일이 원본이다.
  test('EVIDENCE has the 15 general sentences', () => {
    expect(Object.keys(EVIDENCE).length).toBe(15);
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

  test('every conclusion kind has evidence for squat', () => {
    for (const k of ['camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'fatigue', 'allBetter', 'keepGoing'] as const) {
      expect(evidenceFor(k, 'squat', []).length).toBeGreaterThan(0);
    }
  });
});
