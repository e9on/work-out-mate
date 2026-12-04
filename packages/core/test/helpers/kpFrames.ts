import { jointIndex, type Side } from '../../src/form/geometry';
import type { Joint } from '../../src/form/spec';
import type { Kp2, KpFrame } from '../../src/form/halpe';

export type JointPt = { x: number; y: number; score?: number };

/** 쪽 없는 관절 이름과 좌표로 Halpe26 프레임을 만든다. 지정하지 않은 점은 score 0. score 기본값은 0.9. */
export function kpFrame(t: number, side: Side, pts: Partial<Record<Joint, JointPt>>): KpFrame {
  const kps: Kp2[] = Array.from({ length: 26 }, () => ({ x: 0, y: 0, score: 0 }));
  for (const [j, p] of Object.entries(pts) as [Joint, JointPt][]) {
    kps[jointIndex(j, side)] = { x: p.x, y: p.y, score: p.score ?? 0.9 };
  }
  return { t, kps };
}
