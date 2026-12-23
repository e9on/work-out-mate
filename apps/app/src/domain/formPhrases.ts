import type { FindingKind, SetNote } from '@wom/core';
import type { SetAnalysis } from '../form/types';
import { pad2 } from './dateText';

export const FINDING_PHRASES: Record<FindingKind, string> = {
  depth: '허벅지가 바닥과 평행해질 때까지 앉지 않았습니다',
  kneeIn: '무릎이 발보다 안쪽으로 모였습니다',
  kneeInRelative: '평소보다 무릎이 모였습니다',
  heel: '뒤꿈치가 바닥에서 떨어졌습니다',
};

/** 지적 종류의 짧은 이름(영상 위 칩, "AI 판정: ...") */
export const FINDING_NAMES: Record<FindingKind, string> = {
  depth: '깊이 부족',
  kneeIn: '무릎 모임',
  kneeInRelative: '무릎 모임',
  heel: '뒤꿈치 들림',
};

export const NO_FINDINGS = '자세 지적 없음';

export const analyzingText = (done: number, total: number) => `분석 중… (${done}/${total})`;

/** 영상은 있는데 아직 분석이 없는 세트 */
export const ANALYZING_SET = '분석 중…';

/** 일부 반복을 판정하지 못했을 때(사람이 안 보이거나 한쪽 다리만 굽힘) */
export const unjudgedText = (n: number) => `${n}회는 판정하지 못했습니다`;

export const REASON_PHRASES: Record<NonNullable<SetAnalysis['reason']>, string> = {
  noVideo: '영상이 없어 분석하지 못했습니다',
  noPerson: '사람이 화면에 보이지 않아 분석하지 못했습니다',
  error: '분석 중 문제가 생겼습니다',
};

/** 고칠 점을 알려 주는 조언인지(스쿼트 유형은 정보라서 아님). "자세 지적 없음" 표시에 쓴다 */
export const isAdviceNote = (n: SetNote): boolean => n.kind !== 'squatBias';

export function notePhrase(n: SetNote): string {
  switch (n.kind) {
    case 'fastRep':
      return `이번 세트는 반복 한 번에 평균 ${(Math.round(n.avgRepMs / 100) / 10).toFixed(1)}초가 걸렸습니다. 반복 한 번을 2초 이상 하고, 내려갈 때 툭 떨어지지 않게 조절하시길 바랍니다.`;
    // 옛 기록(2026-12-23 전)의 조언은 그때 문구 그대로 보인다
    case 'fastDescent':
      return `이번 세트는 평균 ${(Math.round(n.avgDescentMs / 100) / 10).toFixed(1)}초 만에 내려갔습니다. 2초 이상 천천히 내려가시길 바랍니다.`;
    case 'shallow':
      return `이번 세트는 ${n.total}회 중 ${n.count}회를 덜 앉았습니다. 허벅지가 바닥과 평행해질 때까지 앉으시길 바랍니다.`;
    case 'squatBias': {
      const d = Math.round(Math.abs(n.medianDeg));
      if (n.bias === 'hip') return `이번 세트는 엉덩이 위주 스쿼트입니다. 상체가 정강이보다 ${d}° 더 기울었습니다. 자세 오류는 아닙니다.`;
      if (n.bias === 'knee') return `이번 세트는 무릎 위주 스쿼트입니다. 정강이가 상체보다 ${d}° 더 기울었습니다. 자세 오류는 아닙니다.`;
      return `이번 세트는 엉덩이·무릎 균형 스쿼트입니다. 상체와 정강이 기울기 차이가 ${d}° 이내입니다.`;
    }
    default: {
      // 새 종류가 추가되면 여기서 타입 오류가 나서 문구 누락을 막는다
      const unreachable: never = n;
      return unreachable;
    }
  }
}

/** 초를 m:ss로(0 아래는 0) */
export function mmss(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${pad2(t % 60)}`;
}

/** "{index}번째 ({m:ss})  {문구}" — offsetSec이 null이면 시각 부분 없음 */
export function findingLine(index: number, offsetSec: number | null, phrase: string): string {
  return offsetSec === null ? `${index}번째  ${phrase}` : `${index}번째 (${mmss(offsetSec)})  ${phrase}`;
}
