import type { ExerciseId } from '../exercises/definitions';
import { CATALOG, type ExerciseEntry } from '../exercises/catalog';
import { exerciseLabel } from '../exercises/equipment';
import type { Equipment } from '../form/spec';
import type { Variant } from '../exercises/variant';

const ENTRIES: readonly ExerciseEntry[] = CATALOG;

/**
 * 코치 학습 때 쓴 운동 이름(옛 앱 화면 이름). 학습·평가 데이터와 맞추려고 바꾸지 않는다.
 * 스쿼트 말고는 기본 도구의 exerciseLabel과 같다(core synth.test·앱 coachExerciseName.test가 확인한다).
 * 앱 목록의 도구 없는 기본 이름(apps/app/src/domain/validate.ts EXERCISE_NAMES)과는 따로다(2026-12-11부터 다르다).
 * 실제 코치 입력의 운동 이름은 coachExerciseLabel(= exerciseLabel)이 만든다.
 * 값은 운동 파일의 coach.name(label과 다를 때만, 스쿼트)이고 없으면 label이다. 순서는 CATALOG(순서 A).
 */
export const COACH_EXERCISE_NAMES: Record<ExerciseId, string> = Object.fromEntries(
  ENTRIES.map((e) => [e.id, e.coach.name ?? e.label]),
) as Record<ExerciseId, string>;

/**
 * 요약 label. 도구 붙은 학습 이름(exerciseLabel). 옛 기록의 도구는 resolveEquipment로 구해 넘긴다(스쿼트: 무게 있으면 바벨, 없으면 맨몸).
 * 기본이 아닌 방식이면 방식 이름(인클라인 푸시업·친업)이다.
 */
export function coachExerciseLabel(exercise: ExerciseId, equipment: Equipment, variant?: Variant): string {
  return exerciseLabel(exercise, equipment, variant);
}
