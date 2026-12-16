import type { ExerciseId } from '../exercises/definitions';

/**
 * 본문을 확인한 근거 논문이 없어 요령 문장을 하나도 넣지 않은 운동과 그 까닭(보고서·개발자용, 화면에 쓰지 않는다).
 * 여기 있는 운동은 FORM_GUIDES가 비어 있어야 하고, 없는 운동은 모든 도구·방식에 문장이 하나 이상 있어야 한다(시험이 확인한다).
 */
export const GUIDE_GAPS: Partial<Record<ExerciseId, string>> = {
  hangingKneeRaise:
    '앞선 판정 기준 문서가 기댄 허리 부담 연구는 본문을 구하지 못했고, 공개 본문이 있는 행잉 니 레이즈 연구를 찾지 못했다(2026-12-16).',
};
