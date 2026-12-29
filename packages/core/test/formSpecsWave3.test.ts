import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { validateSpec, type ExerciseSpec, type Joint } from '../src/form/spec';
import { DEADLIFT_SPEC, ROMANIAN_DEADLIFT_SPEC } from '../src/form/specs/deadlifts';
import { LAT_PULLDOWN_SPEC } from '../src/form/specs/latPulldown';
import { ROPE_PUSHDOWN_SPEC } from '../src/form/specs/ropePushdown';
import { TBAR_ROW_SPEC } from '../src/form/specs/tbarRow';
import type { RepTiming } from '../src/session/model';
import { kpFrame, type JointPt } from './helpers/kpFrames';

const rad = (d: number) => (d * Math.PI) / 180;
type Pts = Partial<Record<Joint, JointPt>>;

function judge(spec: ExerciseSpec, frames: KpFrame[]) {
  const items = computeRepItems(spec, 'side', frames, [REP]);
  return { items, j: judgeSet(spec, 'side', items, [REP]) };
}
const by = (j: ReturnType<typeof judge>['j'], id: string) => j.checks.find((c) => c.id === id)!;

/** 한 반복(0~2000ms, 바닥 1000ms) */
const REP: RepTiming = { index: 0, startT: 0, bottomT: 1000, endT: 2000 };
const times = Array.from({ length: 201 }, (_, i) => i * 10);
/** 모든 프레임이 같은 자세인 세트(왼쪽 = 가까운 쪽) */
const still = (pts: Pts): KpFrame[] => times.map((t) => kpFrame(t, 0, pts));

describe('설정 검증', () => {
  it('다섯 설정 모두 validateSpec 문제가 없다', () => {
    for (const s of [ROPE_PUSHDOWN_SPEC, LAT_PULLDOWN_SPEC, TBAR_ROW_SPEC, ROMANIAN_DEADLIFT_SPEC, DEADLIFT_SPEC]) {
      expect(validateSpec(s)).toEqual([]);
    }
  });
});

/** 어깨 (0,0), 팔꿈치 (0,100), 손목은 팔꿈치 각도 deg */
function elbowPts(deg: number): Pts {
  return {
    shoulder: { x: 0, y: 0 },
    elbow: { x: 0, y: 100 },
    wrist: { x: 100 * Math.sin(rad(deg)), y: 100 - 100 * Math.cos(rad(deg)) },
  };
}

describe('ROPE_PUSHDOWN_SPEC', () => {
  it('stretch: 쉬는 자세 팔꿈치 120도는 걸리고 110도·80도는 걸리지 않는다', () => {
    expect(by(judge(ROPE_PUSHDOWN_SPEC, still(elbowPts(120))).j, 'stretch').hitIndexes).toEqual([0]);
    expect(by(judge(ROPE_PUSHDOWN_SPEC, still(elbowPts(110))).j, 'stretch').hitIndexes).toEqual([]);
    expect(by(judge(ROPE_PUSHDOWN_SPEC, still(elbowPts(80))).j, 'stretch').hitIndexes).toEqual([]);
  });
  it('upperArmForward: 위팔이 몸통에서 45도 벌어지면 걸리고 10도면 걸리지 않는다', () => {
    const pts = (deg: number): Pts => ({
      shoulder: { x: 0, y: 0 },
      hip: { x: 0, y: 300 },
      elbow: { x: 100 * Math.sin(rad(deg)), y: 100 * Math.cos(rad(deg)) },
      wrist: { x: 100 * Math.sin(rad(deg)), y: 100 * Math.cos(rad(deg)) + 100 },
    });
    const hi = judge(ROPE_PUSHDOWN_SPEC, still(pts(45)));
    expect(hi.items[0]!.values.upperArmForward).toBeCloseTo(45, 1);
    expect(by(hi.j, 'upperArmForward').hitIndexes).toEqual([0]);
    expect(by(judge(ROPE_PUSHDOWN_SPEC, still(pts(10))).j, 'upperArmForward').hitIndexes).toEqual([]);
  });
  it('torsoSwing: 몸통이 반복 중 20도 흔들리면 걸린다', () => {
    const sway = (deg: number) => times.map((t) => {
      const a = rad((deg * t) / 2000);
      return kpFrame(t, 0, { shoulder: { x: 300 * Math.sin(a), y: -300 * Math.cos(a) }, hip: { x: 0, y: 0 } });
    });
    expect(by(judge(ROPE_PUSHDOWN_SPEC, sway(20)).j, 'torsoSwing').hitIndexes).toEqual([0]);
    expect(by(judge(ROPE_PUSHDOWN_SPEC, sway(5)).j, 'torsoSwing').hitIndexes).toEqual([]);
  });
});

