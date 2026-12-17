import { describe, expect, it } from 'vitest';
import type { CheckResult, SetJudgement } from '@wom/core';
import { flagsOf } from '../src/domain/repFlags';

const cr = (p: Partial<CheckResult> & { id: string; tier: CheckResult['tier'] }): CheckResult => ({
  value: null, hit: false, hitIndexes: [], judged: 8, total: 8, skipped: null, ...p,
});
const pushup: SetJudgement = {
  exercise: 'pushup',
  view: 'side',
  checks: [
    cr({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [2, 5] }),
    cr({ id: 'chestFloor', tier: 'judge', hit: false, hitIndexes: [2] }),
    cr({ id: 'lockout', tier: 'guide', hit: true, hitIndexes: [2] }),
    cr({ id: 'mystery', tier: 'judge', hit: true, hitIndexes: [2] }),
  ],
};

describe('flagsOf: 이 반복의 AI 지적 칩', () => {
  it('스쿼트(판정 없음)는 옛 지적을 종류별 한 번씩 낸다', () => {
    const findings = [
      { index: 1, kind: 'heel' as const, value: 1 },
      { index: 1, kind: 'heel' as const, value: 2 },
      { index: 1, kind: 'kneeIn' as const, value: 3 },
    ];
    expect(flagsOf(null, findings, 1, 'squat', undefined, undefined)).toEqual([
      { kind: 'heel', label: '뒤꿈치 들림' },
      { kind: 'kneeIn', label: '무릎 모임' },
    ]);
    expect(flagsOf(null, findings, 3, 'squat', undefined, undefined)).toEqual([]);
  });

  it('스쿼트는 판정이 있어도 옛 지적 쪽을 쓴다', () => {
    const findings = [{ index: 2, kind: 'heel' as const, value: 1 }];
    expect(flagsOf({ ...pushup, exercise: 'squat' }, findings, 2, 'squat', undefined, undefined)).toEqual([{ kind: 'heel', label: '뒤꿈치 들림' }]);
  });

  it('다른 운동은 걸린 판정(judge) 항목만, 그 반복에 걸린 것만 낸다(이름은 설정에서, 없으면 id)', () => {
    expect(flagsOf(pushup, [], 2, 'pushup', undefined, undefined)).toEqual([
      { kind: 'depth', label: '덜 내려감' },
      { kind: 'mystery', label: 'mystery' },
    ]);
    expect(flagsOf(pushup, [], 5, 'pushup', undefined, undefined)).toEqual([{ kind: 'depth', label: '덜 내려감' }]);
    expect(flagsOf(pushup, [], 1, 'pushup', undefined, undefined)).toEqual([]);
  });

  it('운동이 정해지지 않았으면(기록·판정 모두 없음) 옛 지적 쪽이다', () => {
    expect(flagsOf(pushup, [{ index: 1, kind: 'heel' as const, value: 1 }], 1, undefined, undefined, undefined)).toEqual([{ kind: 'heel', label: '뒤꿈치 들림' }]);
  });
});
