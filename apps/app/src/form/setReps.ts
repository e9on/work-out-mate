import { holdPseudoRep, type ExerciseSpec, type RepTiming, type SetLog } from '@wom/core';

/**
 * 판정에 쓸 반복 시각. 버티기 운동(매달리기)은 버틴 시간이 있으면 세트 시작부터 버틴 시간(heldMs)만큼을
 * 가짜 반복 하나로 본다(놓은 뒤 0.5초와 일시정지 시간이 빠진 길이라 holdTime = heldMs ÷ 1000).
 * 그 밖에는 기록된 반복을 그대로 쓰고, 반복이 없으면(옛 기록 포함) 빈 배열이다.
 */
export function repsForSet(spec: ExerciseSpec, set: Pick<SetLog, 'reps' | 'heldMs' | 'startT' | 'endT'>): RepTiming[] {
  if (spec.kind === 'hold' && set.heldMs > 0) return [holdPseudoRep(set.startT, set.startT + set.heldMs)];
  return set.reps ?? [];
}
