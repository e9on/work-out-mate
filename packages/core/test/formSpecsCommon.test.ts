import { describe, expect, it } from 'vitest';
import { jointIndex } from '../src/form/geometry';
import { HALPE } from '../src/form/halpe';
import { validateSpec } from '../src/form/spec';
import { SQUAT_SPEC } from '../src/form/specs/squat';
import {
  angleTrace,
  bodyLineDeviation,
  bothSidesAngleAt,
  dwellNearExtremeMs,
  holdPseudoRep,
  thirdsTimeRatio,
} from '../src/form/specs/common';
import { kpFrame } from './helpers/kpFrames';

describe('nose', () => {
  it('양쪽 모두 같은 번호를 낸다', () => {
    expect(jointIndex('nose', 0)).toBe(HALPE.NOSE);
    expect(jointIndex('nose', 1)).toBe(HALPE.NOSE);
  });
});

describe('SQUAT_SPEC', () => {
  it('signal을 가지고 검증을 통과한다', () => {
    expect(SQUAT_SPEC.signal).toEqual({ joints: ['hip', 'knee', 'ankle'], restSide: 'high' });
    expect(validateSpec(SQUAT_SPEC)).toEqual([]);
  });
});

describe('bodyLineDeviation', () => {
  const at = (hipY: number) => [kpFrame(0, 0, { shoulder: { x: 0, y: 100 }, ankle: { x: 200, y: 100 }, hip: { x: 100, y: hipY } })];
  it('엉덩이가 아래로 처지면 +', () => expect(bodyLineDeviation(at(110), 0, 0)).toBeCloseTo(0.1, 2));
  it('엉덩이가 위로 솟으면 -', () => expect(bodyLineDeviation(at(90), 0, 0)).toBeCloseTo(-0.1, 2));
  it('점수가 낮으면 null', () => {
    const f = [kpFrame(0, 0, { shoulder: { x: 0, y: 100 }, ankle: { x: 200, y: 100 }, hip: { x: 100, y: 110, score: 0.1 } })];
    expect(bodyLineDeviation(f, 0, 0)).toBeNull();
  });
});

describe('angleTrace와 dwellNearExtremeMs', () => {
  // 팔꿈치 각도를 만드는 프레임: 어깨(0,0) 팔꿈치(100,0) 손목은 각도 deg로 회전
  const frameAt = (t: number, deg: number, score = 0.9) => {
    const r = (deg * Math.PI) / 180;
    return kpFrame(t, 0, {
      shoulder: { x: 0, y: 0, score },
      elbow: { x: 100, y: 0, score },
      wrist: { x: 100 + 100 * Math.cos(Math.PI - r), y: 100 * Math.sin(Math.PI - r), score },
    });
  };
  const J = ['shoulder', 'elbow', 'wrist'] as ['shoulder', 'elbow', 'wrist'];

  it('점수가 낮은 프레임은 빠진다', () => {
    const tr = angleTrace([frameAt(0, 170), frameAt(10, 90, 0.1), frameAt(20, 100)], J, 0);
    expect(tr.map((p) => p.t)).toEqual([0, 20]);
    expect(tr[0]!.deg).toBeCloseTo(170, 4);
  });

  it('극값±margin 안에 연속으로 머문 시간', () => {
    const degs = [170, 150, 120, 98, 92, 90, 91, 93, 99, 130, 170];
    const frames = degs.map((d, i) => frameAt(i * 10, d));
    const tr = angleTrace(frames, J, 0);
    const rep = { index: 0, startT: 0, bottomT: 50, endT: 100 };
    // 92, 90, 91, 93이 90±5 안: t=40~70, 바깥 이웃(30, 80)까지 간격의 절반씩 5ms 더해 40ms
    expect(dwellNearExtremeMs(tr, rep, 5, 'min')).toBeCloseTo(40, 6);
  });

  it('표본 하나만 근처여도 앞뒤 간격의 절반씩 더해 0이 아니다', () => {
    const tr = [0, 10, 20, 30, 40].map((t, i) => ({ t, deg: [150, 120, 90, 120, 150][i]! }));
    // 20ms 표본 하나: 바깥 이웃 10, 30까지 5ms씩 → 10ms
    expect(dwellNearExtremeMs(tr, { index: 0, startT: 0, bottomT: 20, endT: 40 }, 5, 'min')).toBeCloseTo(10, 6);
  });

  it('구간 끝에서 바깥 이웃이 없으면 안쪽 이웃 간격의 절반을 쓴다', () => {
    const tr = [0, 10, 20, 30].map((t, i) => ({ t, deg: [90, 92, 130, 170][i]! }));
    // 0, 10ms 표본이 근처: 왼쪽은 바깥 이웃 없음 → 안쪽 간격 10의 절반 5, 오른쪽 바깥 이웃(20)까지 5 → 10 + 10 = 20
    expect(dwellNearExtremeMs(tr, { index: 0, startT: 0, bottomT: 0, endT: 30 }, 5, 'min')).toBeCloseTo(20, 6);
  });

  it('구간에 표본이 없으면 null', () => {
    expect(dwellNearExtremeMs([], { index: 0, startT: 0, bottomT: 5, endT: 10 }, 5, 'min')).toBeNull();
  });
});

describe('thirdsTimeRatio', () => {
  const lin = (n: number) => Array.from({ length: n + 1 }, (_, i) => ({ t: i * 10, deg: 180 - (90 * i) / n }));
  it('일정 속도면 약 1', () => {
    const tr = lin(30);
    expect(thirdsTimeRatio(tr, 0, 300)).toBeCloseTo(1, 1);
  });
  it('마지막에 빨라지면 1보다 작다', () => {
    // 처음 2/3는 느리게, 마지막 1/3은 빠르게
    const tr = [
      { t: 0, deg: 180 },
      { t: 100, deg: 150 },
      { t: 200, deg: 120 },
      { t: 215, deg: 105 },
      { t: 230, deg: 90 },
    ];
    // 첫 1/3 100ms, 마지막 1/3 30ms
    expect(thirdsTimeRatio(tr, 0, 230)).toBeCloseTo(0.3, 6);
  });
  it('표본이 부족하면 null', () => expect(thirdsTimeRatio([{ t: 0, deg: 1 }], 0, 10)).toBeNull());
});

describe('bothSidesAngleAt', () => {
  it('오른팔 점수가 0이면 right는 null', () => {
    const f = kpFrame(0, 0, {
      shoulder: { x: 0, y: 0 },
      elbow: { x: 100, y: 0 },
      wrist: { x: 100, y: 100 },
    });
    const r = bothSidesAngleAt([f], ['shoulder', 'elbow', 'wrist'], 0);
    expect(r.left).toBeCloseTo(90, 4);
    expect(r.right).toBeNull();
  });
});

describe('holdPseudoRep', () => {
  it('가운데를 bottomT로 한다', () => {
    expect(holdPseudoRep(1000, 5000)).toEqual({ index: 0, startT: 1000, bottomT: 3000, endT: 5000 });
  });
});
