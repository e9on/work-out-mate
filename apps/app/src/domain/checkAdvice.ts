import { CATALOG, formGuideFor, type Equipment, type ExerciseEntry, type ExerciseId, type GuideSection, type Variant } from '@wom/core';

/**
 * 운동별 판정 항목 조언("다."로 끝나는 한 문장). 기록 상세의 지적·안내 줄 아래 보조 글자로 보인다.
 * 키는 운동 id → 항목 id(@wom/core specFor(운동).checks[].id). 문장이 없는 항목은 이름만 보인다.
 * 스쿼트는 전용 문구(formPhrases)를 쓰므로 여기 없다. 논문 이름·연도는 쓰지 않는다.
 * 문장은 운동 파일의 advice.byCheck에 있다.
 */
export const CHECK_ADVICE: Record<string, Record<string, string>> = Object.fromEntries(
  CATALOG.flatMap((e: ExerciseEntry) => (e.advice?.byCheck ? [[e.id, e.advice.byCheck] as const] : [])),
);

/**
 * 기본이 아닌 도구로 할 때 바뀌는 조언(운동 id → 도구 → 항목 id). 없는 항목은 CHECK_ADVICE를 쓴다.
 * 바벨 벤치는 덤벨 벤치와 같은 운동 id라 "덤벨을 …" 문장을 바로 덮는다. 문장은 운동 파일의 advice.byEquipment에 있다.
 */
export const EQUIPMENT_ADVICE: Record<string, Partial<Record<Equipment, Record<string, string>>>> = Object.fromEntries(
  CATALOG.flatMap((e: ExerciseEntry) => (e.advice?.byEquipment ? [[e.id, e.advice.byEquipment] as const] : [])),
);

/** "올바른 자세" 데이터에서 찾을 때 묶음 순서: 고칠 점을 말하는 흔한 실수 → 움직임 요령 → 준비 자세 */
const GUIDE_ORDER: readonly GuideSection[] = ['mistakes', 'movement', 'setup'];

/** "올바른 자세" 데이터에서 이 항목에 연결된 첫 문장(그 도구·방식에 해당하는 것만) */
function guideAdvice(exercise: string, checkId: string, equipment?: Equipment, variant?: Variant): string | undefined {
  if (exercise === 'squat') return undefined;
  let g;
  try {
    g = formGuideFor(exercise as ExerciseId, equipment, variant);
  } catch {
    return undefined;
  }
  for (const section of GUIDE_ORDER) {
    const hit = g.sections.find((s) => s.section === section)?.items.find((i) => i.camera?.some((c) => c.id === checkId));
    if (hit) return hit.text;
  }
  return undefined;
}

/**
 * 항목 조언. 세트의 도구를 넘기면 그 도구의 문장을 먼저 쓴다(모르면 기본 도구 문장).
 * 문장표에 없는 운동·항목은 "올바른 자세" 데이터(@wom/core formGuideFor)에서 그 항목과 연결된 문장을 쓴다.
 */
export const adviceFor = (exercise: string, checkId: string, equipment?: Equipment, variant?: Variant): string | undefined =>
  (equipment ? EQUIPMENT_ADVICE[exercise]?.[equipment]?.[checkId] : undefined) ??
  CHECK_ADVICE[exercise]?.[checkId] ??
  guideAdvice(exercise, checkId, equipment, variant);
