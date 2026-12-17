import { BackHandlerOn } from '../platform/backButton';
import { Sheet } from './Sheet';
import { FormGuide } from './FormGuide';
import { useRef, useState } from 'react';
import { EXERCISES, equipmentsOf, isExerciseId, resolveEquipment, resolveVariant, variantsOf, weightFieldLabel, type Equipment, type ExerciseId, type Routine, type RoutineExercise, type Variant } from '@wom/core';
import type { Storage } from '../ports/storage';
import { showsWeightField } from '../domain/weightField';
import { EXERCISE_IDS, EXERCISE_NAMES, newRoutine, validateRoutine } from '../domain/validate';
import { retryText } from '../domain/messages';

export type RoutineEditProps = {
  storage: Storage;
  routine?: Routine;
  nextOrder: number;
  onDone: () => void;
  now?: () => number;
  makeId?: () => string;
};

/** 입력 중에는 문자열로 들고 있다가 저장할 때 숫자로 바꾼다. */
type Row = {
  exercise: ExerciseId;
  equipment: Equipment;
  variant: Variant;
  sets: string;
  value: string;
  restSec: string;
  weight: string;
  /** 옛 루틴(도구 칸 없음)이 맨몸으로 해석됐는데 무게가 있었다(예: 옛 런지 20kg). 열 때 한 번 정하고, 운동·도구를 바꾸면 내린다 */
  legacyWeight?: boolean;
};

/** 도구 선택칸에 보이는 이름 */
const EQUIPMENT_NAMES: Record<Equipment, string> = { barbell: '바벨', dumbbell: '덤벨', bodyweight: '맨몸', cable: '케이블' };

/** 방식 선택칸에 보이는 이름 */
const VARIANT_NAMES: Record<Variant, string> = { standard: '기본', incline: '인클라인', overhand: '오버그립', chinup: '친업', alternating: '번갈아' };

/** 버티기 운동(매달리기·플랭크): 목표는 초, 무게 칸 없음 */
const isHold = (id: ExerciseId) => EXERCISES[id]?.kind === 'hold';
const defaultValue = (id: ExerciseId) => (isHold(id) ? '30' : '10');
/** 운동의 도구 목록(첫째가 기본). 알 수 없는 운동 id는 맨몸 하나로 본다 */
const toolsOf = (id: ExerciseId): readonly Equipment[] => (isExerciseId(id) ? equipmentsOf(id) : ['bodyweight']);
/** 운동의 방식 목록(첫째가 기본). 알 수 없는 운동 id는 기본 하나로 본다 */
const variantsFor = (id: ExerciseId, eq?: Equipment): readonly Variant[] => (isExerciseId(id) ? variantsOf(id, eq) : ['standard']);
/** 도구를 고를 수 있고 맨몸을 골랐다 = 무게가 없다 */
const choseBodyweight = (r: Pick<Row, 'exercise' | 'equipment'>) => r.equipment === 'bodyweight' && toolsOf(r.exercise).length > 1;
/**
 * 무게 칸을 보이는가. 매달리기·플랭크는 없다. 맨몸으로 고른 운동도 없다.
 * 단 옛 루틴의 맨몸 해석 + 무게(legacyWeight)면 값을 잃지 않게 보인다(값을 지워도 칸은 남는다).
 * 맨몸 하나뿐인 운동(턱걸이·푸시업)은 더한 무게 칸으로 그대로 둔다.
 */
const showsWeight = (r: Row) => showsWeightField({ hold: isHold(r.exercise), exercise: r.exercise, equipment: r.equipment, keepsLegacy: r.legacyWeight === true });
/** 무게 칸 이름: 도구에 따라 '무게(kg)'·'덤벨 합계(kg)'·'덤벨 무게(kg)' */
const weightLabel = (r: Row) => (isExerciseId(r.exercise) ? weightFieldLabel(r.exercise, r.equipment) : null) ?? '무게(kg)';
const newRow = (id: ExerciseId): Row => ({ exercise: id, equipment: toolsOf(id)[0]!, variant: variantsFor(id)[0]!, sets: '3', value: defaultValue(id), restSec: '60', weight: '' });

/** 빈칸은 NaN이 되어 검증에서 걸린다. */
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

