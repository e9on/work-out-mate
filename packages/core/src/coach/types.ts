import type { ExerciseId } from '../exercises/definitions';
import type { Equipment } from '../form/spec';
import type { Variant } from '../exercises/variant';

/**
 * 한 판정 항목의 운동 하나 요약(운동 설정 CheckSpec + 판정 결과 CheckResult에서 만든다).
 * - perRep: hit/judged = 걸린 반복 수 / 판정한 반복 수. value는 null.
 * - set(세트 평균·중앙값·피로): value가 값이고 hit는 0 또는 1(걸림 여부).
 */
export type SummaryCheck = {
  id: string;
  label: string;
  tier: 'judge' | 'guide' | 'info';
  kind: 'perRep' | 'set';
  hit: number;
  judged: number;
  value: number | null;
  unit: '도' | '초' | '배' | '';
};

export type ExerciseSummary = {
  exercise: ExerciseId;
  label: string; // 화면 이름(예: '바벨 스쿼트', 무게 있으면 '바벨 ', 없으면 '맨몸 '을 앞에)
  date: string; // 'MM/DD'
  weightKg: number | null; // 가장 무거운 세트 무게(탑세트), 없으면 null
  /** 이 운동 블록의 도구. 없는 옛 요약은 비교 상대와 같은 도구로 본다 */
  equipment?: Equipment;
  /** 이 운동 블록의 방식. 없는 옛 요약은 기본 방식(resolveVariant)으로 본다 */
  variant?: Variant;
  repsPerSet: number[];
  /** 한쪽 운동(런지·컬): 루틴 세트별 왼쪽·오른쪽 반복 수 */
  sides?: { left: number[]; right: number[] };
  /** 버티기 운동(플랭크·매달리기): 버틴 시간 합(초). 아니면 null */
  heldSec: number | null;
  checks: SummaryCheck[];
  unjudged: { count: number; total: number } | null;
};

/**
 * 결론 종류 목록(한 곳). 순서는 학습 입력 만들기(planSlots·pickEvalCases)가 그대로 쓴다.
 * stillHit는 2026-12-16 T2에서 넣었다(v4 학습부터 쓴다. 같은 시드의 입력이 모두 바뀌었다).
 */
export const KINDS = [
  'camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter',
  'judgeWorse', 'guideWorse', 'stillHit', 'fatigue', 'allBetter', 'keepGoing',
] as const;
export type ConclusionKind = (typeof KINDS)[number];

export type CoachFacts = {
  운동: string;
  오늘: Record<string, string>;
  지난번: Record<string, string> | null;
  '좋아진 점': string[];
  '나빠진 점': string[];
  결론: string;
  근거: string[];
  kind: ConclusionKind;
  mustTerms: string[];
  forbidden: string[];
};
