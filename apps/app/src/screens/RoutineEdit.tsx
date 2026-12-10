import { BackHandlerOn } from '../platform/backButton';
import { Sheet } from './Sheet';
import { useRef, useState } from 'react';
import { EXERCISES, type ExerciseId, type Routine, type RoutineExercise } from '@wom/core';
import type { Storage } from '../ports/storage';
import { EXERCISE_IDS, EXERCISE_NAMES, newRoutine, validateRoutine } from '../domain/validate';

export type RoutineEditProps = {
  storage: Storage;
  routine?: Routine;
  nextOrder: number;
  onDone: () => void;
  now?: () => number;
  makeId?: () => string;
};

/** 입력 중에는 문자열로 들고 있다가 저장할 때 숫자로 바꾼다. */
type Row = { exercise: ExerciseId; sets: string; value: string; restSec: string; weight: string };

/** 버티기 운동(매달리기·플랭크): 목표는 초, 무게 칸 없음 */
const isHold = (id: ExerciseId) => EXERCISES[id].kind === 'hold';
const defaultValue = (id: ExerciseId) => (isHold(id) ? '30' : '10');
const newRow = (id: ExerciseId): Row => ({ exercise: id, sets: '3', value: defaultValue(id), restSec: '60', weight: '' });

/** 빈칸은 NaN이 되어 검증에서 걸린다. */
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

function toRows(r?: Routine): Row[] {
  return (r?.exercises ?? []).map((e) => ({
    exercise: e.exercise,
    sets: String(e.sets),
    value: String(e.target.kind === 'reps' ? e.target.reps : e.target.seconds),
    restSec: String(e.restSec),
    weight: e.weightKg === undefined ? '' : String(e.weightKg),
  }));
}

