import type { Equipment } from '../form/spec';
import type { Variant } from '../exercises/variant';
import type { PaperId } from './papers';

/** "올바른 자세 보기"의 묶음: 준비 자세, 움직임 요령, 흔한 실수 */
export type GuideSection = 'setup' | 'movement' | 'mistakes';
export const GUIDE_SECTIONS: readonly GuideSection[] = ['setup', 'movement', 'mistakes'];
export const GUIDE_SECTION_TITLES: Record<GuideSection, string> = {
  setup: '준비 자세',
  movement: '움직임 요령',
  mistakes: '흔한 실수',
};

/**
 * 요령 한 문장.
 * - text: 화면에 보일 문장. 모두 "다."로 끝난다.
 * - checks: 이 문장을 카메라가 판정하는 항목 id(운동 설정 form/specs의 실제 id). 빈 배열이면 카메라로 못 봄.
 * - refs: 근거 논문 id. 데이터 안에만 두고 화면에는 보이지 않는다(formGuideFor는 내지 않는다).
 * - only: 이 문장이 해당하는 도구·방식. 없으면 그 운동의 모든 도구·방식에 해당한다.
 */
export type GuideLine = {
  text: string;
  checks: readonly string[];
  refs: readonly PaperId[];
  only?: GuideOnly;
};

export type ExerciseGuide = Record<GuideSection, readonly GuideLine[]>;

/** 근거 논문. file은 D:/work-out-mate-data/papers/ 아래 원문 경로(본문을 읽은 파일) */
export type GuidePaper = {
  /** 보고서용 짧은 표기(예: "Sato 외 2021"). 화면에는 쓰지 않는다 */
  cite: string;
  title: string;
  journal: string;
  year: number;
  pmcid?: string;
  doi?: string;
  file: string;
  /** 동료 심사를 거친 논문인가. false면 프리프린트(동료 심사 전) */
  peerReviewed: boolean;
};

/** 도구·방식 한정. 없으면 그 운동의 모든 도구·방식에 해당한다 */
export type GuideOnly = { equipment?: readonly Equipment[]; variant?: readonly Variant[] };

/** 근육 줄: 주로 쓰는 근육(주동근), 함께 쓰는 근육(협응근·안정근) */
export type MuscleRole = 'primary' | 'synergist';
export const MUSCLE_ROLES: readonly MuscleRole[] = ['primary', 'synergist'];
export const MUSCLE_ROLE_TITLES: Record<MuscleRole, string> = {
  primary: '주로 쓰는 근육',
  synergist: '함께 쓰는 근육',
};

/**
 * 근육 하나.
 * - name: 화면에 보일 쉬운 우리말 이름(예: "허벅지 앞").
 * - refs: 근거 논문 id(본문에서 근전도·근육 크기로 확인). 화면에는 보이지 않는다.
 * - only: 이 근육이 해당하는 도구·방식.
 */
export type MuscleLine = { name: string; refs: readonly PaperId[]; only?: GuideOnly };

export type ExerciseMuscles = Record<MuscleRole, readonly MuscleLine[]>;
