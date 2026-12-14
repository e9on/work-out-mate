import { describe, expect, test } from 'vitest';
import { COACH_SYSTEM, coachUserMessage } from '../../src/coach/prompt';
import { recheckLines, recheckRow } from '../../src/coach/recheck';
import { evidenceSentences } from '../../src/coach/evidence';
import { listSpecs } from '../../src/form/spec';
import { registerBuiltinSpecs } from '../../src/form/specs';
import { makeInputs, type InputRow } from '../../src/coach/synth';

registerBuiltinSpecs();
const specOf = (id: string) => listSpecs().filter((s) => s.id === id);
const make = (id: string, total = 30): InputRow[] => makeInputs({ specs: specOf(id), dists: {}, seed: 3, total, split: 'train' });
const clone = (r: InputRow): InputRow => JSON.parse(JSON.stringify(r));
const sftLine = (user: string, sys = COACH_SYSTEM) =>
  JSON.stringify({ messages: [{ role: 'system', content: sys }, { role: 'user', content: user }, { role: 'assistant', content: '답' }] });

const squatRow = () => make('squat').find((r) => r.kind !== 'weightDownBetter' && r.facts.근거.length > 0)!;

describe('recheckRow', () => {
  test('fresh_row_keeps', () => {
    const rows = make('squat').filter((r) => !(r.kind === 'weightDownBetter' && r.facts['나빠진 점'].length > 0));
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toEqual([]);
  });

  test('system_mismatch', () => {
    expect(recheckRow(squatRow(), COACH_SYSTEM, COACH_SYSTEM + ' ')).toContain('system');
  });

  test('user_mismatch', () => {
    const r = clone(squatRow());
    r.user += '가';
    expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toContain('user');
  });

  test('label_unknown', () => {
    const r = clone(squatRow());
    r.facts.운동 = '없는 운동';
    r.user = coachUserMessage(r.facts);
    expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toEqual(['label']);
  });

  test('evidence_unknown', () => {
    const r = clone(squatRow());
    r.facts.근거[0] = '없는 문장입니다';
    r.user = coachUserMessage(r.facts);
    expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toEqual(['evidence']);
  });

  test('item_unknown', () => {
    const r = clone(squatRow());
    r.facts.오늘['없는 항목'] = '1회 중 0회';
    r.user = coachUserMessage(r.facts);
    expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toEqual(['item']);
  });

  test('unjudged_keys_are_not_items', () => {
    const r = clone(squatRow());
    r.facts.오늘['판정 못 한 반복'] = '10회 중 1회';
    r.facts.오늘['판정 못 한 세트'] = '2세트 중 1세트';
    r.user = coachUserMessage(r.facts);
    expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toEqual([]);
  });

  test('hold_redo', () => {
    const rows = make('plank', 10);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(recheckRow(r, COACH_SYSTEM, COACH_SYSTEM)).toContain('hold');
  });

  test('weightDown_worse_redo', () => {
    const rows = make('squat', 200).filter((r) => r.kind === 'weightDownBetter');
    expect(rows.length).toBeGreaterThan(0);
    const worse = clone(rows[0]!);
    worse.facts['나빠진 점'] = ['런지 깊이가 나빠졌습니다'];
    worse.user = coachUserMessage(worse.facts);
    expect(recheckRow(worse, COACH_SYSTEM, COACH_SYSTEM)).toContain('weightDownWorse');
    const ok = clone(rows[0]!);
    ok.facts['나빠진 점'] = [];
    ok.user = coachUserMessage(ok.facts);
    expect(recheckRow(ok, COACH_SYSTEM, COACH_SYSTEM)).not.toContain('weightDownWorse');
  });
});

describe('evidenceSentences', () => {
  test('includes_tool_and_common', () => {
    const all = evidenceSentences('romanianDeadlift');
    expect(all).toContain('무게를 다리에 붙여 내리는 것이 기준입니다');
    expect(all).toContain('바를 다리에 붙여 내리는 것이 기준입니다');
    expect(evidenceSentences('romanianDeadlift', 'barbell')).not.toContain('무게를 다리에 붙여 내리는 것이 기준입니다');
  });
});

describe('recheckLines', () => {
  test('script_unmatched', () => {
    const keepRow = squatRow();
    const redoRow = clone(keepRow);
    redoRow.user += '가'; // 입력은 있지만 지금 core와 다름
    redoRow.id = 'x';
    const other = make('squat', 40).find((r) => r.user !== keepRow.user && !('무게' in r.facts.오늘))!;
    const noMatch = sftLine('입력에 없는 사용자 메시지');
    const inputs = [[keepRow, redoRow].map((r) => JSON.stringify(r)).join('\n') + '\n\n{깨진'];
    const res = recheckLines(
      { train: [sftLine(keepRow.user), sftLine(redoRow.user), noMatch, ''].join('\n'), val: sftLine(other.user) },
      inputs, COACH_SYSTEM,
    );
    expect(res.redo.unmatched).toBe(2); // noMatch, other(입력에 없음)
    expect(res.keepTrain).toEqual([sftLine(keepRow.user)]);
    expect(res.keepVal).toEqual([]);
    expect(res.redo.reasons).toEqual({ user: 1 });
    const key = '무게' in redoRow.facts.오늘 ? 'squat/barbell/standard' : 'squat/bodyweight/standard';
    expect(res.redo.counts).toEqual({ [key]: 1 });
    expect(res.skipped).toBe(1);
  });
});
