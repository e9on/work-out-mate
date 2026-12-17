import { useEffect, useState } from 'react';
import { weeklyVolumeKg, type WorkoutSession } from '@wom/core';
import type { Storage } from '../ports/storage';
import { clockText, durationText, kgText, monthCount, monthRange, monthTitle, streakDays, weekRange, yearlyVolumes } from '../domain/historyStats';

export type HistoryProps = {
  storage: Storage;
  onOpen: (sessionId: string) => void;
  now?: () => number;
};

const pad = (n: number) => String(n).padStart(2, '0');

/** 로컬 시각 기준 "YYYY. M. D. HH:mm". toLocale 계열은 환경마다 달라서 쓰지 않는다. */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function History({ storage, onOpen, now: clock = Date.now }: HistoryProps) {
  const [sessions, setSessions] = useState<WorkoutSession[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    storage.listSessions().then(
      (list) => {
        if (alive) setSessions([...list].sort((a, b) => b.endedAt - a.endedAt));
      },
      () => {
        if (alive) setError('불러오지 못했습니다. 다시 시도해 주시길 바랍니다.');
      },
    );
    return () => {
      alive = false;
    };
  }, [storage]);

  const now = clock();
  const all = sessions ?? [];
  const groups: { title: string; items: WorkoutSession[] }[] = [];
  for (const s of all) {
    const title = monthTitle(s.endedAt, now);
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(s);
    else groups.push({ title, items: [s] });
  }

  return (
    <main className="screen history">
      <h1 className="history-title">기록</h1>
      <div className="history-stats">
        <div className="panel history-stat">
          <b className="num history-stat-num history-stat-accent">{monthCount(all, now)}</b>
          <span className="label">이번 달 운동</span>
        </div>
        <div className="panel history-stat">
          <b className="num history-stat-num">{streakDays(all, now)}</b>
          <span className="label">연속 일수</span>
        </div>
      </div>
      <section className="panel history-volume" aria-labelledby="history-volume-title">
        <h2 id="history-volume-title" className="label history-volume-title">
          든 무게
        </h2>
        <div className="history-volume-cells">
          {(
            [
              ['이번 주', weekRange(now)],
              ['이번 달', monthRange(now)],
            ] as const
          ).map(([label, range]) => (
            <div key={label} className="history-volume-cell">
              <span className="label">{label}</span>
              <b className="history-volume-value">
                <span className="num history-stat-num">{kgText(weeklyVolumeKg(all, ...range))}</span>kg
              </b>
            </div>
          ))}
        </div>
        {all.length > 0 && (
          <ul className="history-years" aria-label="연도별 든 무게">
            {yearlyVolumes(all).map((y) => (
              <li key={y.year} className="history-year">
                <span className="history-year-name">{`${y.year}년`}</span>
                <b className="history-year-value">
                  <span className="num">{kgText(y.kg)}</span>kg
                </b>
              </li>
            ))}
          </ul>
        )}
      </section>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {sessions && sessions.length === 0 && <p className="history-empty">아직 기록이 없습니다</p>}
      {groups.map((g) => (
        <section key={g.title} className="history-group">
          <h2 className="label history-month">{g.title}</h2>
          <ul className="history-list">
            {g.items.map((s) => (
              <li key={s.id}>
                <button type="button" className="list-item history-item" onClick={() => onOpen(s.id)}>
                  <span className="num history-day">{new Date(s.endedAt).getDate()}</span>
                  <span className="history-main">
                    <span className="history-name">{s.routineName}</span>
                    <span className="history-sub">
                      {clockText(s.endedAt)}, {durationText(s.startedAt, s.endedAt)}
                    </span>
                  </span>
                  <span className={s.completed ? 'chip history-chip-done' : 'chip'}>{s.completed ? '완료' : '미완료'}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
