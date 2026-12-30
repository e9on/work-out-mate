import type { ExerciseId } from '../exercises/definitions';
import { CATALOG, type ExerciseEntry } from '../exercises/catalog';
import type { Equipment } from '../form/spec';
import { nonDefaultVariant, type Variant } from '../exercises/variant';
import type { ConclusionKind } from './types';
import { EVIDENCE } from './evidenceText';

// 여러 운동이 함께 쓰는 근거 15문장과 출처는 evidenceText.ts에 있다(운동 카탈로그 파일이 값으로 가져온다).
export { EVIDENCE, EVIDENCE_SOURCES } from './evidenceText';

/** 운동 표의 값은 운동 카탈로그 파일(exercises/catalog/<id>.ts)의 coach.evidence 칸에 있다. 순서는 CATALOG(순서 A) */
const ENTRIES: readonly ExerciseEntry[] = CATALOG;

/**
 * 운동별 판정 항목 근거(항목 id → 한 문장). 종합 보고서(docs/reports/운동별 근성장 수행 방법 종합.md) 3-1~3-17절의 ①·②에서 뽑았다.
 * - 쉬운 말로 쓰고 저자·연도는 쓰지 않는다(출처는 EVIDENCE_BY_CHECK_SOURCES에 같은 키로 둔다).
 * - 숫자를 넣지 않는다(대체 문단은 입력에 없는 숫자가 든 근거를 빼므로).
 * - 다른 운동 이름이나 그 운동의 말(vocab.ts)을 쓰지 않는다(테스트가 확인한다).
 * - 근거가 없는 항목은 비워 둔다. 키는 운동 설정(form/specs)의 실제 항목 id다.
 * - 운동 안의 첫 항목이 그 운동의 1순위 근거다(관련 항목이 없을 때 쓴다).
 * 값은 운동 파일의 coach.evidence.byCheck[항목].text.
 */
export const EVIDENCE_BY_CHECK: Record<ExerciseId, Record<string, string>> = Object.fromEntries(
  ENTRIES.map((e) => [e.id, Object.fromEntries(Object.entries(e.coach.evidence.byCheck).map(([k, v]) => [k, v.text]))]),
) as Record<ExerciseId, Record<string, string>>;

/**
 * 판정 항목이 없는 운동의 근거 한 줄(관련 항목이 없는 결론에만 쓴다). 출처는 EVIDENCE_NO_CHECK_SOURCES.
 * 카프 레이즈는 발목 각도 튐을 재기 전까지 판정 항목이 없다. 값은 운동 파일의 coach.evidence.noCheck.
 */
export const EVIDENCE_NO_CHECK: Partial<Record<ExerciseId, string>> = Object.fromEntries(
  ENTRIES.flatMap((e) => (e.coach.evidence.noCheck ? [[e.id, e.coach.evidence.noCheck.text]] : [])),
);
export const EVIDENCE_NO_CHECK_SOURCES: Partial<Record<ExerciseId, string>> = Object.fromEntries(
  ENTRIES.flatMap((e) => (e.coach.evidence.noCheck ? [[e.id, e.coach.evidence.noCheck.source]] : [])),
);

/**
 * 기본이 아닌 방식의 근거(운동 id → 방식). 출처는 EVIDENCE_BY_VARIANT_SOURCES.
 * - note: 그 방식에서 늘 먼저 말할 문장(근거 목록 맨 앞). 친업은 "쉽다고 어깨에 편한 것은 아니다"(설계 6절).
 * - checks: 같은 항목의 운동 근거를 덮는다(인클라인 푸시업의 깊이는 바닥 기준 문장 대신).
 * 값은 운동 파일의 coach.evidence.byVariant(source 칸은 _SOURCES로 간다).
 */
type VariantEvidence = { note?: string; checks?: Record<string, string> };
export const EVIDENCE_BY_VARIANT: Partial<Record<ExerciseId, Partial<Record<Variant, VariantEvidence>>>> = Object.fromEntries(
  ENTRIES.flatMap((e) => {
    const byVariant = e.coach.evidence.byVariant;
    if (!byVariant) return [];
    return [[e.id, Object.fromEntries(Object.entries(byVariant).map(([v, val]) => {
      const { source: _source, ...rest } = val!;
      return [v, rest as VariantEvidence];
    }))]];
  }),
);
/** 코치 말에는 쓰지 않는다. EVIDENCE_BY_VARIANT의 출처. */
export const EVIDENCE_BY_VARIANT_SOURCES: Partial<Record<ExerciseId, Partial<Record<Variant, string>>>> = Object.fromEntries(
  ENTRIES.flatMap((e) => {
    const byVariant = e.coach.evidence.byVariant;
    if (!byVariant) return [];
    return [[e.id, Object.fromEntries(Object.entries(byVariant).flatMap(([v, val]) => (val?.source !== undefined ? [[v, val.source]] : [])))]];
  }),
);

