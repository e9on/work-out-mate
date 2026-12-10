import { UNILATERAL_EXERCISES, type ExerciseId, type Target } from '@wom/core';

/**
 * 세트 이름: "2세트". 한쪽 운동(런지·덤벨 컬·해머 컬)은 setIndex가 하위 세트 번호(왼쪽 짝수, 오른쪽 홀수)라
 * 루틴 세트 번호와 쪽으로 푼다: "2세트 왼쪽".
 */
export function setName(exercise: ExerciseId, setIndex: number): string {
  if (!UNILATERAL_EXERCISES.has(exercise)) return `${setIndex + 1}세트`;
  return `${Math.floor(setIndex / 2) + 1}세트 ${setIndex % 2 === 0 ? '왼쪽' : '오른쪽'}`;
}

/** 세트 목표 표기: "10회" / "30초" */
export function targetText(t: Target): string {
  return t.kind === 'reps' ? `${t.reps}회` : `${t.seconds}초`;
}
