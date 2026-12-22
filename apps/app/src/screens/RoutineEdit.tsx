import { ConfirmDialog } from './ConfirmDialog';
import { FormGuide } from './FormGuide';
import { ExercisePicker } from './ExercisePicker';
import { ExerciseThumb } from './ExerciseThumb';
import { useEffect, useRef, useState } from 'react';
import type { Equipment, ExerciseId, Routine, Variant } from '@wom/core';
import type { Storage } from '../ports/storage';
import { changeEquipment, changeExercise, isHold, moveRow, newRow, rowsToExercises, setRowWeight, showsWeight, stepRowWeight, toRows, toolsOf, variantsFor, weightLabel, withSets, type Row } from '../domain/routineRows';
import { EXERCISE_NAMES, newRoutine, validateRoutine } from '../domain/validate';
import { retryText } from '../domain/messages';

export type RoutineEditProps = {
  storage: Storage;
  routine?: Routine;
  onDone: () => void;
  now?: () => number;
  makeId?: () => string;
};

/** 도구 선택칸에 보이는 이름 */
const EQUIPMENT_NAMES: Record<Equipment, string> = { barbell: '바벨', dumbbell: '덤벨', bodyweight: '맨몸', cable: '케이블' };

/** 방식 선택칸에 보이는 이름 */
const VARIANT_NAMES: Record<Variant, string> = { standard: '기본', incline: '인클라인', overhand: '오버그립', chinup: '친업', alternating: '번갈아' };