describe('LAT_PULLDOWN_SPEC behindNeck', () => {
  /** 오른쪽을 보는 얼굴(코가 귀보다 오른쪽). 위팔 길이 100 */
  const pts = (wristX: number, over: Pts = {}): Pts => ({
    shoulder: { x: 0, y: 0 },
    elbow: { x: 0, y: 100 },
    wrist: { x: wristX, y: 100 },
    ear: { x: 0, y: -60 },
    nose: { x: 30, y: -55 },
    ...over,
  });
  it('손목이 귀보다 뒤(−50)면 값 −0.5로 걸리고 앞(+50)이면 걸리지 않는다', () => {
    const back = judge(LAT_PULLDOWN_SPEC, still(pts(-50)));
    expect(back.items[0]!.values.behindNeck).toBeCloseTo(-0.5, 2);
    expect(by(back.j, 'behindNeck').hitIndexes).toEqual([0]);
    expect(by(judge(LAT_PULLDOWN_SPEC, still(pts(50))).j, 'behindNeck').hitIndexes).toEqual([]);
  });
  it('왼쪽을 보면 부호가 뒤집힌다(손목이 오른쪽이면 뒤)', () => {
    const left = (wx: number) => still(pts(wx, { nose: { x: -30, y: -55 } }));
    expect(by(judge(LAT_PULLDOWN_SPEC, left(50)).j, 'behindNeck').hitIndexes).toEqual([0]);
    expect(by(judge(LAT_PULLDOWN_SPEC, left(-50)).j, 'behindNeck').hitIndexes).toEqual([]);
  });
  it('코가 안 보이면 null이고 걸리지 않는다', () => {
    const r = judge(LAT_PULLDOWN_SPEC, still(pts(-50, { nose: { x: 30, y: -55, score: 0 } })));
    expect(r.items[0]!.values.behindNeck).toBeNull();
    expect(by(r.j, 'behindNeck').hitIndexes).toEqual([]);
    expect(by(r.j, 'behindNeck').judged).toBe(0);
  });
  it('귀가 안 보이면 null이다', () => {
    const r = judge(LAT_PULLDOWN_SPEC, still(pts(-50, { ear: { x: 0, y: -60, score: 0 } })));
    expect(r.items[0]!.values.behindNeck).toBeNull();
    expect(by(r.j, 'behindNeck').hit).toBe(false);
  });
  it('topExtension: 위에서 팔꿈치 140도는 걸리고 170도는 걸리지 않는다', () => {
    expect(by(judge(LAT_PULLDOWN_SPEC, still(elbowPts(140))).j, 'topExtension').hitIndexes).toEqual([0]);
    expect(by(judge(LAT_PULLDOWN_SPEC, still(elbowPts(170))).j, 'topExtension').hitIndexes).toEqual([]);
  });
});

