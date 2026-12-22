import { describe, expect, test } from 'vitest';
import { coachRoute } from '../../src/coach/route';
import type { ExerciseSummary } from '../../src/coach/types';
import { EXERCISES, type ExerciseId } from '../../src/exercises/definitions';
import { coachUsesLlm, equipmentsOf, inV2CoachScope } from '../../src/exercises/equipment';
import type { Equipment } from '../../src/form/spec';

const summary = (exercise: ExerciseId, equipment: Equipment | undefined, weightKg: number | null): ExerciseSummary => ({
  exercise, label: '', date: '12/11', weightKg, ...(equipment ? { equipment } : {}),
  repsPerSet: [10], heldSec: null, checks: [], unjudged: null,
});

describe('coachRoute — 재학습(lora_v3e) 뒤 LLM·템플릿 갈림길', () => {
  test('알려진 운동·도구는 모두 LLM, 그 운동에 없는 도구는 아니다', () => {
    expect(coachUsesLlm('squat', 'bodyweight')).toBe(true);
    expect(coachUsesLlm('hipThrust', 'barbell')).toBe(true);
    expect(coachUsesLlm('pushup', 'barbell')).toBe(false);
  });

  test('새 이름 대표(고블릿·얼터네이트 덤벨 컬·사이드 플랭크·친업)가 llm', () => {
    expect(coachRoute(summary('squat', 'dumbbell', 16))).toBe('llm');
    expect(coachRoute({ ...summary('dumbbellCurl', 'dumbbell', 20), variant: 'alternating' })).toBe('llm');
    expect(coachRoute(summary('sidePlank', 'bodyweight', null))).toBe('llm');
    expect(coachRoute({ ...summary('pullup', 'bodyweight', null), variant: 'chinup' })).toBe('llm');
    expect(coachRoute({ ...summary('pushup', 'bodyweight', null), variant: 'incline' })).toBe('llm');
  });

  test('모든 운동·도구에서 llm', () => {
    const ids = (Object.keys(EXERCISES) as ExerciseId[]).filter((ex) => ex !== 'oneArmLatPulldown');
    expect(ids).toHaveLength(31);
    for (const ex of ids) {
      expect(coachRoute(summary(ex, undefined, null)), `${ex} 도구 없음`).toBe('llm');
      for (const eq of equipmentsOf(ex)) expect(coachRoute(summary(ex, eq, eq === 'bodyweight' ? null : 20)), `${ex} ${eq}`).toBe('llm');
    }
  });

  test('코치가 아직 배우지 않은 원암 랫풀다운은 template', () => {
    expect(coachRoute(summary('oneArmLatPulldown', 'cable', 20))).toBe('template');
    expect(coachRoute(summary('oneArmLatPulldown', undefined, null))).toBe('template');
  });

  test('그 운동에 없는 도구는 template', () => {
    expect(coachRoute(summary('pushup', 'barbell', 20))).toBe('template');
  });

  test('알 수 없는 운동 id는 예외 없이 template', () => {
    expect(coachRoute(summary('mystery' as ExerciseId, undefined, 10))).toBe('template');
    expect(coachRoute(summary('mystery' as ExerciseId, 'barbell', 10))).toBe('template');
  });
});

describe('inV2CoachScope — 옛 학습 입력 길(계획 2 범위 고정)', () => {
  test('계획 2 범위는 그대로다', () => {
    expect(inV2CoachScope('squat', 'barbell')).toBe(true);
    expect(inV2CoachScope('squat', 'dumbbell')).toBe(false);
    expect(inV2CoachScope('hipThrust', 'barbell')).toBe(false);
    expect(inV2CoachScope('pullup', 'bodyweight', 'chinup')).toBe(false);
  });
});
