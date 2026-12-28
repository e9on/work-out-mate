import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { PUSHUP_SPEC } from '../src/form/specs/pushup';
import type { RepTiming } from '../src/session/model';
import { kpFrame, type JointPt } from './helpers/kpFrames';

/** 바닥 자세 한 장(측면, 왼쪽). 어깨(0,0)에서 오른쪽으로 몸이 뻗는다. 같은 자세로 0~1000ms를 채운다 */
function oneRep(pts: { hip: JointPt; knee: JointPt; ankle: JointPt }) {
  const frames: KpFrame[] = [];
  for (let t = 0; t <= 1000; t += 50) {
    frames.push(kpFrame(t, 0, { shoulder: { x: 0, y: 0 }, elbow: { x: 0, y: 60 }, wrist: { x: 0, y: 120 }, ...pts }));
  }
  const reps: RepTiming[] = [{ index: 0, startT: 0, bottomT: 500, endT: 1000 }];
  return { frames, reps };
}

function bodyLineOf(frames: KpFrame[], reps: RepTiming[]) {
  const items = computeRepItems(PUSHUP_SPEC, 'side', frames, reps);
  const j = judgeSet(PUSHUP_SPEC, 'side', items, reps);
  return { value: items[0]!.values.bodyLine ?? null, check: j.checks.find((c) => c.id === 'bodyLine')! };
}

describe('푸시업 몸 일직선: 무릎을 대면 어깨–엉덩이–무릎으로 잰다', () => {
  it('무릎을 대고(무릎 90°) 어깨–엉덩이–무릎이 곧으면 걸리지 않는다', () => {
    // 어깨–엉덩이–무릎 일직선, 정강이는 위로 들림(발목이 직선에서 크게 벗어남)
    const { frames, reps } = oneRep({ hip: { x: 100, y: 0 }, knee: { x: 200, y: 0 }, ankle: { x: 200, y: -80 } });
    const { value, check } = bodyLineOf(frames, reps);
    expect(value).toBeCloseTo(0, 1);
    expect(check.hit).toBe(false);
  });

  it('무릎을 대도 엉덩이가 처지면(어깨–엉덩이–무릎 20°) 걸린다', () => {
    const sag = 100 * Math.tan((20 * Math.PI) / 180) / 2; // 엉덩이를 아래로 내려 양쪽으로 10°씩 꺾음
    const { frames, reps } = oneRep({ hip: { x: 100, y: sag }, knee: { x: 200, y: 0 }, ankle: { x: 200, y: -80 } });
    const { value, check } = bodyLineOf(frames, reps);
    expect(value).toBeGreaterThan(15);
    expect(check.hit).toBe(true);
  });

  it('무릎을 펴면(일반 푸시업) 지금처럼 어깨–엉덩이–발목으로 잰다', () => {
    // 무릎은 직선 위, 발목만 아래로 처져 어깨–엉덩이–발목 약 16°
    const { frames, reps } = oneRep({ hip: { x: 100, y: 0 }, knee: { x: 200, y: 28.5 }, ankle: { x: 300, y: 57 } });
    const { value, check } = bodyLineOf(frames, reps);
    expect(value).toBeCloseTo(15.9, 0);
    expect(check.hit).toBe(true);
  });

  it('무릎이 안 보이면 지금처럼 어깨–엉덩이–발목으로 잰다', () => {
    const { frames, reps } = oneRep({ hip: { x: 100, y: 0 }, knee: { x: 0, y: 0, score: 0 }, ankle: { x: 300, y: 0 } });
    const { value } = bodyLineOf(frames, reps);
    expect(value).toBeCloseTo(0, 1);
  });
});