describe('TBAR_ROW_SPEC pullHeight', () => {
  /** 팔꿈치 (±50,100) → 위팔 길이 */
  const UPPER_ARM = Math.hypot(50, 100);
  /** 몸통선은 x=0 수직, 얼굴은 오른쪽. 팔꿈치 x가 음수면 선 뒤 */
  const pts = (elbowX: number, over: Pts = {}): Pts => ({
    shoulder: { x: 0, y: 0 },
    hip: { x: 0, y: 300 },
    elbow: { x: elbowX, y: 100 },
    wrist: { x: elbowX, y: 200 },
    ear: { x: 0, y: -60 },
    nose: { x: 30, y: -55 },
    ...over,
  });
  it('팔꿈치가 선 뒤(+)로 넘으면 걸리지 않고, 선 앞이면 걸린다', () => {
    const behind = judge(TBAR_ROW_SPEC, still(pts(-50)));
    expect(behind.items[0]!.values.pullHeight).toBeCloseTo(50 / UPPER_ARM, 2);
    expect(by(behind.j, 'pullHeight').hitIndexes).toEqual([]);
    const front = judge(TBAR_ROW_SPEC, still(pts(50)));
    expect(front.items[0]!.values.pullHeight).toBeCloseTo(-50 / UPPER_ARM, 2);
    expect(by(front.j, 'pullHeight').hitIndexes).toEqual([0]);
  });
  it('코가 안 보이면 발끝–뒤꿈치로 앞쪽을 정한다', () => {
    const feet: Pts = { bigToe: { x: 40, y: 400 }, heel: { x: -10, y: 400 } };
    const r = judge(TBAR_ROW_SPEC, still(pts(50, { nose: { x: 30, y: -55, score: 0 }, ...feet })));
    expect(r.items[0]!.values.pullHeight).toBeCloseTo(-50 / UPPER_ARM, 2);
  });
  it('앞쪽을 알 수 없으면 null이다', () => {
    const r = judge(TBAR_ROW_SPEC, still(pts(50, { nose: { x: 30, y: -55, score: 0 } })));
    expect(r.items[0]!.values.pullHeight).toBeNull();
    expect(by(r.j, 'pullHeight').hitIndexes).toEqual([]);
  });
  it('숙인 몸통(어깨 (100,0), 엉덩이 (0,50))에서 당기면 안 걸리고 못 당기면 걸린다', () => {
    const bent = (elbow: { x: number; y: number }): Pts => ({
      shoulder: { x: 100, y: 0 },
      hip: { x: 0, y: 50 },
      elbow,
      wrist: { x: elbow.x, y: elbow.y + 50 },
      ear: { x: 110, y: -20 },
      nose: { x: 140, y: -10 },
    });
    // 선의 법선(앞쪽 = 오른쪽 아래) 성분: 당김 (60,-40) → 뒤로 약 0.95, 못 당김 (100,100) → 앞으로 약 0.89
    const pulled = judge(TBAR_ROW_SPEC, still(bent({ x: 60, y: -40 })));
    expect(pulled.items[0]!.values.pullHeight).toBeGreaterThan(0.9);
    expect(by(pulled.j, 'pullHeight').hitIndexes).toEqual([]);
    const slack = judge(TBAR_ROW_SPEC, still(bent({ x: 100, y: 100 })));
    expect(slack.items[0]!.values.pullHeight).toBeCloseTo(-0.894, 2);
    expect(by(slack.j, 'pullHeight').hitIndexes).toEqual([0]);
  });
  it('몸통이 수평에서 11도 이내면 pullHeight는 null이다', () => {
    // 어깨 (300,0), 엉덩이 (0,30): 수평에서 약 5.7도
    const r = judge(TBAR_ROW_SPEC, still({
      shoulder: { x: 300, y: 0 }, hip: { x: 0, y: 30 }, elbow: { x: 280, y: 100 }, wrist: { x: 280, y: 200 },
      ear: { x: 310, y: -20 }, nose: { x: 340, y: -10 },
    }));
    expect(r.items[0]!.values.pullHeight).toBeNull();
    expect(by(r.j, 'pullHeight').hitIndexes).toEqual([]);
  });
  // 데이터셋 검토(Ruling 5)로 15 → 30
  it('torsoChange 경계: 몸통이 반복 중 35도 변하면 걸리고 25도면 걸리지 않는다', () => {
    const sway = (deg: number) => times.map((t) => {
      const a = rad(45 + (deg * t) / 2000);
      return kpFrame(t, 0, { shoulder: { x: 300 * Math.sin(a), y: -300 * Math.cos(a) }, hip: { x: 0, y: 0 } });
    });
    expect(by(judge(TBAR_ROW_SPEC, sway(35)).j, 'torsoChange').hitIndexes).toEqual([0]);
    expect(by(judge(TBAR_ROW_SPEC, sway(25)).j, 'torsoChange').hitIndexes).toEqual([]);
  });
  it('bottomExtension: 아래에서 팔꿈치 140도는 걸린다', () => {
    expect(by(judge(TBAR_ROW_SPEC, still(elbowPts(140))).j, 'bottomExtension').hitIndexes).toEqual([0]);
  });
});

