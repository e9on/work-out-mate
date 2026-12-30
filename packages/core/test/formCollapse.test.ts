import { describe, expect, test } from 'vitest';
import { CATALOG } from '../src/exercises/catalog';
import { variantsOf } from '../src/exercises/variant';
import { specFor } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { collapseOf } from '../src/form/specs/collapse';

registerBuiltinSpecs();

/** 반복별 항목인가(toSummaryCheck의 perRep과 같은 기준). */
const perRep = (c: { kind: string; aggregate?: string }) =>
  c.kind === 'angle' || c.kind === 'contact' || ((c.kind === 'tempo' || c.kind === 'custom') && c.aggregate === 'perRep');

describe('무너짐 분류(collapse)', () => {
  test('모든 운동·도구·방식의 반복별 판정·안내 항목에 분류가 있다', () => {
    const missing: string[] = [];
    for (const e of CATALOG) {
      for (const eq of e.equipment) {
        for (const v of [undefined, ...variantsOf(e.id)]) {
          const spec = specFor(e.id, eq, v);
          if (!spec || spec.kind === 'hold') continue;
          for (const c of spec.checks) {
            if (c.tier !== 'info' && perRep(c as { kind: string; aggregate?: string }) && collapseOf(c.id) === null) missing.push(`${e.id}.${c.id}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test('깊이는 늘어나는 쪽, 위에서 폄은 짧아지는 쪽, 일직선은 정렬', () => {
    expect(collapseOf('depth')).toBe('lengthened');
    expect(collapseOf('lockout')).toBe('shortened');
    expect(collapseOf('bodyLine')).toBe('alignment');
    expect(collapseOf('없는항목')).toBeNull();
  });
});
