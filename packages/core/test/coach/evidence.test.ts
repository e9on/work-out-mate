import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { EVIDENCE, evidenceFor } from '../../src/coach/evidence';

describe('coach evidence', () => {
  test('EVIDENCE matches ml/llm_coach/cases.py EV verbatim', () => {
    const py = readFileSync('../../ml/llm_coach/cases.py', 'utf-8');
    expect(Object.keys(EVIDENCE).length).toBe(15);
    for (const v of Object.values(EVIDENCE)) expect(py).toContain(v);
  });

  test('every conclusion kind has evidence for squat', () => {
    for (const k of ['weightUpWorse', 'fatigue', 'tempo', 'heel', 'biasInfo', 'first', 'camera'] as const) {
      expect(evidenceFor(k, 'squat').length).toBeGreaterThan(0);
    }
  });

  test('squat table', () => {
    expect(evidenceFor('weightUpWorse', 'squat')).toEqual([EVIDENCE.squat_depth]);
    expect(evidenceFor('first', 'squat')).toEqual([EVIDENCE.squat_parallel]);
    expect(evidenceFor('allBetter', 'squat')).toEqual([EVIDENCE.failure]);
    expect(evidenceFor('biasInfo', 'squat')).toEqual([EVIDENCE.bias]);
  });

  test('other exercises', () => {
    expect(evidenceFor('keepGoing', 'pushup')).toEqual([EVIDENCE.pushup_depth]);
    expect(evidenceFor('fatigue', 'pushup')).toEqual([EVIDENCE.pushup_depth, EVIDENCE.failure]);
    expect(evidenceFor('keepGoing', 'pullup')).toEqual([EVIDENCE.pullup_bottom]);
    expect(evidenceFor('keepGoing', 'negative')).toEqual([EVIDENCE.negative]);
    expect(evidenceFor('keepGoing', 'dumbbellBench')).toEqual([EVIDENCE.failure]);
    expect(evidenceFor('keepGoing', 'deadHang')).toEqual([EVIDENCE.failure]);
  });
});
