import type { WorkoutSession } from './model';

/**
 * 기간 안 세션의 무게 총량(kg) = 세트마다 weightKg x count의 합.
 * - 기간은 [weekStartMs, weekEndMs)이다. 끝은 포함하지 않는다.
 * - 세션을 기간에 넣을지는 WorkoutSession.startedAt(epoch ms)으로 정한다. 세트의 startT는 프레임 시계라 날짜로 쓸 수 없다.
 * - weightKg가 없거나 0 이하인 세트는 뺀다. 버티기 운동(count 0)은 자연히 0이 된다.
 */
export function weeklyVolumeKg(sessions: WorkoutSession[], weekStartMs: number, weekEndMs: number): number {
  let total = 0;
  for (const s of sessions) {
    if (s.startedAt < weekStartMs || s.startedAt >= weekEndMs) continue;
    for (const set of s.sets) {
      if (set.weightKg !== undefined && set.weightKg > 0) total += set.weightKg * set.count;
    }
  }
  return total;
}