function toRows(r?: Routine): Row[] {
  return (r?.exercises ?? []).map((e) => {
    // 도구 칸 없는 옛 루틴은 해석한 도구를 보인다(스쿼트는 무게 있으면 바벨, 없으면 맨몸)
    const equipment: Equipment = isExerciseId(e.exercise) ? resolveEquipment(e.exercise, e.equipment, e.weightKg) : 'bodyweight';
    const legacyWeight = e.equipment === undefined && e.weightKg !== undefined && choseBodyweight({ exercise: e.exercise, equipment });
    return {
      exercise: e.exercise,
      equipment,
      variant: isExerciseId(e.exercise) ? resolveVariant(e.exercise, e.variant, equipment) : 'standard',
      ...(legacyWeight ? { legacyWeight } : {}),
      sets: String(e.sets),
      value: String(e.target.kind === 'reps' ? e.target.reps : e.target.seconds),
      restSec: String(e.restSec),
      weight: e.weightKg === undefined ? '' : String(e.weightKg),
    };
  });
}

export function RoutineEdit({ storage, routine, nextOrder, onDone, now = Date.now, makeId = () => crypto.randomUUID() }: RoutineEditProps) {
  const [name, setName] = useState(routine?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() => toRows(routine));
  const [toAdd, setToAdd] = useState<ExerciseId>('squat');
  const [errors, setErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  /** "자세 보기"를 연 운동 줄 */
  const [guideRow, setGuideRow] = useState<number | null>(null);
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
        // 도구는 그 운동의 기본 도구로 돌아간다. 기본이 맨몸이면 무게를 지운다.
        const equipment = toolsOf(id)[0]!;
        const next: Row = { ...r, exercise: id, equipment, variant: variantsFor(id)[0]!, legacyWeight: false };
        if (choseBodyweight(next)) next.weight = '';
        // 반복형 ↔ 매달리기로 바뀌면 목표 종류가 달라지므로 기본값으로 되돌린다.
        return isHold(r.exercise) === isHold(id) ? next : { ...next, value: defaultValue(id) };
      }),
    );
  /**
   * 도구를 바꾼다. 무게 값은 지운다(바벨 60과 덤벨 60은 뜻이 다르다). 맨몸을 고르면 무게 칸도 사라진다.
   * 옛 루틴의 무게 칸 예외(legacyWeight)도 끝난다.
   */
  const changeEquipment = (i: number, equipment: Equipment) =>
    setRows((rs) => rs.map((r, j) => (j !== i || r.equipment === equipment ? r : { ...r, equipment, variant: resolveVariant(r.exercise, r.variant, equipment), weight: '', legacyWeight: false })));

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
        // 빈칸·0은 저장 안 함(맨몸, 또는 바벨·덤벨이면 무게 모름). 무게 칸이 없는 운동(매달리기·맨몸 고름)도 저장 안 함.
        const w = !showsWeight(r) || r.weight.trim() === '' ? undefined : Number(r.weight);
        if (w !== undefined && w !== 0) ex.weightKg = w;
        // 도구는 기본 도구여도 늘 저장한다(무게를 고쳐도 도구 해석이 바뀌지 않게). 알 수 없는 운동 id는 두지 않는다.
        if (isExerciseId(r.exercise)) ex.equipment = r.equipment;
        // 방식은 기본이 아닐 때만 저장한다(없으면 기본 방식으로 읽는다). 무게는 지우지 않는다.
        if (isExerciseId(r.exercise) && r.variant !== variantsOf(r.exercise, r.equipment)[0]) ex.variant = r.variant;
        return ex;
      }),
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
              {tools.length > 1 && (
                <label className="re-field">
                  <span className="label">{n}번 도구</span>
                  <select className="re-input" value={r.equipment} onChange={(e) => changeEquipment(i, e.target.value as Equipment)}>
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
                {showsWeight(r) && (
                  <label className="re-step re-step-weight">
                    <span className="label">{`${n}번 ${weightLabel(r)}`}</span>
                    <input
                      className="re-input num"
                      type="number"
                      inputMode="decimal"
                      step={0.5}
                      min={0}
                      placeholder={r.equipment === 'bodyweight' ? '맨몸' : undefined}
                      value={r.weight}
                      onChange={(e) => update(i, { weight: e.target.value })}
                    />
                  </label>
                )}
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
        <button type="button" className="btn btn-ghost re-add-btn" onClick={() => setRows((rs) => [...rs, newRow(toAdd)])}>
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
      {guideRow !== null && rows[guideRow] && (
        <FormGuide exercise={rows[guideRow]!.exercise} equipment={rows[guideRow]!.equipment} variant={rows[guideRow]!.variant} onClose={() => setGuideRow(null)} />
      )}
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

/** 순서 옮기기 화살표(위 또는 아래). 버튼 이름은 aria-label이 맡는다 */
function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d={up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
