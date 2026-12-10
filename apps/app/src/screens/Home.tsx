import { useCallback, useEffect, useRef, useState } from 'react';
import { completedCount, recommendNext } from '@wom/core';
import type { Routine, WorkoutSession } from '@wom/core';
import type { Storage } from '../ports/storage';
import { EXERCISE_NAMES } from '../domain/validate';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 기기 시간대 기준 "12월 3일 수요일" */
const dateText = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`;

export type HomeProps = {
  storage: Storage;
  onStart: (routine: Routine) => void;
  /** 인자 없이 부르면 새 루틴 */
  onEdit: (routine?: Routine) => void;
  /** 시작 화면에서 미리 읽은 루틴·기록. 있으면 첫 그림에 쓰고, 그래도 한 번 다시 읽는다 */
  initial?: { routines: Routine[]; sessions: WorkoutSession[] };
};

type HomeData = { routines: Routine[]; sessions: WorkoutSession[] };
const sorted = (d: HomeData): HomeData => ({ routines: [...d.routines].sort((a, b) => a.order - b.order), sessions: d.sessions });

export function Home({ storage, onStart, onEdit, initial }: HomeProps) {
  // 시작 화면에서 읽어 둔 데이터가 있으면 첫 그림부터 쓴다(다시 읽는 동안 빈 화면이 깜빡이지 않게)
  const [data, setData] = useState<HomeData | null>(() => (initial ? sorted(initial) : null));
  const [error, setError] = useState('');
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const [routines, sessions] = await Promise.all([storage.listRoutines(), storage.listSessions()]);
      if (alive.current) setData(sorted({ routines, sessions }));
    } catch {
      if (alive.current) setError('불러오지 못했습니다. 다시 시도하십시오.');
    }
  }, [storage]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  /**
   * 이웃 루틴과 자리를 바꾼 화면 순서대로 order를 0..n-1로 모두 다시 매기고, order가 바뀐 루틴만 저장한 뒤 목록을 다시 읽는다.
   * 전체를 다시 매기므로 order가 겹친 데이터도 바로잡힌다. 처리 중에는 순서 버튼을 막는다.
   */
  const swap = async (i: number, d: -1 | 1) => {
    if (!data || movingRef.current) return;
    const list = [...data.routines];
    const a = list[i];
    const b = list[i + d];
    if (!a || !b) return;
    list[i] = b;
    list[i + d] = a;
    movingRef.current = true;
    setMoving(true);
    try {
      for (const [order, r] of list.entries()) {
        if (r.order !== order) await storage.saveRoutine({ ...r, order });
      }
      setError('');
    } catch {
      setError('순서를 바꾸지 못했습니다. 다시 시도하십시오.');
    }
    await load();
    movingRef.current = false;
    if (alive.current) setMoving(false);
  };

  const recommended = data ? recommendNext(data.routines, data.sessions) : null;
  const names = (r: Routine) => r.exercises.map((e) => EXERCISE_NAMES[e.exercise]).join(', ');

  return (
    <main className="screen home">
      <header className="home-top">
        <p className="label home-date">{dateText(new Date())}</p>
        <h1 className="home-title">오늘도 시작합니다</h1>
      </header>

      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}

      {data && data.routines.length === 0 && (
        <section className="panel home-empty">
          <p className="home-empty-text">루틴을 먼저 만드십시오</p>
          <button type="button" className="btn btn-primary" onClick={() => onEdit()}>
            루틴 만들기
          </button>
        </section>
      )}

      {data && recommended && (
        <section className="panel home-hero" aria-label="오늘의 추천">
          <p className="label home-hero-label">오늘의 추천</p>
          <h2 className="home-hero-title">
            {recommended.name} <span className="num home-hero-count">{completedCount(recommended.id, data.sessions) + 1}</span>번째
          </h2>
          <ul className="home-chips" aria-label="추천 운동">
            {recommended.exercises.map((e, i) => (
              <li key={i} className="chip">
                {EXERCISE_NAMES[e.exercise]} {e.target.kind === 'reps' ? `${e.sets}×${e.target.reps}` : `${e.target.seconds}초`}
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-primary home-start" onClick={() => onStart(recommended)}>
            시작
          </button>
        </section>
      )}

      {data && data.routines.length > 0 && (
        <>
          <div className="home-section">
            <h2 className="label home-section-title">내 루틴</h2>
            <button type="button" className="home-new" onClick={() => onEdit()}>
              + 새 루틴
            </button>
          </div>
          <ul className="home-list" aria-label="루틴 목록">
            {data.routines.map((r, i) => (
              <li key={r.id} className="list-item home-item">
                <button type="button" className="home-item-main" aria-label={`${r.name} 편집`} onClick={() => onEdit(r)}>
                  <span className="home-item-name">{r.name}</span>
                  <span className="home-item-sub">{names(r)}</span>
                </button>
                <div className="home-item-actions">
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`${r.name} 위로`} disabled={moving || i === 0} onClick={() => swap(i, -1)}>
                    위로
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`${r.name} 아래로`} disabled={moving || i === data.routines.length - 1} onClick={() => swap(i, 1)}>
                    아래로
                  </button>
                  <button type="button" className="btn btn-primary home-play" aria-label={`${r.name} 시작`} onClick={() => onStart(r)}>
                    ▶
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
