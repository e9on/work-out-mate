import type { ExerciseId } from '../exercises/definitions';

/**
 * 본문을 확인한 근거 논문이 없어 요령 문장을 하나도 넣지 않은 운동과 그 까닭(보고서·개발자용, 화면에 쓰지 않는다).
 * 여기 있는 운동은 FORM_GUIDES가 비어 있어야 하고, 없는 운동은 모든 도구·방식에 문장이 하나 이상 있어야 한다(시험이 확인한다).
 */
// 2026-12-16: 행잉 니 레이즈는 비슷한 운동(레그 턱)의 기준 자세를 옮겨 와 문장을 넣었으므로 지금은 비어 있다.
export const GUIDE_GAPS: Partial<Record<ExerciseId, string>> = {};
