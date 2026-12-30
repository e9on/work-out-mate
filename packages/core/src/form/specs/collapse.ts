/**
 * 반복별 자세 항목이 무너질 때 근육 길이의 어느 쪽을 놓치는가(실패 결론 갈래 ②, 근거 보고서 "실패 근처 자세 무너짐 근거").
 * - lengthened: 근육이 늘어나는 쪽을 놓침(덜 내려감·깊이 부족·아래에서 덜 폄)
 * - shortened: 근육이 짧아지는 쪽을 놓침(위에서 끝까지 못 폄·덜 당김·덜 올림)
 * - alignment: 범위가 아니라 정렬·속도·반동이 흐트러짐(몸 일직선·좌우 차이·반동·빠른 하강 등)
 */
export type Collapse = 'lengthened' | 'shortened' | 'alignment';

/**
 * 항목 id → 분류. 같은 id는 운동이 달라도 같은 뜻이다(depth는 늘 깊이, lockout은 늘 위에서 폄).
 * 모든 운동 설정의 반복별 판정·안내 항목이 여기 있는지 시험(formCollapse.test.ts)이 확인한다.
 */
const COLLAPSE_BY_ID: Record<string, Collapse> = {
  // 늘어나는 쪽
  depth: 'lengthened',
  chestFloor: 'lengthened',
  hangExtension: 'lengthened',
  endExtension: 'lengthened',
  backKnee: 'lengthened',
  bottomExtension: 'lengthened',
  stretch: 'lengthened',
  topExtension: 'lengthened',
  // 짧아지는 쪽
  lockout: 'shortened',
  topReach: 'shortened',
  topElbow: 'shortened',
  height: 'shortened',
  topFlexion: 'shortened',
  pullHeight: 'shortened',
  raiseHeight: 'shortened',
  startHeight: 'shortened',
  // 정렬·속도·반동
  heel: 'alignment',
  bodyLine: 'alignment',
  descent: 'alignment',
  bounce: 'alignment',
  symmetry: 'alignment',
  lowering: 'alignment',
  endDrop: 'alignment',
  shortStep: 'alignment',
  elbowKeep: 'alignment',
  elbowBent: 'alignment',
  shrug: 'alignment',
  upperArmDrift: 'alignment',
  torsoSwing: 'alignment',
  upperArmForward: 'alignment',
  behindNeck: 'alignment',
  torsoChange: 'alignment',
  kneeBend: 'alignment',
  barDistance: 'alignment',
  hipsFirst: 'alignment',
  kneeDip: 'alignment',
  shinAngle: 'alignment',
  swing: 'alignment',
  hipBreak: 'alignment',
};

/** 항목의 무너짐 분류. 표에 없으면 null. */
export function collapseOf(checkId: string): Collapse | null {
  return COLLAPSE_BY_ID[checkId] ?? null;
}