/**
 * 기본이 아닌 도구로 할 때 바뀌는 근거(운동 id → 도구 → 항목 id). 없는 항목은 EVIDENCE_BY_CHECK를 쓴다.
 * 출처는 EVIDENCE_BY_CHECK_SOURCES의 같은 항목과 같다(도구 말만 바꾼 문장).
 * 바벨 루마니안 데드리프트 문장("바를 …")은 이미 LLM 학습·평가 데이터에 들어 있어 그대로 두고, 덤벨일 때만 도구 중립 문장으로 덮는다.
 * 값은 운동 파일의 coach.evidence.byEquipment.
 */
export const EVIDENCE_BY_CHECK_EQUIPMENT: Partial<Record<ExerciseId, Partial<Record<Equipment, Record<string, string>>>>> = Object.fromEntries(
  ENTRIES.flatMap((e) => (e.coach.evidence.byEquipment ? [[e.id, e.coach.evidence.byEquipment]] : [])),
);

/** 코치 말에는 쓰지 않는다. EVIDENCE_BY_CHECK와 같은 키의 출처. 값은 운동 파일의 coach.evidence.byCheck[항목].source. */
export const EVIDENCE_BY_CHECK_SOURCES: Record<ExerciseId, Record<string, string>> = Object.fromEntries(
  ENTRIES.map((e) => [e.id, Object.fromEntries(Object.entries(e.coach.evidence.byCheck).map(([k, v]) => [k, v.source]))]),
) as Record<ExerciseId, Record<string, string>>;

/**
 * 운동 표에 없는 공통 항목의 근거(종합 보고서 1절 "모든 운동에 공통인 결론"). 숫자 없는 문장.
 * 출처: descent·lowering = Wilk 2021, Lacerda 2021 / torsoSwing = Augustin 2025 / heldSec = 앱 사실(버틴 시간을 더하는 방식).
 */
const COMMON_BY_CHECK: Record<string, string> = {
  descent: '연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다',
  lowering: '연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다',
  torsoSwing: '반동 없이 엄격하게 드는 것이 기본 자세입니다',
  // 2026-12-29: 버틴 시간 결론의 '버틴 시간 합은 … 더한 값입니다'(정의 문장)는 조언으로 읽히지 않아 뺐다
};

/** 촬영 권고의 근거(C3): 연구 문장 대신 앱 사실 한 줄. 촬영 권고와 이어지지 않는 연구 문장을 억지로 잇지 않게 한다. */
export const CAMERA_FACT = '몸 전체가 화면에 보여야 자세를 판정할 수 있습니다';
/**
 * 피로 결론의 근거(A12): 결론("쉬고, 자세가 무너지지 않는 선에서 횟수를 채우라")과 반대 방향인 "실패 가까이까지 하면 근육이 큰다" 대신,
 * 반복 속도 저하가 무엇을 잰 값인지 알려 주는 앱 사실(엔진 fatigue: 세트 마지막 반복 3개와 처음 반복 2개의 올라오는 시간 비).
 */
export const FATIGUE_FACT = '반복 속도 저하는 세트 마지막 반복이 처음 반복보다 올라오는 데 몇 배 걸렸는지를 잰 값입니다';

/** kind 공통 근거(늘 붙는 것). 모두 좋아짐의 "실패 가까이"는 조건부라 여기 없다(evidenceFor의 opts.failure). */
// 2026-12-29: 피로 결론에는 근거를 붙이지 않는다(FATIGUE_FACT는 값의 정의라 조언으로 읽히지 않았다).
const KIND_COMMON: Partial<Record<ConclusionKind, string[]>> = {};

/**
 * evidenceFor 선택: failure = 모두 좋아짐·실패 결론에 "실패 가까이" 근거를 붙일지
 * (모두 좋아짐은 무게를 드는 반복 운동이고 안전 안내가 막지 않을 때만, C1·A7. 실패 결론은 자세를 지킨 갈래이고 위험 운동이 아닐 때만).
 */
export type EvidenceOpts = { failure?: boolean };

const MAX_CHECK_EVIDENCE = 2;

