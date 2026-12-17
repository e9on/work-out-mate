import type { CheckSpec } from '../spec';

/** 반복 속도 저하 항목. 여러 운동 스펙이 똑같이 쓰므로 한 곳에 둔다. */
export const FATIGUE_CHECK = {
  id: 'fatigue',
  label: '반복 속도 저하',
  tier: 'info',
  source: 'provisional',
  kind: 'fatigue',
  minReps: 5,
  op: 'gte',
  threshold: 1.4,
} satisfies CheckSpec;