export function RoutineEdit({ storage, routine, onDone, now = Date.now, makeId = () => crypto.randomUUID() }: RoutineEditProps) {
  const [name, setName] = useState(routine?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() => toRows(routine));
  /** 운동 고르기 창: 바꿀 운동 줄 번호, 또는 새로 더하기('add') */
  const [picking, setPicking] = useState<number | 'add' | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  /** "자세 보기"를 연 운동 줄 */
  const [guideRow, setGuideRow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // 새 루틴 id는 한 번만 만든다(저장을 여러 번 눌러도 같은 id로 덮어쓴다).
  const [id] = useState(() => routine?.id ?? makeId());
  // 새 루틴의 order: 기존 루틴 order의 최댓값 + 1(없으면 0). 열 때 읽고, 읽기에 실패하면 0이 남는다.
  const [nextOrder, setNextOrder] = useState(0);
  useEffect(() => {
    let alive = true;
    storage.listRoutines().then((rs) => {
      if (alive) setNextOrder(rs.length === 0 ? 0 : Math.max(...rs.map((r) => r.order)) + 1);
    }, () => undefined);
    return () => {
      alive = false;
    };
  }, [storage]);

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => moveRow(rs, i, d));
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

  const changeExerciseAt = (i: number, id: ExerciseId) => setRows((rs) => rs.map((r, j) => (j === i ? changeExercise(r, id) : r)));
  const changeEquipmentAt = (i: number, equipment: Equipment) => setRows((rs) => rs.map((r, j) => (j === i ? changeEquipment(r, equipment) : r)));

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
      exercises: rowsToExercises(rows),
    };
    const errs = validateRoutine(candidate);
    setErrors(errs);
    if (errs.length > 0) return;
    await guarded(async () => {
      await storage.saveRoutine(candidate);
    }, retryText('저장하지 못했습니다.'));
  };

  const remove = async () => {
    if (!routine) return;
    setConfirming(false);
    await guarded(async () => {
      await storage.deleteRoutine(routine.id);
    }, retryText('삭제하지 못했습니다.'));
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
          const tools = toolsOf(r.exercise);
          const kinds = variantsFor(r.exercise, r.equipment);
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
              <div className="re-field">
                <span className="label" id={`re-ex-${i}`}>
                  {n}번 운동
                </span>
                <button
                  type="button"
                  className="re-input re-pick"
                  aria-labelledby={`re-ex-${i} re-ex-name-${i}`}
                  data-value={r.exercise}
                  onClick={() => setPicking(i)}
                >
                  <ExerciseThumb className="re-pick-thumb" exercise={r.exercise} equipment={r.equipment} label={EXERCISE_NAMES[r.exercise]} />
                  <span id={`re-ex-name-${i}`} className="re-pick-name">
                    {EXERCISE_NAMES[r.exercise]}
                  </span>
                  <span className="re-pick-change" aria-hidden="true">
                    바꾸기
                  </span>
                </button>
              </div>
              {tools.length > 1 && (
                <label className="re-field">
                  <span className="label">{n}번 도구</span>
                  <select className="re-input" value={r.equipment} onChange={(e) => changeEquipmentAt(i, e.target.value as Equipment)}>
                    {tools.map((t) => (
                      <option key={t} value={t}>
                        {EQUIPMENT_NAMES[t]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kinds.length > 1 && (
                <label className="re-field">
                  <span className="label">{n}번 방식</span>
                  <select className="re-input" value={r.variant} onChange={(e) => update(i, { variant: e.target.value as Variant })}>
                    {kinds.map((v) => (
                      <option key={v} value={v}>
                        {VARIANT_NAMES[v]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="re-steps">
                <label className="re-step">
                  <span className="label">{n}번 세트</span>
                  <input className="re-input num" type="number" step={1} value={r.sets} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? withSets(x, e.target.value) : x)))} />
                </label>
                <label className="re-step">
                  <span className="label">{hold ? `${n}번 초` : `${n}번 횟수`}</span>
                  <input className="re-input num" type="number" step={1} value={r.value} onChange={(e) => update(i, { value: e.target.value })} />
                </label>
                <label className="re-step">
                  <span className="label">{n}번 쉬는 시간(초)</span>
                  <input className="re-input num" type="number" step={1} value={r.restSec} onChange={(e) => update(i, { restSec: e.target.value })} />
                </label>
                {showsWeight(r) &&
                  r.weights.map((w, si) => (
                    <div key={si} className="re-set-weight">
                      <button type="button" className="btn btn-ghost btn-sm" aria-label={`${n}번 ${si + 1}세트 무게 5kg 빼기`} onClick={() => setRows((rs) => rs.map((x, j) => (j === i ? stepRowWeight(x, si, -1) : x)))}>
                        -5
                      </button>
                      <label className="re-step">
                        <span className="label">{`${n}번 ${si + 1}세트 ${weightLabel(r)}`}</span>
                        <input
                          className="re-input num"
                          type="number"
                          inputMode="decimal"
                          step={0.5}
                          min={0}
                          placeholder={r.equipment === 'bodyweight' ? '맨몸' : undefined}
                          value={w}
                          onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? setRowWeight(x, si, e.target.value) : x)))}
                        />
                      </label>
                      <button type="button" className="btn btn-ghost btn-sm" aria-label={`${n}번 ${si + 1}세트 무게 5kg 더하기`} onClick={() => setRows((rs) => rs.map((x, j) => (j === i ? stepRowWeight(x, si, 1) : x)))}>
                        +5
                      </button>
                    </div>
                  ))}
              </div>
              <div className="re-actions">
                <button type="button" className="btn btn-ghost re-move" aria-label={`${n}번 위로`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <Chevron up />
                </button>
                <button type="button" className="btn btn-ghost re-move" aria-label={`${n}번 아래로`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                  <Chevron />
                </button>
                <button type="button" className="btn btn-ghost btn-sm re-guide" onClick={() => setGuideRow(i)}>
                  {n}번 자세 보기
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
        <button type="button" className="btn btn-ghost re-add-btn" onClick={() => setPicking('add')}>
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

      {picking !== null && (
        <ExercisePicker
          title={picking === 'add' ? '추가할 운동 고르기' : `${picking + 1}번 운동 고르기`}
          value={picking === 'add' ? undefined : rows[picking]?.exercise}
          onClose={() => setPicking(null)}
          onPick={(id: ExerciseId) => {
            if (picking === 'add') setRows((rs) => [...rs, newRow(id)]);
            else changeExerciseAt(picking, id);
            setPicking(null);
          }}
        />
      )}
      {guideRow !== null && rows[guideRow] && (
        <FormGuide exercise={rows[guideRow]!.exercise} equipment={rows[guideRow]!.equipment} variant={rows[guideRow]!.variant} onClose={() => setGuideRow(null)} />
      )}
      {confirming && (
        <ConfirmDialog
          titleId="del-title"
          title="이 루틴을 삭제하겠습니까? 되돌릴 수 없습니다."
          confirmLabel="삭제"
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </main>
  );
}

/** 순서 옮기기 화살표(위 또는 아래). 버튼 이름은 aria-label이 맡는다 */
function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d={up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
