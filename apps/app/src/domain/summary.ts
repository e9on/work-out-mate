import type { WorkoutSession } from '@wom/core';

export type SummaryStats = { durationMs: number; totalReps: number; setCount: number };

/** 완료 요약 3칸: 총 시간, 횟수 세트의 반복 합(매달리기 시간은 뺀다), 기록된 세트 수 */
export function summaryStats(session: WorkoutSession): SummaryStats {
  let totalReps = 0;
  for (const s of session.sets) if (s.target.kind === 'reps') totalReps += s.count;
  return { durationMs: session.endedAt - session.startedAt, totalReps, setCount: session.sets.length };
}

/** 총 시간 표기: "m:ss", 1시간이 넘으면 "h:mm:ss" */
export function elapsedClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const ss = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
