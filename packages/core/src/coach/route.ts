import { EXERCISES } from '../exercises/definitions';
import { coachUsesLlm, resolveEquipment } from '../exercises/equipment';
import type { ExerciseSummary } from './types';

export type CoachRoute = 'llm' | 'template';

/**
 * 코치 입구의 갈림길(재학습 전까지). LLM 학습 범위 밖(coachUsesLlm이 false)이면 LLM을 부르지 않고 처음부터 템플릿(renderTemplate)으로 말한다.
 * - 범위 밖: 2026-12-11에 더한 운동 6개, 기존 운동의 기본이 아닌 도구(덤벨 RDL·고블릿 스쿼트·바벨 벤치 등).
 * - 기본이 아닌 방식(인클라인 푸시업·친업)도 범위 밖이다. 방식 칸 없는 옛 요약은 기본 방식이다.
 * - 스쿼트의 바벨·맨몸은 학습 범위라 LLM으로 보낸다.
 * - 도구 칸 없는 옛 요약은 resolveEquipment로 도구를 정한다(스쿼트는 무게 있으면 바벨, 없으면 맨몸).
 * - 알 수 없는 운동 id(옛 데이터·테스트 설정)는 예외 없이 template.
 * - 재학습 뒤에는 coachUsesLlm의 범위 밖 목록만 비운다.
 * 앱 연결(LLM 코치 화면)은 계획 3에서 한다.
 */
export function coachRoute(today: ExerciseSummary): CoachRoute {
  if (!Object.prototype.hasOwnProperty.call(EXERCISES, today.exercise)) return 'template';
  const eq = today.equipment ?? resolveEquipment(today.exercise, undefined, today.weightKg ?? undefined);
  return coachUsesLlm(today.exercise, eq, today.variant) ? 'llm' : 'template';
}
