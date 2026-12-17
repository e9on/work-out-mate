import type { Op } from '../form/spec';

/** 판정 값이 기준을 통과하는지. */
export function passes(value: number, op: Op, threshold: number): boolean {
  switch (op) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
  }
}

/** 지난번보다 좋아졌는지·나빠졌는지·비슷한지. */
export type Change = 'better' | 'worse' | 'same';

/** 판정 항목인지(info 항목은 판정하지 않는다). */
export const isGraded = (c: { tier: string }): boolean => c.tier !== 'info';

/** 코치 답 길이 한도(글자 수). 문장 틀과 답 검사가 같은 값을 쓴다. */
export const COACH_TEXT_MIN_LEN = 120;
export const COACH_TEXT_MAX_LEN = 600;
