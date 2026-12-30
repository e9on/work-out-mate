import { EXERCISES, equipmentsOf, isExerciseId, resolveItem, resolveVariant, routineSetWeightKg, stepWeightKg, variantsOf, weightFieldLabel, type Equipment, type ExerciseId, type Routine, type RoutineExercise, type Variant } from '@wom/core';
import { choseBodyweight, showsWeightField } from './weightField';

/** 입력 중에는 문자열로 들고 있다가 저장할 때 숫자로 바꾼다. */
export type Row = {
  exercise: ExerciseId;
  equipment: Equipment;
  variant: Variant;
  sets: string;
  value: string;
  restSec: string;
  /** 세트별 무게 입력(칸 수는 세트 수를 따른다) */
  weights: string[];
  /** 옛 루틴(도구 칸 없음)이 맨몸으로 해석됐는데 무게가 있었다(예: 옛 런지 20kg). 열 때 한 번 정하고, 운동·도구를 바꾸면 내린다 */
  legacyWeight?: boolean;
};

/** 도구 선택칸·버튼에 보이는 이름 */
export const EQUIPMENT_NAMES: Record<Equipment, string> = { barbell: '바벨', dumbbell: '덤벨', bodyweight: '맨몸', cable: '케이블' };
/** 방식 선택칸·버튼에 보이는 이름 */
export const VARIANT_NAMES: Record<Variant, string> = { standard: '기본', incline: '인클라인', overhand: '오버그립', chinup: '친업', alternating: '번갈아' };

/** 버티기 운동(매달리기·플랭크): 목표는 초, 무게 칸 없음 */
export const isHold = (id: ExerciseId) => EXERCISES[id]?.kind === 'hold';
export const defaultValue = (id: ExerciseId) => (isHold(id) ? '30' : '10');
/** 운동의 도구 목록(첫째가 기본). 알 수 없는 운동 id는 맨몸 하나로 본다 */
export const toolsOf = (id: ExerciseId): readonly Equipment[] => (isExerciseId(id) ? equipmentsOf(id) : ['bodyweight']);
/** 운동의 방식 목록(첫째가 기본). 알 수 없는 운동 id는 기본 하나로 본다 */
export const variantsFor = (id: ExerciseId, eq?: Equipment): readonly Variant[] => (isExerciseId(id) ? variantsOf(id, eq) : ['standard']);
/**
 * 무게 칸을 보이는가. 매달리기·플랭크는 없다. 맨몸으로 고른 운동도 없다.
 * 단 옛 루틴의 맨몸 해석 + 무게(legacyWeight)면 값을 잃지 않게 보인다(값을 지워도 칸은 남는다).
 * 맨몸 하나뿐인 운동(턱걸이·푸시업)은 더한 무게 칸으로 그대로 둔다.
 */
export const showsWeight = (r: Row) => showsWeightField({ hold: isHold(r.exercise), exercise: r.exercise, equipment: r.equipment, keepsLegacy: r.legacyWeight === true });
/** 무게 칸 이름: 도구에 따라 '무게(kg)'·'덤벨 합계(kg)'·'덤벨 무게(kg)' */
export const weightLabel = (r: Row) => (isExerciseId(r.exercise) ? weightFieldLabel(r.exercise, r.equipment) : null) ?? '무게(kg)';
/** 새로 고른 운동의 기본 방식이 방식 목록 첫째와 다른 운동. 덤벨 컬은 번갈아로 시작한다(2026-12-30 사용자 결정) */
const NEW_ROW_VARIANT: Partial<Record<ExerciseId, Variant>> = { dumbbellCurl: 'alternating' };
/** 운동을 새로 고를 때의 방식: NEW_ROW_VARIANT가 그 도구로 할 수 있는 방식이면 그것, 아니면 목록의 첫째 */
const newVariant = (id: ExerciseId, eq: Equipment): Variant => {
  const list = variantsFor(id, eq);
  const v = NEW_ROW_VARIANT[id];
  return v !== undefined && list.includes(v) ? v : list[0]!;
};
export const newRow = (id: ExerciseId): Row => ({ exercise: id, equipment: toolsOf(id)[0]!, variant: newVariant(id, toolsOf(id)[0]!), sets: '3', value: defaultValue(id), restSec: '60', weights: ['', '', ''] });

/** 빈칸은 NaN이 되어 검증에서 걸린다. */
export const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

export function toRows(r?: Routine): Row[] {
  return (r?.exercises ?? []).map((e) => {
    // 도구 칸 없는 옛 루틴은 해석한 도구를 보인다(스쿼트는 무게 있으면 바벨, 없으면 맨몸)
    const resolved = isExerciseId(e.exercise) ? resolveItem(e) : undefined;
    const equipment: Equipment = resolved?.equipment ?? 'bodyweight';
    const legacyWeight = e.equipment === undefined && e.weightKg !== undefined && choseBodyweight(e.exercise, equipment);
    return {
      exercise: e.exercise,
      equipment,
      variant: resolved?.variant ?? 'standard',
      ...(legacyWeight ? { legacyWeight } : {}),
      sets: String(e.sets),
      value: String(e.target.kind === 'reps' ? e.target.reps : e.target.seconds),
      restSec: String(e.restSec),
      weights: Array.from({ length: Number.isInteger(e.sets) && e.sets > 0 ? e.sets : 0 }, (_, i) => {
        const w = routineSetWeightKg(e, i);
        return w === undefined ? '' : String(w);
      }),
    };
  });
}

