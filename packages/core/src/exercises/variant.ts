import type { ExerciseId } from './definitions';
import type { Equipment } from '../form/spec';

/**
 * 운동 방식. 도구(Equipment)와 같은 틀이다. 방식이 하나뿐인 운동은 'standard'만 가진다.
 * 판정 차이는 spec의 byVariant, 반복 세기 차이는 exerciseDefFor가 얹는다.
 */
export type Variant = 'standard' | 'incline' | 'overhand' | 'chinup' | 'alternating';

/** 방식이 여러 개인 운동. 첫째가 기본 방식이다(옛 기록·알 수 없는 값). */
const VARIANTS: Partial<Record<ExerciseId, readonly Variant[]>> = {
  pushup: ['standard', 'incline'],
  pullup: ['overhand', 'chinup'],
  dumbbellCurl: ['standard', 'alternating'],
  hammerCurl: ['standard', 'alternating'],
};
const ONLY_STANDARD: readonly Variant[] = ['standard'];

/** 기본이 아닌 방식의 이름 */
const VARIANT_LABELS: Partial<Record<ExerciseId, Partial<Record<Variant, string>>>> = {
  pushup: { incline: '인클라인 푸시업' },
  pullup: { chinup: '친업' },
  dumbbellCurl: { alternating: '얼터네이트 덤벨 컬' },
  hammerCurl: { alternating: '얼터네이트 해머 컬' },
};

/**
 * 운동의 방식 목록. 첫째가 기본 방식이다.
 * 도구(eq)를 주면 그 도구로 할 수 있는 방식만 낸다(번갈아는 덤벨 전용이라 바벨 컬은 기본 하나뿐).
 */
export function variantsOf(ex: ExerciseId, eq?: Equipment): readonly Variant[] {
  const list = VARIANTS[ex] ?? ONLY_STANDARD;
  return eq === 'barbell' ? list.filter((v) => v !== 'alternating') : list;
}

/** 저장된 방식 값을 해석한다. 그 운동의 목록에 있으면 그대로, 없거나 옛 기록이면 기본 방식. */
export function resolveVariant(ex: ExerciseId, v: string | undefined, eq?: Equipment): Variant {
  const list = variantsOf(ex, eq);
  return list.find((x) => x === v) ?? list[0]!;
}

/** 기본이 아닌 방식(그 운동의 목록에 있는 것)이면 그 방식, 아니면 null. 도구를 주면 그 도구로 할 수 있는 방식만 본다 */
export function nonDefaultVariant(ex: ExerciseId, v: Variant | undefined, eq?: Equipment): Variant | null {
  if (v === undefined) return null;
  const list = variantsOf(ex, eq);
  return list.includes(v) && v !== list[0] ? v : null;
}

/** 기본이 아닌 방식의 이름. 없으면 null */
export function variantLabel(ex: ExerciseId, v: Variant | undefined, eq?: Equipment): string | null {
  const nd = nonDefaultVariant(ex, v, eq);
  return nd ? (VARIANT_LABELS[ex]?.[nd] ?? null) : null;
}

/** 번갈아 추적기(팔 둘을 따로 보고 짝으로 센다)를 쓰는 운동·방식인가. 추적기와 SetRunner가 같은 조건을 쓴다 */
export function isAlternatingTracker(ex: ExerciseId, variant?: Variant): boolean {
  return variant === 'alternating' && (ex === 'dumbbellCurl' || ex === 'hammerCurl');
}
