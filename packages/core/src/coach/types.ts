import type { ExerciseId } from '../exercises/definitions';

export type MetricKey = 'shallow' | 'descent' | 'heel' | 'lateCollapse' | 'reps' | 'unjudged' | 'bias';

export type ExerciseSummary = {
  exercise: ExerciseId;
  label: string; // 화면 이름(예: '바벨 스쿼트', 무게 있으면 '바벨 ', 없으면 '맨몸 '을 앞에)
  date: string; // 'MM/DD'
  weightKg: number | null; // 세트 무게의 최빈값, 없으면 null
  repsPerSet: number[];
  shallow: { count: number; total: number } | null; // null = 자세 지표 없음(영상 끔 등)
  avgDescentSec: number | null;
  heel: { count: number; total: number } | null;
  lateCollapseDeg: number | null; // 마지막 세트 마지막 3회 깊이 - 처음 3회 깊이(도, +면 얕아짐)
  unjudged: { count: number; total: number } | null;
  bias: 'hip' | 'neutral' | 'knee' | null;
};

export type ConclusionKind =
  | 'camera'
  | 'first'
  | 'weightUpWorse'
  | 'weightUpOk'
  | 'weightDownBetter'
  | 'fatigue'
  | 'condition'
  | 'tempo'
  | 'heel'
  | 'allBetter'
  | 'biasInfo'
  | 'keepGoing';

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
