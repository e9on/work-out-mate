import { describe, expect, it } from 'vitest';
import { formGuideFor, registerBuiltinSpecs, specFor, type CheckResult, type SetJudgement } from '@wom/core';
import { EXERCISE_IDS } from '../src/domain/validate';
import { judgementView, skippedLine } from '../src/domain/judgementView';
import { CHECK_ADVICE, adviceFor } from '../src/domain/checkAdvice';

const cr = (p: Partial<CheckResult> & { id: string; tier: CheckResult['tier'] }): CheckResult => ({
  value: null, hit: false, hitIndexes: [], judged: 8, total: 8, skipped: null, ...p,
});
const j = (exercise: string, checks: CheckResult[]): SetJudgement => ({ exercise, view: 'side', checks });

describe('judgementView', () => {
  it('판정 항목은 걸린 반복마다 한 줄(반복 순), 안내는 걸린 항목만 "N회 중 M회", 참고는 걸렸을 때만', () => {
    const v = judgementView(
      j('pushup', [
        cr({ id: 'depth', tier: 'judge', hit: true, hitIndexes: [5, 2] }),
        cr({ id: 'chestFloor', tier: 'guide' }),
        cr({ id: 'lockout', tier: 'guide', hit: true, hitIndexes: [1, 3, 4] }),
        cr({ id: 'knees', tier: 'info', value: 170 }),
        cr({ id: 'fatigue', tier: 'info', hit: true, value: 1.6 }),
      ]),
    );
    expect(v.judge).toEqual([
      { index: 2, id: 'depth', label: '덜 내려감' },
      { index: 5, id: 'depth', label: '덜 내려감' },
    ]);
    expect(v.guide).toEqual([{ id: 'lockout', label: '덜 폄', hits: 3, judged: 8, setLevel: false }]);
    expect(v.info).toEqual([{ id: 'fatigue', label: '반복 속도 저하' }]);
    expect(v.hold).toBe(false);
  });

  it('반복 번호 없이 걸린 안내(세트 평균)는 setLevel', () => {
    const v = judgementView(j('pushup', [cr({ id: 'descent', tier: 'guide', hit: true, hitIndexes: [] })]));
    expect(v.guide[0]).toMatchObject({ id: 'descent', setLevel: true });
  });

  it('매달리기는 hold, 판정 못 한 판정·안내 항목은 skipped로 모으고 참고 항목은 뺀다', () => {
    const v = judgementView(
      j('deadHang', [
        cr({ id: 'bentElbow', tier: 'guide', judged: 0, skipped: 'lowScore', total: 1 }),
        cr({ id: 'sway', tier: 'guide', judged: 0, skipped: 'lowScore', total: 1 }),
        cr({ id: 'holdTime', tier: 'info', judged: 0, skipped: 'lowScore', total: 1 }),
      ]),
    );
    expect(v.hold).toBe(true);
    expect(v.skipped).toEqual([{ reason: 'lowScore', labels: ['팔 굽힘', '몸 흔들림'] }]);
    expect(skippedLine(v.skipped[0]!)).toBe('팔 굽힘, 몸 흔들림은 관절이 잘 보이지 않아 판정하지 못했습니다');
  });

  it('설정에 없는 항목 id는 id를 이름으로 쓴다', () => {
    const v = judgementView(j('pushup', [cr({ id: 'newThing', tier: 'judge', hit: true, hitIndexes: [1] })]));
    expect(v.judge[0]!.label).toBe('newThing');
  });

  it('받침 없는 이름 뒤에는 "는"', () => {
    expect(skippedLine({ reason: 'notEnoughReps', labels: ['좌우 차이'] })).toBe('좌우 차이는 반복이 적어 판정하지 못했습니다');
  });
});

describe('CHECK_ADVICE', () => {
  it('5개 운동의 판정·안내 항목과 걸릴 수 있는 참고 항목(반복 속도 저하)에 조언 문장이 모두 있다', () => {
    registerBuiltinSpecs();
    for (const ex of ['pushup', 'dumbbellBench', 'pullup', 'negative', 'deadHang']) {
      for (const c of specFor(ex)!.checks) {
        const needs = c.tier !== 'info' || (c.kind !== 'custom' || c.op !== null);
        if (needs) expect(adviceFor(ex, c.id), `${ex}.${c.id}`).toMatch(/시길 바랍니다\.$/);
      }
    }
  });
  it('문장표에 논문 표기(연도·et al.)가 없다', () => {
    const all = Object.values(CHECK_ADVICE).flatMap((m) => Object.values(m)).join(' ');
    expect(all).not.toMatch(/\b(19|20)\d{2}\b|et al/);
  });
  it('5개 운동 밖은 "올바른 자세" 데이터에서 그 항목에 연결된 문장을 쓴다(흔한 실수 → 요령 → 준비 순)', () => {
    expect(adviceFor('lateralRaise', 'height')).toBe('팔을 몸 옆으로 들어 위팔이 바닥과 수평이 될 때까지 올리시길 바랍니다.');
    expect(adviceFor('plank', 'elbowUnder')).toBe('팔꿈치를 어깨 바로 아래에 두고 아래팔과 발끝으로 몸을 받치시길 바랍니다.');
  });
  it('문장표가 있는 5개 운동은 문장표를 먼저 쓴다', () => {
    expect(adviceFor('pushup', 'bodyLine')).toBe(CHECK_ADVICE.pushup!.bodyLine);
  });
  it('스쿼트 외 모든 운동에서, 연결 문장이 있는 판정·안내 항목은 조언이 빠지지 않는다', () => {
    registerBuiltinSpecs();
    let covered = 0;
    for (const ex of EXERCISE_IDS.filter((x) => x !== 'squat')) {
      const g = formGuideFor(ex);
      const linked = new Set(g.sections.flatMap((s) => s.items.flatMap((i) => (i.camera ?? []).map((c) => c.id))));
      for (const c of specFor(ex)?.checks ?? []) {
        if (c.tier === 'info' || !linked.has(c.id)) continue;
        expect(adviceFor(ex, c.id), `${ex}.${c.id}`).toMatch(/(다|오)\.$/);
        covered++;
      }
    }
    expect(covered).toBeGreaterThan(40);
  });
  it('없는 항목은 undefined', () => {
    expect(adviceFor('pushup', 'nope')).toBeUndefined();
    expect(adviceFor('squat', 'depth')).toBeUndefined();
  });
});