/** 엉덩이 (0,0), 무릎 (0,100), 어깨는 엉덩이 각도, 발목은 무릎 각도 */
function legPts(hipDeg: number, kneeDeg: number): Pts {
  return {
    hip: { x: 0, y: 0 },
    knee: { x: 0, y: 100 },
    shoulder: { x: 100 * Math.sin(rad(hipDeg)), y: 100 * Math.cos(rad(hipDeg)) },
    ankle: { x: 100 * Math.sin(rad(kneeDeg)), y: 100 - 100 * Math.cos(rad(kneeDeg)) },
  };
}

describe('ROMANIAN_DEADLIFT_SPEC', () => {
  it('kneeBend: 바닥에서 무릎 130도는 걸리고 155도는 걸리지 않는다', () => {
    expect(by(judge(ROMANIAN_DEADLIFT_SPEC, still(legPts(120, 130))).j, 'kneeBend').hitIndexes).toEqual([0]);
    expect(by(judge(ROMANIAN_DEADLIFT_SPEC, still(legPts(120, 155))).j, 'kneeBend').hitIndexes).toEqual([]);
  });
  /** 무릎 (0,100), 발목 (0,200) → 정강이 100. 발 중앙 x=0 */
  const barPts = (wristX: number, wristY: number): Pts => ({
    knee: { x: 0, y: 100 },
    ankle: { x: 0, y: 200 },
    bigToe: { x: 40, y: 210 },
    heel: { x: -40, y: 210 },
    wrist: { x: wristX, y: wristY },
  });
  it('depth: 손목이 무릎 위(−0.5)면 걸리고 아래(+0.5)면 걸리지 않는다', () => {
    const up = judge(ROMANIAN_DEADLIFT_SPEC, still(barPts(0, 50)));
    expect(up.items[0]!.values.depth).toBeCloseTo(-0.5, 2);
    expect(by(up.j, 'depth').hitIndexes).toEqual([0]);
    expect(by(judge(ROMANIAN_DEADLIFT_SPEC, still(barPts(0, 150))).j, 'depth').hitIndexes).toEqual([]);
  });
  it('barDistance: 손목이 발 중앙에서 정강이의 0.6배면 걸리고 0.2배면 걸리지 않는다', () => {
    const far = judge(ROMANIAN_DEADLIFT_SPEC, still(barPts(60, 150)));
    expect(far.items[0]!.values.barDistance).toBeCloseTo(0.6, 2);
    expect(by(far.j, 'barDistance').hitIndexes).toEqual([0]);
    expect(by(judge(ROMANIAN_DEADLIFT_SPEC, still(barPts(20, 150))).j, 'barDistance').hitIndexes).toEqual([]);
  });
  it('발 점이 안 보이면 barDistance는 null이다', () => {
    const r = judge(ROMANIAN_DEADLIFT_SPEC, still({ ...barPts(60, 150), bigToe: { x: 40, y: 210, score: 0 } }));
    expect(r.items[0]!.values.barDistance).toBeNull();
    expect(by(r.j, 'barDistance').hitIndexes).toEqual([]);
  });
  // 데이터셋 검토(Ruling 5)로 3000 → 2500. 엉덩이 175 → 95를 D ms에 직선으로 내리면 15° 보정 뒤 값은 D × 65/80
  it('descent 경계: 보정 뒤 2200ms는 걸리고 2800ms는 걸리지 않는다', () => {
    const at = (valueMs: number) => {
      const D = Math.round((valueMs * 80) / 65);
      const f = Array.from({ length: Math.floor((D + 1000) / 10) + 1 }, (_, i) => i * 10).map((t) =>
        kpFrame(t, 0, legPts(175 - 80 * Math.min(1, t / D), 165)),
      );
      const rep: RepTiming = { index: 0, startT: 0, bottomT: D, endT: D + 1000 };
      const items = computeRepItems(ROMANIAN_DEADLIFT_SPEC, 'side', f, [rep]);
      return { items, j: judgeSet(ROMANIAN_DEADLIFT_SPEC, 'side', items, [rep]) };
    };
    const fast = at(2200);
    expect(fast.items[0]!.values.descent).toBeGreaterThan(2100);
    expect(fast.items[0]!.values.descent).toBeLessThan(2300);
    expect(by(fast.j, 'descent').hitIndexes).toEqual([0]);
    expect(by(at(2800).j, 'descent').hitIndexes).toEqual([]);
  });
  it('lockout: 위에서 엉덩이 150도는 걸리고 175도는 걸리지 않는다', () => {
    expect(by(judge(ROMANIAN_DEADLIFT_SPEC, still(legPts(150, 170))).j, 'lockout').hitIndexes).toEqual([0]);
    expect(by(judge(ROMANIAN_DEADLIFT_SPEC, still(legPts(175, 170))).j, 'lockout').hitIndexes).toEqual([]);
  });
});

