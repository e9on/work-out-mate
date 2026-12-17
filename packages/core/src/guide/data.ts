import type { ExerciseId } from '../exercises/definitions';
import { CATALOG } from '../exercises/catalog';
import type { ExerciseGuide } from './types';

/**
 * 운동별 "올바른 자세 보기" 문장(각 운동 파일 exercises/catalog/<id>.ts의 guide에서 만든다). 근거와 본문 위치는 docs/reports/올바른 자세 보기 근거.md에 있다.
 * checks는 카메라가 판정하는 항목 id(빈 배열 = 카메라로 못 봄), refs는 근거 논문 id(화면에 안 보임).
 */
export const FORM_GUIDES: Record<ExerciseId, ExerciseGuide> = Object.fromEntries(CATALOG.map((e) => [e.id, e.guide])) as unknown as Record<ExerciseId, ExerciseGuide>;
