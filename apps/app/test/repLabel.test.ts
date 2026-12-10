import { describe, expect, it } from 'vitest';
import type { RepLabel } from '../src/form/types';
import { withVerdict } from '../src/domain/repLabel';

const at = { sessionId: 's', setKey: 's/0/0', index: 3 };
const old: RepLabel = { key: 's/0/0#3', sessionId: 's', setKey: 's/0/0', index: 3, verdicts: [{ kind: 'heel', agree: true }, { kind: 'kneeIn', agree: false }], manual: ['bounce'], normal: true, note: '메모', updatedAt: 1 };

describe('withVerdict', () => {
  it('이전 라벨이 없으면 새 라벨', () => {
    expect(withVerdict(undefined, at, 'heel', true)).toMatchObject({ key: 's/0/0#3', verdicts: [{ kind: 'heel', agree: true }], manual: [], normal: false, note: '' });
  });
  it('같은 종류는 교체하고 다른 종류의 판정과 manual·normal·note는 보존한다', () => {
    const l = withVerdict(old, at, 'heel', false);
    expect(l.verdicts).toEqual([{ kind: 'kneeIn', agree: false }, { kind: 'heel', agree: false }]);
    expect(l.manual).toEqual(['bounce']);
    expect(l.normal).toBe(true);
    expect(l.note).toBe('메모');
    expect(l.updatedAt).toBeGreaterThan(1);
  });
});

describe('withVerdict: 스쿼트 외 항목 id', () => {
  it('항목 id 문자열(예: 푸시업 lockout)로 판정을 저장하고, 같은 id만 바꾼다', () => {
    const at = { sessionId: 's', setKey: 's/1/0', index: 2 };
    const a = withVerdict(undefined, at, 'lockout', true);
    const b = withVerdict(a, at, 'bodyLine', false);
    const c = withVerdict(b, at, 'lockout', false);
    expect(c.verdicts).toEqual([
      { kind: 'bodyLine', agree: false },
      { kind: 'lockout', agree: false },
    ]);
  });
});
