import { EXERCISES } from '../exercises/definitions';
import { coachUsesLlm, resolveEquipment } from '../exercises/equipment';
import type { ExerciseSummary } from './types';

export type CoachRoute = 'llm' | 'template';

/**
 * 코치 입구의 갈림길. LLM이 배운 운동·도구(coachUsesLlm)면 LLM으로, 아니면 처음부터 템플릿(renderTemplate)으로 말한다.
 * - 2026-12-16 계획 3 재학습 모델 lora_v3e(Q8_0)가 운동 31개의 도구·방식 46개를 모두 배웠으므로 알려진 운동·도구는 모두 llm이다.
 *   (모델 혼자서는 평가 세트 C에서 왜곡 1개가 남아 checkAnswer의 impliedPrevious 그물로 거른다.)
 * - 도구 칸 없는 옛 요약은 resolveEquipment로 도구를 정한다(스쿼트는 무게 있으면 바벨, 없으면 맨몸).
 * - 알 수 없는 운동 id(옛 데이터·테스트 설정)는 예외 없이 template.
 * - LLM 답도 checkAnswer에 걸리면 앱이 템플릿으로 바꾼다. 앱 연결(LLM 코치 화면)은 계획 3 앱 연결에서 한다.
 */
export function coachRoute(today: ExerciseSummary): CoachRoute {
  if (!Object.prototype.hasOwnProperty.call(EXERCISES, today.exercise)) return 'template';
  const eq = today.equipment ?? resolveEquipment(today.exercise, undefined, today.weightKg ?? undefined);
  return coachUsesLlm(today.exercise, eq, today.variant) ? 'llm' : 'template';
}