/** 운동 줄의 자리를 d(-1 위, 1 아래)만큼 옮긴다. 끝을 넘으면 같은 배열을 돌려준다 */
export function moveRow(rs: Row[], i: number, d: -1 | 1): Row[] {
  const j = i + d;
  if (j < 0 || j >= rs.length) return rs;
  const next = [...rs];
  const a = next[i]!;
  next[i] = next[j]!;
  next[j] = a;
  return next;
}

/** 운동을 바꾼다. 도구는 그 운동의 기본 도구로 돌아가고, 기본이 맨몸이면 무게를 지운다. */
export function changeExercise(r: Row, id: ExerciseId): Row {
  const equipment = toolsOf(id)[0]!;
  const next: Row = { ...r, exercise: id, equipment, variant: newVariant(id, equipment), legacyWeight: false };
  if (choseBodyweight(next.exercise, next.equipment)) next.weights = next.weights.map(() => '');
  // 반복형 ↔ 매달리기로 바뀌면 목표 종류가 달라지므로 기본값으로 되돌린다.
  return isHold(r.exercise) === isHold(id) ? next : { ...next, value: defaultValue(id) };
}

/**
 * 도구를 바꾼다. 무게 값은 지운다(바벨 60과 덤벨 60은 뜻이 다르다). 맨몸을 고르면 무게 칸도 사라진다.
 * 옛 루틴의 무게 칸 예외(legacyWeight)도 끝난다. 같은 도구면 같은 줄을 돌려준다.
 */
export function changeEquipment(r: Row, equipment: Equipment): Row {
  // 사용자가 방금 고른 도구에 맞춰 방식만 다시 읽는다(저장된 항목이 아니라 resolveItem으로 모을 수 없다)
  return r.equipment === equipment ? r : { ...r, equipment, variant: resolveVariant(r.exercise, r.variant, equipment), weights: r.weights.map(() => ''), legacyWeight: false };
}

/**
 * 세트 수 입력을 바꾸고 무게 칸 수를 맞춘다. 숫자가 아니거나 1~10 밖이면 칸은 그대로 둔다(저장 검사에서 걸린다).
 * 늘리면 마지막 칸 값으로 채우고(칸이 없으면 빈칸), 줄이면 뒤를 지운다.
 */
export function withSets(r: Row, sets: string): Row {
  const n = sets.trim() === '' ? NaN : Number(sets);
  if (!Number.isInteger(n) || n < 1 || n > 10) return { ...r, sets };
  const weights = r.weights.slice(0, n);
  const fill = r.weights[r.weights.length - 1] ?? '';
  while (weights.length < n) weights.push(fill);
  return { ...r, sets, weights };
}

/**
 * 한 세트 칸의 무게를 바꾼다. 그 뒤 세트 칸 중 고치기 전 값과 같거나 빈 칸이 이어지는 동안 함께 바꾸고,
 * 다른 값이 나오면 멈춘다. 앞 세트는 바꾸지 않는다.
 */
export function setRowWeight(r: Row, setIndex: number, value: string): Row {
  const before = r.weights[setIndex];
  if (before === undefined) return r;
  const weights = [...r.weights];
  weights[setIndex] = value;
  for (let j = setIndex + 1; j < weights.length; j++) {
    const w = weights[j]!;
    if (w.trim() !== '' && w !== before) break;
    weights[j] = value;
  }
  return { ...r, weights };
}

/** 그 세트 칸의 무게를 delta(+1·-1)만큼 5kg 바꾼다(빈칸은 0으로 본다, 0~500). 뒤 칸은 setRowWeight 규칙을 따른다 */
export function stepRowWeight(r: Row, setIndex: number, delta: 1 | -1): Row {
  const cur = (r.weights[setIndex] ?? '').trim();
  const base = cur === '' ? 0 : Number(cur);
  return setRowWeight(r, setIndex, String(stepWeightKg(Number.isFinite(base) ? base : 0, delta)));
}

/** 입력 줄을 저장할 운동 목록으로 바꾼다(빈칸은 NaN이 되어 검증에서 걸린다). */
export function rowsToExercises(rows: Row[]): RoutineExercise[] {
  return rows.map((r) => {
    const ex: RoutineExercise = {
      exercise: r.exercise,
      sets: num(r.sets),
      target: isHold(r.exercise) ? { kind: 'seconds', seconds: num(r.value) } : { kind: 'reps', reps: num(r.value) },
      restSec: num(r.restSec),
    };
    // 무게 칸이 없는 운동(매달리기·맨몸 고름)은 저장 안 함. 빈칸은 0이고, 모두 0이면 무게 모름이라 저장 안 함.
    // 모두 같으면 weightKg 하나만, 다르면 세트별 목록 + 첫 세트 무게(0이면 weightKg 없음). 숫자가 아닌 칸은 NaN으로 넘겨 검증에서 걸리게 한다.
    if (showsWeight(r)) {
      const ws = r.weights.map((w) => (w.trim() === '' ? 0 : Number(w)));
      if (ws.length > 0 && !ws.every((w) => w === 0)) {
        if (ws.every((w) => Object.is(w, ws[0]))) ex.weightKg = ws[0]!;
        else {
          ex.setWeightsKg = ws;
          if (ws[0] !== 0) ex.weightKg = ws[0]!;
        }
      }
    }
    // 도구는 기본 도구여도 늘 저장한다(무게를 고쳐도 도구 해석이 바뀌지 않게). 알 수 없는 운동 id는 두지 않는다.
    if (isExerciseId(r.exercise)) ex.equipment = r.equipment;
    // 방식은 기본이 아닐 때만 저장한다(없으면 기본 방식으로 읽는다). 무게는 지우지 않는다.
    if (isExerciseId(r.exercise) && r.variant !== variantsOf(r.exercise, r.equipment)[0]) ex.variant = r.variant;
    return ex;
  });
}
