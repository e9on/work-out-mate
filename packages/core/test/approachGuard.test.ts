import { describe, expect, it } from 'vitest';
import { ApproachGuard, bodyScale } from '../src/session/approachGuard';
import { LM, type PoseFrame } from '../src/types';

/** 어깨 y=top, 발목 y=bottom인 프레임(가운데 x=0.5). vis는 발목 visibility */
function frame(t: number, top: number, bottom: number, vis = 1): PoseFrame {
  const image = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  image[LM.L_SHOULDER] = { x: 0.45, y: top, z: 0, visibility: 1 };
  image[LM.R_SHOULDER] = { x: 0.55, y: top, z: 0, visibility: 1 };
  image[LM.L_ANKLE] = { x: 0.47, y: bottom, z: 0, visibility: vis };
  image[LM.R_ANKLE] = { x: 0.53, y: bottom, z: 0, visibility: vis };
  return { t, image, world: image };
}

describe('bodyScale', () => {
  it('어깨 가운데~발목 가운데 거리, 발목이 안 보이면 null', () => {
    expect(bodyScale(frame(0, 0.3, 0.8))).toBeCloseTo(0.5);
    expect(bodyScale(frame(0, 0.3, 0.8, 0.2))).toBeNull();
  });
});

describe('ApproachGuard', () => {
  const repAt = (g: ApproachGuard, t: number, top: number, bottom: number) => {
    for (let i = 0; i < 10; i++) g.onFrame(frame(t + i * 33, top, bottom));
    return g.acceptRep();
  };

  it('보통 반복은 받아들이고, 몸이 1.25배 넘게 커진(카메라로 다가온) 반복은 버린다', () => {
    const g = new ApproachGuard();
    expect(repAt(g, 0, 0.3, 0.8)).toBe(true);
    expect(repAt(g, 2000, 0.31, 0.8)).toBe(true);
    expect(repAt(g, 4000, 0.3, 0.82)).toBe(true);
    expect(repAt(g, 6000, 0.2, 0.9)).toBe(false); // 0.7 / 0.5 = 1.4배
  });

  it('몸만 커지고 발목은 그대로면(스쿼트를 덜 일어선 채 확정한 앞 반복들) 버리지 않는다', () => {
    const g = new ApproachGuard();
    expect(repAt(g, 0, 0.5, 0.8)).toBe(true);
    expect(repAt(g, 2000, 0.5, 0.8)).toBe(true);
    expect(repAt(g, 4000, 0.3, 0.8)).toBe(true); // 0.5 / 0.3 = 1.67배지만 발목은 그대로
  });

  it('앞에서 센 반복이 2개 미만이면 거르지 않는다', () => {
    const g = new ApproachGuard();
    expect(repAt(g, 0, 0.3, 0.8)).toBe(true);
    expect(repAt(g, 2000, 0.1, 0.95)).toBe(true);
  });

  it('발목이 안 보이면 거르지 않는다', () => {
    const g = new ApproachGuard();
    repAt(g, 0, 0.3, 0.8);
    repAt(g, 2000, 0.3, 0.8);
    for (let i = 0; i < 10; i++) g.onFrame(frame(4000 + i * 33, 0.1, 0.95, 0.1));
    expect(g.acceptRep()).toBe(true);
  });

  it('reset하면 기준을 비운다', () => {
    const g = new ApproachGuard();
    repAt(g, 0, 0.3, 0.8);
    repAt(g, 2000, 0.3, 0.8);
    g.reset();
    expect(repAt(g, 10000, 0.1, 0.95)).toBe(true);
  });
});