export function RoutineEdit({ storage, routine, nextOrder, onDone, now = Date.now, makeId = () => crypto.randomUUID() }: RoutineEditProps) {
  const [name, setName] = useState(routine?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() => toRows(routine));
  const [toAdd, setToAdd] = useState<ExerciseId>('squat');
  const [errors, setErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // 새 루틴 id는 한 번만 만든다(저장을 여러 번 눌러도 같은 id로 덮어쓴다).
  const [id] = useState(() => routine?.id ?? makeId());

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      const a = next[i]!;
      next[i] = next[j]!;
      next[j] = a;
      return next;
    });
  // 끌어서 순서 바꾸기: 손잡이를 누른 채 위아래 운동 칸의 가운데를 지나면 그 자리로 옮긴다.
  // 화면 읽기·키보드는 위로·아래로 버튼을 쓴다(손잡이는 aria-hidden).
  const rowEls = useRef<(HTMLLIElement | null)[]>([]);
  const dragRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const mid = (i: number) => {
    const r = rowEls.current[i]?.getBoundingClientRect();
    return r ? r.top + r.height / 2 : null;
  };
  const dragTo = (y: number) => {
    const from = dragRef.current;
    if (from === null) return;
    let to = from;
    for (;;) {
      const below = mid(to + 1);
      const above = mid(to - 1);
      if (to + 1 < rows.length && below !== null && y > below) to += 1;
      else if (to > 0 && above !== null && y < above) to -= 1;
      else break;
    }
    if (to === from) return;
    setRows((rs) => {
      const next = [...rs];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return next;
    });
    dragRef.current = to;
    setDragging(to);
  };
  const endDrag = () => {
    dragRef.current = null;
    setDragging(null);
  };

  const changeExercise = (i: number, id: ExerciseId) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        // 반복형 ↔ 매달리기로 바뀌면 목표 종류가 달라지므로 기본값으로 되돌린다.
        return isHold(r.exercise) === isHold(id) ? { ...r, exercise: id } : { ...r, exercise: id, value: defaultValue(id) };
      }),
    );

  /** 진행 중 중복 실행을 막고, 실패하면 오류 문구를 보인 뒤 다시 누를 수 있게 한다. */
  const guarded = async (op: () => Promise<void>, failText: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await op();
    } catch {
      setErrors([failText]);
      busyRef.current = false;
      setBusy(false);
      return;
    }
    onDone();
  };

  const save = async () => {
    const base = routine ?? newRoutine(name, nextOrder, now(), id);
    const candidate: Routine = {
      ...base,
      name: name.trim(),
      updatedAt: now(),
      exercises: rows.map((r) => {
        const ex: RoutineExercise = {
          exercise: r.exercise,
          sets: num(r.sets),
          target: isHold(r.exercise) ? { kind: 'seconds', seconds: num(r.value) } : { kind: 'reps', reps: num(r.value) },
          restSec: num(r.restSec),
        };
        // 빈칸·0은 맨몸(저장 안 함). 매달리기는 무게 칸이 없다.
        const w = isHold(r.exercise) || r.weight.trim() === '' ? undefined : Number(r.weight);
        if (w !== undefined && w !== 0) ex.weightKg = w;
        return ex;
      }),
    };
    const errs = validateRoutine(candidate);
    setErrors(errs);
    if (errs.length > 0) return;
    await guarded(async () => {
      await storage.saveRoutine(candidate);
    }, '저장하지 못했습니다. 다시 시도하십시오.');
  };

  const remove = async () => {
    if (!routine) return;
    setConfirming(false);
    await guarded(async () => {
      await storage.deleteRoutine(routine.id);
    }, '삭제하지 못했습니다. 다시 시도하십시오.');
  };

  return (
    <main className="screen routine-edit">
      <header className="re-top">
        <button type="button" className="btn btn-ghost re-back" aria-label="편집 취소" onClick={onDone}>
          ‹
        </button>
        <h1 className="re-title">{routine ? '루틴 편집' : '새 루틴'}</h1>
        {routine ? (
          <button type="button" className="btn btn-ghost re-delete" onClick={() => setConfirming(true)}>
            루틴 삭제
          </button>
        ) : (
          <span className="re-top-gap" />
        )}
      </header>

      <label className="re-field">
        <span className="label">루틴 이름</span>
        <input className="re-input" type="text" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <ol className="re-list">
        {rows.map((r, i) => {
          const n = i + 1;
          const hold = isHold(r.exercise);
          return (
            <li key={i} ref={(el) => (rowEls.current[i] = el)} className={dragging === i ? 'panel re-ex re-ex-dragging' : 'panel re-ex'}>
              <span
                className="re-drag"
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  dragRef.current = i;
                  setDragging(i);
                }}
                onPointerMove={(e) => dragTo(e.clientY)}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              >
                ⠿
              </span>
              <label className="re-field">
                <span className="label">{n}번 운동</span>
                <select className="re-input" value={r.exercise} onChange={(e) => changeExercise(i, e.target.value as ExerciseId)}>
                  {EXERCISE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {EXERCISE_NAMES[id]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="re-steps">
                <label className="re-step">
                  <span className="label">{n}번 세트</span>
                  <input className="re-input num" type="number" step={1} value={r.sets} onChange={(e) => update(i, { sets: e.target.value })} />
                </label>
                <label className="re-step">
                  <span className="label">{hold ? `${n}번 초` : `${n}번 횟수`}</span>
                  <input className="re-input num" type="number" step={1} value={r.value} onChange={(e) => update(i, { value: e.target.value })} />
                </label>
                <label className="re-step">
                  <span className="label">{n}번 쉬는 시간(초)</span>
                  <input className="re-input num" type="number" step={1} value={r.restSec} onChange={(e) => update(i, { restSec: e.target.value })} />
                </label>
                {!hold && (
                  <label className="re-step re-step-weight">
                    <span className="label">{n}번 무게(kg)</span>
                    <input
                      className="re-input num"
                      type="number"
                      inputMode="decimal"
                      step={0.5}
                      min={0}
                      placeholder="맨몸"
                      value={r.weight}
                      onChange={(e) => update(i, { weight: e.target.value })}
                    />
                  </label>
                )}
              </div>
              <div className="re-actions">
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)}>
                  {n}번 위로
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                  {n}번 아래로
                </button>
                <button type="button" className="btn btn-ghost btn-sm re-remove" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                  {n}번 제거
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="re-add">
        <label className="re-field re-add-select">
          <span className="label">추가할 운동</span>
          <select className="re-input" value={toAdd} onChange={(e) => setToAdd(e.target.value as ExerciseId)}>
            {EXERCISE_IDS.map((id) => (
              <option key={id} value={id}>
                {EXERCISE_NAMES[id]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-ghost" onClick={() => setRows((rs) => [...rs, newRow(toAdd)])}>
          운동 추가
        </button>
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="error-list re-errors">
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}

      <button type="button" className="btn btn-primary re-save" disabled={busy} onClick={save}>
        저장
      </button>

      {confirming && <BackHandlerOn onBack={() => setConfirming(false)} />}
      {confirming && (
        <Sheet role="alertdialog" labelledBy="del-title">
          <p id="del-title" className="sheet-title">
            이 루틴을 삭제하겠습니까? 되돌릴 수 없습니다.
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn btn-danger" onClick={remove}>
              삭제
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
              취소
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