describe('DEADLIFT_SPEC (바닥이 쉬는 자세)', () => {
  it('lockout은 반대쪽 끝(bottom = 선 자세)에서 본다: 그때 엉덩이 150도면 걸리고, 바닥 각도는 보지 않는다', () => {
    // 시작(바닥) 90도 → 1000ms(선 자세)에 hipAt
    const lift = (hipAt: number) => times.map((t) => kpFrame(t, 0, legPts(90 + (hipAt - 90) * Math.min(1, t / 1000), 170)));
    expect(by(judge(DEADLIFT_SPEC, lift(150)).j, 'lockout').hitIndexes).toEqual([0]);
    expect(by(judge(DEADLIFT_SPEC, lift(175)).j, 'lockout').hitIndexes).toEqual([]);
  });
  it('barDistance는 바닥(startT)에서 잰다', () => {
    // 0ms(바닥)에는 손목이 발 중앙에서 0.6배, 1000ms(선 자세)에는 0
    const f = times.map((t) => kpFrame(t, 0, {
      knee: { x: 0, y: 100 }, ankle: { x: 0, y: 200 }, bigToe: { x: 40, y: 210 }, heel: { x: -40, y: 210 },
      wrist: { x: t < 500 ? 60 : 0, y: 150 },
    }));
    const r = judge(DEADLIFT_SPEC, f);
    expect(r.items[0]!.values.barDistance).toBeCloseTo(0.6, 2);
    expect(by(r.j, 'barDistance').hitIndexes).toEqual([0]);
  });
});

describe('DEADLIFT_SPEC hipsFirst', () => {
  /** 바닥(쉬는 자세, startT 0ms)에서 300ms까지 직선으로 증가한 뒤 유지. 계산 구간은 [0, 0.3·1000] */
  const ramp = (a: number, inc: number, t: number) => a + inc * Math.min(1, Math.max(0, t / 300));
  const lift = (hip: [number, number], knee: [number, number]) =>
    times.map((t) => kpFrame(t, 0, legPts(ramp(hip[0], hip[1], t), ramp(knee[0], knee[1], t))));

  // startT 창(±150ms)이 0ms 앞으로는 표본이 없어 오르는 중간 값이 섞이므로, 측정 증가량은 약 3/4이다
  it('무릎만 펴지고 엉덩이 증가가 작으면(+12, 무릎 +60) 비율 5라 걸린다', () => {
    const r = judge(DEADLIFT_SPEC, lift([90, 12], [100, 60]));
    expect(r.items[0]!.values.hipsFirst).toBeCloseTo(5, 1);
    expect(by(r.j, 'hipsFirst').hitIndexes).toEqual([0]);
  });
  it('엉덩이가 함께 펴지면(+40, 무릎 +10) 걸리지 않는다', () => {
    const r = judge(DEADLIFT_SPEC, lift([90, 40], [150, 10]));
    expect(r.items[0]!.values.hipsFirst).toBeCloseTo(0.25, 2);
    expect(by(r.j, 'hipsFirst').hitIndexes).toEqual([]);
  });
  it('엉덩이 증가가 5도 미만이면 null이다', () => {
    const r = judge(DEADLIFT_SPEC, lift([90, 3], [120, 30]));
    expect(r.items[0]!.values.hipsFirst).toBeNull();
    expect(by(r.j, 'hipsFirst').judged).toBe(0);
  });
});
