import { describe, expect, it } from 'vitest';
import { setKey, type SetAnalysis } from '../src/form/types';
import { summarizeFindings } from '../src/domain/findingSummary';

const a = (set: number, over: Partial<SetAnalysis>): SetAnalysis => ({
  key: setKey('s', 0, set),
  sessionId: 's',
  status: 'done',
  reason: null,
  metrics: [],
  findings: [],
  notes: [],
  uncertain: [],
  frames: [],
  model: 'rtmpose-m-halpe26',
  analyzedAt: 1,
  ...over,
});
const f = (index: number, kind: 'heel' | 'kneeIn' = 'heel') => ({ index, kind, value: 1 });
/** 키의 마지막 숫자 + 1 = 세트 번호 */
const keyToSet = (k: string) => Number(k.split('/').pop()) + 1;

describe('summarizeFindings', () => {
  it('heel 3개(2세트 2개, 3세트 1개)는 count 3, topSet 2, 설명은 가장 많았습니다', () => {
    const rows = summarizeFindings([a(1, { findings: [f(1), f(2)] }), a(2, { findings: [f(1)] })], keyToSet);
    expect(rows).toEqual([{ label: '뒤꿈치 들림', kinds: ['heel'], count: 3, topSet: 2, topKey: setKey('s', 0, 1), setsWithAny: 2 }]);
  });

  it('한 세트에만 있으면 세트에서 나왔습니다', () => {
    const rows = summarizeFindings([a(0, { findings: [f(1)] }), a(1, {})], keyToSet);
    expect(rows).toEqual([{ label: '뒤꿈치 들림', kinds: ['heel'], count: 1, topSet: 1, topKey: setKey('s', 0, 0), setsWithAny: 1 }]);
  });

  it('shallow note의 count를 깊이 부족으로 센다', () => {
    const rows = summarizeFindings([a(0, { notes: [{ kind: 'shallow', count: 4, total: 12 }] }), a(1, { notes: [{ kind: 'shallow', count: 0, total: 12 }] })], keyToSet);
    expect(rows).toEqual([{ label: '깊이 부족', kinds: ['shallow'], count: 4, topSet: 1, topKey: setKey('s', 0, 0), setsWithAny: 1 }]);
  });

  it('squatBias와 fastDescent는 요약에 없다', () => {
    const rows = summarizeFindings(
      [a(0, { notes: [{ kind: 'squatBias', bias: 'hip', medianDeg: 12, n: 5 }, { kind: 'fastDescent', avgDescentMs: 900 }] })],
      keyToSet,
    );
    expect(rows).toEqual([]);
  });

  it('운동 순서가 다른 같은 세트 번호는 합치지 않는다', () => {
    const b = (e: number, set: number, over: Partial<SetAnalysis>) => ({ ...a(set, over), key: setKey('s', e, set) });
    const rows = summarizeFindings([b(0, 1, { findings: [f(1)] }), b(1, 1, { findings: [f(1), f(2)] })], keyToSet);
    expect(rows).toEqual([{ label: '뒤꿈치 들림', kinds: ['heel'], count: 3, topSet: 2, topKey: setKey('s', 1, 1), setsWithAny: 2 }]);
  });

  it('분석이 없으면 []', () => {
    expect(summarizeFindings([], keyToSet)).toEqual([]);
  });

  it('count 내림차순, 같으면 label 순', () => {
    const rows = summarizeFindings([a(0, { findings: [f(1, 'kneeIn'), f(2, 'heel')], notes: [{ kind: 'shallow', count: 3, total: 5 }] })], keyToSet);
    expect(rows.map((r) => r.count)).toEqual([3, 1, 1]);
    expect(rows[0]!.label).toBe('깊이 부족');
    expect(rows[1]!.label.localeCompare(rows[2]!.label, 'ko')).toBeLessThan(0);
  });
});