/**
 * 결론 근거: 결론에 관련된 항목(checkIds 순서)의 근거 최대 2문장 + kind 공통 근거.
 * - 관련 항목이 있는데 근거가 없으면 다른 항목 근거를 가져오지 않고 kind 공통 근거만 쓴다(없으면 빈 목록).
 * - 촬영 권고(camera)는 연구 문장 대신 앱 사실 한 줄(CAMERA_FACT)만 쓴다(C3).
 * - 관련 항목이 없는 결론(keepGoing·걸린 항목 없는 first)만 그 운동의 1순위 근거(표의 첫 항목)를 쓴다. 실패 결론은 쓰지 않는다(결론과 상관없는 항목이라).
 * - 모두 좋아짐·실패 결론은 opts.failure일 때만 "실패 가까이" 근거를 더한다(맨몸·버티기·안전 안내 운동에는 붙이지 않는다, C1·A7).
 * - equipment를 주면 그 도구의 문장(EVIDENCE_BY_CHECK_EQUIPMENT)이 같은 항목을 덮는다(순서는 그대로).
 * - 기본이 아닌 방식(variant)이면 그 방식의 문장(EVIDENCE_BY_VARIANT)이 같은 항목을 덮고, note가 있으면 맨 앞에 둔다.
 */
export function evidenceFor(
  kind: ConclusionKind, exercise: ExerciseId, checkIds: string[], equipment?: Equipment, variant?: Variant, opts: EvidenceOpts = {},
): string[] {
  if (kind === 'camera') return [CAMERA_FACT];
  const base = EVIDENCE_BY_CHECK[exercise] ?? {};
  const byTool = equipment ? EVIDENCE_BY_CHECK_EQUIPMENT[exercise]?.[equipment] : undefined;
  const nd = nonDefaultVariant(exercise, variant, equipment);
  const byVariant = nd ? EVIDENCE_BY_VARIANT[exercise]?.[nd] : undefined;
  const table = { ...base, ...byTool, ...byVariant?.checks };
  const byCheck: string[] = [];
  for (const id of checkIds) {
    const s = table[id] ?? COMMON_BY_CHECK[id];
    if (s && !byCheck.includes(s)) byCheck.push(s);
    if (byCheck.length >= MAX_CHECK_EVIDENCE) break;
  }
  if (checkIds.length === 0 && kind !== 'failure') {
    const primary = Object.values(table)[0] ?? EVIDENCE_NO_CHECK[exercise];
    if (primary) byCheck.push(primary);
  }
  const out = byVariant?.note ? [byVariant.note, ...byCheck] : [...byCheck];
  for (const s of KIND_COMMON[kind] ?? []) if (!out.includes(s)) out.push(s);
  if ((kind === 'allBetter' || kind === 'failure') && opts.failure && !out.includes(EVIDENCE.failure)) out.push(EVIDENCE.failure);
  return out;
}

/**
 * 그 운동에서 evidenceFor가 낼 수 있는 모든 문장(중복 없이). 지난 학습 줄을 다시 확인할 때 쓴다.
 * - equipment·variant를 주면 그 도구·방식에서 나올 수 있는 문장만, 안 주면 모든 도구·방식의 문장을 합친다.
 */
export function evidenceSentences(exercise: ExerciseId, equipment?: Equipment, variant?: Variant): string[] {
  const base = EVIDENCE_BY_CHECK[exercise] ?? {};
  const tools = EVIDENCE_BY_CHECK_EQUIPMENT[exercise] ?? {};
  const variants = EVIDENCE_BY_VARIANT[exercise] ?? {};
  const out = new Set<string>();
  if (equipment === undefined && variant === undefined) {
    for (const s of Object.values(base)) out.add(s);
    for (const t of Object.values(tools)) for (const s of Object.values(t ?? {})) out.add(s);
    for (const v of Object.values(variants)) {
      if (v?.note) out.add(v.note);
      for (const s of Object.values(v?.checks ?? {})) out.add(s);
    }
  } else {
    const byTool = equipment ? tools[equipment] : undefined;
    const nd = nonDefaultVariant(exercise, variant, equipment);
    const byVariant = nd ? variants[nd] : undefined;
    for (const s of Object.values({ ...base, ...byTool, ...byVariant?.checks })) out.add(s);
    if (byVariant?.note) out.add(byVariant.note);
  }
  for (const s of Object.values(COMMON_BY_CHECK)) out.add(s);
  for (const list of Object.values(KIND_COMMON)) for (const s of list ?? []) out.add(s);
  out.add(CAMERA_FACT);
  out.add(EVIDENCE.failure);
  const noCheck = EVIDENCE_NO_CHECK[exercise];
  if (noCheck) out.add(noCheck);
  return [...out];
}

/** evidenceFor가 그 결론에 늘 붙이는 고정 근거 문장(피로의 앱 사실, 촬영 권고의 앱 사실). 없으면 빈 목록. 모두 좋아짐의 "실패 가까이"는 조건부라 넣지 않는다. */
export function kindCommonEvidence(kind: ConclusionKind): string[] {
  if (kind === 'camera') return [CAMERA_FACT];
  return [...(KIND_COMMON[kind] ?? [])];
}
