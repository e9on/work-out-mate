import type { Equipment } from '../form/spec';
import type { ExerciseId } from './definitions';
import { ENTRY_BY_ID, type ExerciseEntry } from './catalog';
import { nonDefaultVariant, variantLabel, type Variant } from './variant';

/** 운동 id → 카탈로그 항목. 모르는 id면 undefined다(타입은 ExerciseId라 정상 호출에는 없다). */
function lookup(ex: ExerciseId): ExerciseEntry | undefined {
  return ENTRY_BY_ID.get(ex);
}

/** 항목을 꼭 요구하는 함수용. 모르는 id면 옛 표(EQUIPMENTS[ex][0])처럼 TypeError를 낸다. */
function entryOf(ex: ExerciseId): ExerciseEntry {
  const e = lookup(ex);
  if (!e) throw new TypeError(`알 수 없는 운동 id: ${ex}`);
  return e;
}

/** 운동의 도구 목록. 첫째가 기본 도구다. */
export function equipmentsOf(ex: ExerciseId): readonly Equipment[] {
  // 모르는 id면 옛 표처럼 undefined가 나간다
  return lookup(ex)?.equipment as readonly Equipment[];
}

/**
 * 저장된 도구 값을 해석한다. 목록에 있으면 그대로, 없거나 옛 기록이면 기본 도구.
 * 스쿼트의 옛 기록은 무게가 있으면 바벨, 없으면 맨몸이다.
 */
export function resolveEquipment(ex: ExerciseId, eq: string | undefined, weightKg: number | undefined): Equipment {
  const e = entryOf(ex);
  const list = e.equipment;
  const hit = list.find((e) => e === eq);
  if (hit) return hit;
  if (e.legacyEquipment) return typeof weightKg === 'number' && weightKg > 0 ? e.legacyEquipment.withWeight : e.legacyEquipment.withoutWeight;
  return list[0]!;
}

/** 한쪽 운동인가. 번갈아 방식은 양팔을 번갈아 한 세트로 하므로 아니다(방식 해석은 부르는 쪽 책임). */
export function isUnilateral(ex: ExerciseId, eq: Equipment, variant?: Variant): boolean {
  if (variant === 'alternating') return false;
  return lookup(ex)?.unilateralWith?.includes(eq) ?? false;
}

/** 학습·기록에 쓰는 이름. 기본이 아닌 방식이면 그 방식 이름(인클라인 푸시업·친업) */
export function exerciseLabel(ex: ExerciseId, eq: Equipment, variant?: Variant): string {
  const vl = variantLabel(ex, variant, eq);
  if (vl) return vl;
  const e = entryOf(ex);
  if (eq === e.equipment[0]) return e.label;
  return e.labelByEquipment?.[eq] ?? e.label;
}

/** 무게 입력 칸 이름. 맨몸이면 null */
export function weightFieldLabel(ex: ExerciseId, eq: Equipment): string | null {
  if (eq === 'bodyweight') return null;
  if (eq === 'dumbbell') return lookup(ex)?.singleDumbbell ? '덤벨 무게(kg)' : '덤벨 합계(kg)';
  return '무게(kg)';
}

export function safetyNote(ex: ExerciseId, eq: Equipment): string | null {
  const s = lookup(ex)?.safety;
  if (!s) return null;
  return s.onlyEquipment === undefined || s.onlyEquipment === eq ? s.note : null;
}

/**
 * 계획 2(lora_v2) 학습 범위였는가(기본 도구, 스쿼트는 바벨·맨몸. 2026-12-11에 더한 운동과 기본 아닌 방식은 아니다).
 * 옛 학습 입력 길(synth makeInputs)이 같은 결과를 내도록 고정해 둔다. 앱 갈림길은 coachUsesLlm을 쓴다.
 */
export function inV2CoachScope(ex: ExerciseId, eq: Equipment, variant?: Variant): boolean {
  const e = entryOf(ex);
  if (!e.coachV2) return false;
  if (nonDefaultVariant(ex, variant, eq)) return false;
  if (ex === 'squat') return eq === 'barbell' || eq === 'bodyweight';
  return eq === e.equipment[0];
}

/**
 * LLM 코치를 쓰는가. 계획 3 재학습(lora_v3e, 2026-12-16)이 운동 31개의 도구·방식 46개를 모두 배웠으므로
 * 그 운동에 있는 도구면 true, 없는 도구면 false다. 방식은 모두 배웠고, 목록에 없는 방식 값은 기본 방식으로 읽는다(resolveVariant).
 */
export function coachUsesLlm(ex: ExerciseId, eq: Equipment): boolean {
  const e = ENTRY_BY_ID.get(ex);
  return !!e && !e.coachUntrained && e.equipment.includes(eq);
}
