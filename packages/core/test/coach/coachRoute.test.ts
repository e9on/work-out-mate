import { describe, expect, test } from 'vitest';
import { coachRoute } from '../../src/coach/route';
import type { ExerciseSummary } from '../../src/coach/types';
import { EXERCISES, type ExerciseId } from '../../src/exercises/definitions';
import { coachUsesLlm, equipmentsOf } from '../../src/exercises/equipment';
import type { Equipment } from '../../src/form/spec';

const summary = (exercise: ExerciseId, equipment: Equipment | undefined, weightKg: number | null): ExerciseSummary => ({
  exercise, label: '', date: '12/11', weightKg, ...(equipment ? { equipment } : {}),
  repsPerSet: [10], heldSec: null, checks: [], unjudged: null,
});

describe('coachRoute — 재학습 전 LLM·템플릿 갈림길', () => {
  test('학습한 운동의 기본 도구만 LLM을 쓴다', () => {
    expect(coachUsesLlm('squat', 'bodyweight')).toBe(true);
    expect(coachUsesLlm('hipThrust', 'barbell')).toBe(false);
  });

  test('도구가 있는 요약: coachUsesLlm이 true면 llm, false면 template', () => {
    expect(coachRoute(summary('squat', 'barbell', 60))).toBe('llm');
    expect(coachRoute(summary('squat', 'bodyweight', null))).toBe('llm');
    expect(coachRoute(summary('squat', 'dumbbell', 16))).toBe('template');
    expect(coachRoute(summary('romanianDeadlift', 'dumbbell', 30))).toBe('template');
    expect(coachRoute(summary('dumbbellBench', 'barbell', 60))).toBe('template');
    expect(coachRoute(summary('dumbbellCurl', 'barbell', 20))).toBe('template');
    expect(coachRoute(summary('dumbbellBench', 'dumbbell', 30))).toBe('llm');
    for (const ex of ['shoulderPress', 'overheadPress', 'overheadTricepsExtension', 'oneArmRow', 'bulgarianSplitSquat', 'hipThrust'] as const) {
      for (const eq of equipmentsOf(ex)) expect(coachRoute(summary(ex, eq, 20)), `${ex} ${eq}`).toBe('template');
    }
  });

  test('도구 칸 없는 옛 요약은 resolveEquipment로 도구를 정한다(스쿼트는 무게로 바벨·맨몸)', () => {
    expect(coachRoute(summary('squat', undefined, 60))).toBe('llm');
    expect(coachRoute(summary('squat', undefined, null))).toBe('llm');
    expect(coachRoute(summary('romanianDeadlift', undefined, 60))).toBe('llm');
    expect(coachRoute(summary('hipThrust', undefined, 60))).toBe('template');
  });

  test('모든 운동·도구에서 coachRoute는 coachUsesLlm과 같다', () => {
    const ids = Object.keys(EXERCISES) as ExerciseId[];
    expect(ids).toHaveLength(31);
    for (const ex of ids) {
      for (const eq of equipmentsOf(ex)) {
        expect(coachRoute(summary(ex, eq, eq === 'bodyweight' ? null : 20)), `${ex} ${eq}`).toBe(coachUsesLlm(ex, eq) ? 'llm' : 'template');
      }
    }
  });

  test('새 운동 8개는 LLM을 쓰지 않는다', () => {
    const NEW: ExerciseId[] = ['invertedRow', 'inclineDumbbellPress', 'preacherCurl', 'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge'];
    for (const ex of NEW) {
      expect(coachRoute(summary(ex, undefined, null)), `${ex} 도구 없음`).toBe('template');
      for (const eq of equipmentsOf(ex)) expect(coachRoute(summary(ex, eq, eq === 'bodyweight' ? null : 20)), `${ex} ${eq}`).toBe('template');
    }
  });

  test('알 수 없는 운동 id는 예외 없이 template', () => {
    expect(coachRoute(summary('mystery' as ExerciseId, undefined, 10))).toBe('template');
    expect(coachRoute(summary('mystery' as ExerciseId, 'barbell', 10))).toBe('template');
  });
});

describe('coachRoute — 방식', () => {
  test('인클라인 푸시업 요약은 template으로 간다', () => {
    expect(coachRoute({ ...summary('pushup', 'bodyweight', null), variant: 'incline' })).toBe('template');
    expect(coachRoute({ ...summary('pullup', 'bodyweight', null), variant: 'chinup' })).toBe('template');
    expect(coachRoute({ ...summary('pushup', 'bodyweight', null), variant: 'standard' })).toBe('llm');
    expect(coachRoute({ ...summary('pullup', 'bodyweight', null), variant: 'overhand' })).toBe('llm');
  });
});
