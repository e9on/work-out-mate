import type { WorkoutSession } from '@wom/core';
import { elapsedClock, summaryStats } from '../domain/summary';

/** 요약 3칸(총 시간, 총 반복, 세트): 완료 화면과 기록 상세 공용 */
export function SessionStats({ session }: { session: WorkoutSession }) {
  const { durationMs, totalReps, setCount } = summaryStats(session);
  const cells: [string, string][] = [
    [elapsedClock(durationMs), '총 시간'],
    [String(totalReps), '총 반복'],
    [String(setCount), '세트'],
  ];
  return (
    <div className="session-stats">
      {cells.map(([value, label]) => (
        <div key={label} role="group" className="session-stat panel">
          <b className="num session-stat-value">{value}</b>
          <span className="label">{label}</span>
        </div>
      ))}
    </div>
  );
}
