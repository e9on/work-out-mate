import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { validateSpec, type ExerciseSpec, type View } from '../src/form/spec';
import { HALPE } from '../src/form/halpe';
import { jointIndex } from '../src/form/geometry';
import { holdPseudoRep } from '../src/form/specs/common';
import { HAMMER_CURL_SPEC, DUMBBELL_CURL_SPEC } from '../src/form/specs/curl';
import { DUMBBELL_FLY_SPEC } from '../src/form/specs/dumbbellFly';
import { LATERAL_RAISE_SPEC } from '../src/form/specs/lateralRaise';
import { LUNGE_SPEC } from '../src/form/specs/lunge';
import { PLANK_SPEC } from '../src/form/specs/plank';
import type { RepTiming } from '../src/session/model';
import { kpFrame, type JointPt } from './helpers/kpFrames';

const rad = (d: number) => (d * Math.PI) / 180;
type P = { x: number; y: number };

function judge(spec: ExerciseSpec, view: View, frames: KpFrame[], reps: RepTiming[]) {
  const items = computeRepItems(spec, view, frames, reps);
  return { items, j: judgeSet(spec, view, items, frames, reps) };
}
const by = (j: ReturnType<typeof judge>['j'], id: string) => j.checks.find((c) => c.id === id)!;

/** 한 반복(0~2000ms, 바닥 1000ms) */
const REP: RepTiming = { index: 0, startT: 0, bottomT: 1000, endT: 2000 };
/** 바닥 평탄 구간(±300ms) 안이면 B, 아니면 쉬는 값인 단순 신호 */
const atBottom = (t: number) => Math.abs(t - 1000) <= 300;
const times = (step = 10, end = 2000) => Array.from({ length: end / step + 1 }, (_, i) => i * step);

/** 같은 시각의 두 프레임을 합친다(점수가 있는 점이 이긴다) */
function merge(a: KpFrame, b: KpFrame): KpFrame {
  return { t: a.t, kps: a.kps!.map((k, i) => (b.kps![i]!.score > k.score ? b.kps![i]! : k)) };
}

describe('oppShoulder', () => {
  it('왼쪽이면 오른쪽 어깨, 오른쪽이면 왼쪽 어깨 번호다', () => {
    expect(jointIndex('oppShoulder', 0)).toBe(HALPE.R_SHOULDER);
    expect(jointIndex('oppShoulder', 1)).toBe(HALPE.L_SHOULDER);
  });
});

describe('설정 검증과 구성', () => {
  it('여섯 설정 모두 validateSpec 문제가 없다', () => {
    for (const s of [PLANK_SPEC, LUNGE_SPEC, DUMBBELL_FLY_SPEC, LATERAL_RAISE_SPEC, DUMBBELL_CURL_SPEC, HAMMER_CURL_SPEC]) {
      expect(validateSpec(s)).toEqual([]);
    }
  });
  it('덤벨 컬과 해머 컬은 id·이름만 다르고 항목 목록이 같다', () => {
    expect(DUMBBELL_CURL_SPEC.id).toBe('dumbbellCurl');
    expect(HAMMER_CURL_SPEC.id).toBe('hammerCurl');
    expect(HAMMER_CURL_SPEC.checks).toEqual(DUMBBELL_CURL_SPEC.checks);
    expect(HAMMER_CURL_SPEC.views).toEqual(DUMBBELL_CURL_SPEC.views);
    expect(HAMMER_CURL_SPEC.signal).toEqual(DUMBBELL_CURL_SPEC.signal);
    expect(HAMMER_CURL_SPEC.unilateral).toBe(true);
  });
  it('플랭크는 버티기, 덤벨 플라이 보기는 feet(기본)·head이고 항목이 같다', () => {
    expect(PLANK_SPEC.kind).toBe('hold');
    expect(DUMBBELL_FLY_SPEC.defaultView).toBe('feet');
    expect(DUMBBELL_FLY_SPEC.views.map((v) => v.view)).toEqual(['feet', 'head']);
    expect(DUMBBELL_FLY_SPEC.views[0]!.checks).toEqual(DUMBBELL_FLY_SPEC.views[1]!.checks);
    // 판정 신호는 카메라 높이와 상관없는 위팔 높이각(사용자 정의 trace, 위 +90 → 수평 0 → 아래 −)
    expect(DUMBBELL_FLY_SPEC.signal?.restSide).toBe('high');
    expect(typeof DUMBBELL_FLY_SPEC.signal?.trace).toBe('function');
  });
});

describe('LATERAL_RAISE_SPEC (정면, 양쪽)', () => {
  /** 좌우 어깨 (∓100,0), 엉덩이 어깨 아래 100. 위팔은 몸통에서 deg만큼 벌어짐. 귀는 어깨 위 earDist */
  function frame(t: number, leftDeg: number, rightDeg: number, earDist: number, elbowDeg = 180): KpFrame {
    const one = (side: 0 | 1, deg: number): KpFrame => {
      const sgn = side === 0 ? -1 : 1;
      const sx = sgn * 100;
      const ex = sx + sgn * 100 * Math.sin(rad(deg));
      const ey = 100 * Math.cos(rad(deg));
      // 팔꿈치에서 어깨 쪽 단위벡터를 elbowDeg만큼 돌려 손목 방향을 만든다
      const ux = (sx - ex) / 100;
      const uy = (0 - ey) / 100;
      const r = rad(180 - elbowDeg);
      const wx = ex - 100 * (ux * Math.cos(r) - uy * Math.sin(r));
      const wy = ey - 100 * (ux * Math.sin(r) + uy * Math.cos(r));
      const pts: Partial<Record<'shoulder' | 'hip' | 'elbow' | 'wrist' | 'ear', JointPt>> = {
        shoulder: { x: sx, y: 0 },
        hip: { x: sx, y: 100 },
        elbow: { x: ex, y: ey },
        wrist: { x: wx, y: wy },
        ear: { x: sx, y: -earDist },
      };
      return kpFrame(t, side, pts);
    };
    return merge(one(0, leftDeg), one(1, rightDeg));
  }
  const run = (build: (t: number) => KpFrame) => judge(LATERAL_RAISE_SPEC, 'front', times().map(build), [REP]);

  it('height: 바닥 70도는 걸리고 90도는 걸리지 않는다(판정 단계)', () => {
    const lo = run((t) => frame(t, atBottom(t) ? 70 : 10, atBottom(t) ? 70 : 10, 100));
    const hi = run((t) => frame(t, atBottom(t) ? 90 : 10, atBottom(t) ? 90 : 10, 100));
    expect(by(lo.j, 'height').tier).toBe('judge');
    expect(by(lo.j, 'height').hitIndexes).toEqual([0]);
    expect(by(hi.j, 'height').hitIndexes).toEqual([]);
  });

  it('elbowBent: 바닥 팔꿈치 130도는 걸리고 170도는 걸리지 않는다', () => {
    const bent = run((t) => frame(t, 90, 90, 100, 130));
    const straight = run((t) => frame(t, 90, 90, 100, 170));
    expect(by(bent.j, 'elbowBent').hitIndexes).toEqual([0]);
    expect(by(straight.j, 'elbowBent').hitIndexes).toEqual([]);
  });

  it('shrug: 귀–어깨 거리가 어깨 너비의 0.25만큼 줄면 걸리고 0.025면 걸리지 않는다', () => {
    const shrug = run((t) => frame(t, 90, 90, atBottom(t) ? 50 : 100));
    const calm = run((t) => frame(t, 90, 90, atBottom(t) ? 95 : 100));
    expect(shrug.items[0]!.values.shrug).toBeCloseTo(0.25, 2);
    expect(by(shrug.j, 'shrug').hitIndexes).toEqual([0]);
    expect(by(calm.j, 'shrug').hitIndexes).toEqual([]);
  });

  it('symmetry: 좌우 팔 벌림 차이 25도는 걸리고 5도는 걸리지 않는다', () => {
    const diff = run((t) => frame(t, atBottom(t) ? 90 : 10, atBottom(t) ? 65 : 10, 100));
    const same = run((t) => frame(t, atBottom(t) ? 90 : 10, atBottom(t) ? 85 : 10, 100));
    expect(by(diff.j, 'symmetry').hitIndexes).toEqual([0]);
    expect(by(same.j, 'symmetry').hitIndexes).toEqual([]);
  });

  it('한쪽 팔이 가려지면 symmetry·shrug는 null이라 걸리지 않는다', () => {
    const hideRight = (f: KpFrame): KpFrame => ({
      t: f.t,
      kps: f.kps!.map((k, i) => (i === 6 || i === 8 || i === 10 || i === 12 || i === 4 ? { ...k, score: 0 } : k)),
    });
    const r = run((t) => hideRight(frame(t, 90, 40, 50)));
    expect(by(r.j, 'symmetry').hitIndexes).toEqual([]);
    expect(by(r.j, 'symmetry').judged).toBe(0);
    expect(by(r.j, 'shrug').hitIndexes).toEqual([]);
    expect(by(r.j, 'shrug').judged).toBe(0);
  });
});

describe('LUNGE_SPEC (측면, 한쪽: 가까운 쪽 = 앞다리)', () => {
  /**
   * 왼쪽(가까운 쪽) 발목(200,400), 정강이는 수직에서 앞으로 shinDeg 기욺, 길이 200. 무릎 각도는 kneeDeg.
   * 몸통은 엉덩이에서 수직 torsoDeg 기욺, 길이 300. 발끝·뒤꿈치는 y=400 바닥. 뒷무릎(오른쪽)은 높이 backH, 안 보이면 null.
   */
  function frame(t: number, o: { kneeDeg?: number; shinDeg?: number; torsoDeg?: number; backH?: number | null }): KpFrame {
    const kneeDeg = o.kneeDeg ?? 90;
    const shin = rad(o.shinDeg ?? 10);
    const ankle: P = { x: 200, y: 400 };
    const knee: P = { x: 200 + 200 * Math.sin(shin), y: 400 - 200 * Math.cos(shin) };
    // 무릎에서 발목 쪽 단위벡터를 kneeDeg만큼 돌린 방향에 엉덩이
    const dx = (ankle.x - knee.x) / 200;
    const dy = (ankle.y - knee.y) / 200;
    const k = rad(kneeDeg);
    const hip: P = { x: knee.x + 200 * (dx * Math.cos(k) + dy * Math.sin(k)), y: knee.y + 200 * (-dx * Math.sin(k) + dy * Math.cos(k)) };
    const tau = rad(o.torsoDeg ?? 5);
    const shoulder: P = { x: hip.x + 300 * Math.sin(tau), y: hip.y - 300 * Math.cos(tau) };
    const near = kpFrame(t, 0, {
      ankle,
      knee,
      hip,
      shoulder,
      bigToe: { x: 260, y: 400 },
      heel: { x: 160, y: 400 },
    });
    const far = kpFrame(t, 1, {
      bigToe: { x: 40, y: 400 },
      heel: { x: -60, y: 400 },
      ...(o.backH === null || o.backH === undefined ? {} : { knee: { x: 0, y: 400 - o.backH } }),
    });
    return merge(near, far);
  }
  const run = (o: Parameters<typeof frame>[1], bottomOnly = true) =>
    judge(LUNGE_SPEC, 'side', times().map((t) => frame(t, bottomOnly && !atBottom(t) ? { ...o, kneeDeg: 175, shinDeg: 0 } : o)), [REP]);

  it('depth: 바닥 무릎 130도는 걸리고 90도는 걸리지 않는다', () => {
    expect(by(run({ kneeDeg: 130 }).j, 'depth').hitIndexes).toEqual([0]);
    expect(by(run({ kneeDeg: 90 }).j, 'depth').hitIndexes).toEqual([]);
  });

  it('shortStep: 앞 정강이가 30도 기울면 걸리고 10도면 걸리지 않는다', () => {
    const a = run({ shinDeg: 30 });
    expect(a.items[0]!.values.shortStep).toBeCloseTo(30, 0);
    expect(by(a.j, 'shortStep').hitIndexes).toEqual([0]);
    expect(by(run({ shinDeg: 10 }).j, 'shortStep').hitIndexes).toEqual([]);
  });

  it('shortStep: 정강이가 뒤로 30도 기울면 0이라 걸리지 않는다', () => {
    const r = run({ shinDeg: -30 });
    expect(r.items[0]!.values.shortStep).toBeCloseTo(0, 5);
    expect(by(r.j, 'shortStep').hitIndexes).toEqual([]);
  });

  it('backKnee: 뒷무릎이 정강이 길이의 0.8배 높이면 걸리고 0.3배면 걸리지 않는다', () => {
    const hi = run({ backH: 160 });
    expect(hi.items[0]!.values.backKnee).toBeCloseTo(0.8, 2);
    expect(by(hi.j, 'backKnee').hitIndexes).toEqual([0]);
    expect(by(run({ backH: 60 }).j, 'backKnee').hitIndexes).toEqual([]);
  });

  it('먼 쪽(뒷무릎)이 가려지면 backKnee는 null이고 걸리지 않는다', () => {
    const r = run({ backH: null });
    expect(r.items[0]!.values.backKnee).toBeNull();
    expect(by(r.j, 'backKnee').hitIndexes).toEqual([]);
    expect(by(r.j, 'backKnee').judged).toBe(0);
  });

  it('torsoLean: 몸통 20도 기울면 값 약 20이고 info라 걸리지 않는다', () => {
    const r = run({ torsoDeg: 20 });
    const c = by(r.j, 'torsoLean');
    expect(c.tier).toBe('info');
    expect(c.value).toBeCloseTo(20, 0);
    expect(c.hit).toBe(false);
  });
});

describe('DUMBBELL_FLY_SPEC (feet, 양팔, 부호 있는 높이각)', () => {
  /**
   * 좌우 어깨 (∓100,0). 위팔(길이 100)의 높이각 e: 화면 위쪽을 천장으로 보고 어깨→팔꿈치 방향이
   * 수평(바깥)에서 위로 +, 아래로 −. 팔꿈치 각도는 elbowDeg(손목은 위팔을 그만큼 접은 곳).
   * 엉덩이는 hipY(어깨 기준 화면 y, 기본 없음)에 둔다.
   */
  function frame(t: number, leftE: number, rightE: number | null, elbowDeg = 155, hipY: number | null = null): KpFrame {
    const one = (side: 0 | 1, e: number): KpFrame => {
      const out = side === 0 ? -1 : 1;
      const s: P = { x: out * 100, y: 0 };
      const el: P = { x: s.x + out * 100 * Math.cos(rad(e)), y: -100 * Math.sin(rad(e)) };
      const ux = (s.x - el.x) / 100;
      const uy = (s.y - el.y) / 100;
      const r = rad(180 - elbowDeg);
      const w: P = { x: el.x - 100 * (ux * Math.cos(r) - uy * Math.sin(r)), y: el.y - 100 * (ux * Math.sin(r) + uy * Math.cos(r)) };
      const pts: Record<string, P> = { shoulder: s, elbow: el, wrist: w };
      if (hipY !== null) pts.hip = { x: s.x * 0.6, y: hipY };
      return kpFrame(t, side, pts);
    };
    const left = one(0, leftE);
    return rightE === null ? left : merge(left, one(1, rightE));
  }
  const run = (build: (t: number) => KpFrame) => judge(DUMBBELL_FLY_SPEC, 'feet', times().map(build), [REP]);

  it('depth: 바닥 높이각(도) 좌우 평균. 수평 위 15°는 걸리고 수평 아래 10°는 걸리지 않는다', () => {
    const shallow = run((t) => frame(t, 15, 15));
    const deep = run((t) => frame(t, -10, -10));
    expect(shallow.items[0]!.values.depth).toBeCloseTo(15, 3);
    expect(deep.items[0]!.values.depth).toBeCloseTo(-10, 3);
    expect(by(shallow.j, 'depth').hitIndexes).toEqual([0]);
    expect(by(deep.j, 'depth').hitIndexes).toEqual([]);
  });

  it('depth 문턱 6°(provisional): 수평 위 3°는 봐 주고 9°는 걸린다', () => {
    expect(by(run((t) => frame(t, 3, 3)).j, 'depth').hitIndexes).toEqual([]);
    expect(by(run((t) => frame(t, 9, 9)).j, 'depth').hitIndexes).toEqual([0]);
    const c = DUMBBELL_FLY_SPEC.checks.find((x) => x.id === 'depth')!;
    expect(c.source).toBe('provisional');
  });

  it('depth는 엉덩이 위치(카메라 높이)와 상관없다', () => {
    for (const hipY of [300, -300, 0, 30]) {
      const r = run((t) => frame(t, -10, -10, 155, hipY));
      expect(r.items[0]!.values.depth).toBeCloseTo(-10, 3);
    }
  });

  it('elbowKeep: 팔꿈치 각도가 30도 변하면 걸리고 10도면 걸리지 않는다', () => {
    const wide = run((t) => frame(t, -10, -10, 150 + (30 * t) / 2000));
    const narrow = run((t) => frame(t, -10, -10, 150 + (10 * t) / 2000));
    expect(by(wide.j, 'elbowKeep').hitIndexes).toEqual([0]);
    expect(by(narrow.j, 'elbowKeep').hitIndexes).toEqual([]);
  });

  /** 바닥(높이각 −10°)에 holdMs 동안 머물고 1ms당 1도씩 올라가는 높이각 */
  const elevAt = (t: number, holdMs: number) => Math.min(85, -10 + Math.max(0, Math.abs(t - 1000) - holdMs / 2));

  it('bounce: 높이각 바닥 머묾 40ms는 걸리고 300ms는 걸리지 않는다', () => {
    const quick = run((t) => frame(t, elevAt(t, 40), elevAt(t, 40)));
    const slow = run((t) => frame(t, elevAt(t, 300), elevAt(t, 300)));
    expect(by(quick.j, 'bounce').hitIndexes).toEqual([0]);
    expect(by(slow.j, 'bounce').hitIndexes).toEqual([]);
  });

  it('symmetry: 좌우 높이각 차이. 좌 −10°·우 +10°는 약 20이라 걸리고, −10°·−15°(5)는 걸리지 않는다', () => {
    const straddle = run((t) => frame(t, -10, 10));
    const same = run((t) => frame(t, -10, -15));
    expect(straddle.items[0]!.values.symmetry).toBeCloseTo(20, 3);
    expect(by(straddle.j, 'symmetry').hitIndexes).toEqual([0]);
    expect(by(same.j, 'symmetry').hitIndexes).toEqual([]);
  });

  it('반대 팔이 가려지면 depth·symmetry는 null이라 걸리지 않는다', () => {
    const r = run((t) => frame(t, 20, null));
    for (const id of ['depth', 'symmetry']) {
      expect(by(r.j, id).hitIndexes).toEqual([]);
      expect(by(r.j, id).judged).toBe(0);
    }
  });
});

describe('DUMBBELL_CURL_SPEC / HAMMER_CURL_SPEC (측면, 한쪽)', () => {
  /** 엉덩이(0,300) 고정, 몸통 torsoDeg 기욺(길이 300), 위팔은 몸통선에서 armDeg 벌어짐(길이 200), 팔꿈치 각도 elbowDeg */
  function frame(t: number, elbowDeg: number, armDeg = 5, torsoDeg = 0): KpFrame {
    const tau = rad(torsoDeg);
    const hip: P = { x: 0, y: 300 };
    const shoulder: P = { x: 300 * Math.sin(tau), y: 300 - 300 * Math.cos(tau) };
    // 어깨→엉덩이 단위벡터를 armDeg만큼 돌려 팔꿈치 방향
    const tx = (hip.x - shoulder.x) / 300;
    const ty = (hip.y - shoulder.y) / 300;
    const a = rad(armDeg);
    const elbow: P = { x: shoulder.x + 200 * (tx * Math.cos(a) - ty * Math.sin(a)), y: shoulder.y + 200 * (tx * Math.sin(a) + ty * Math.cos(a)) };
    const ux = (shoulder.x - elbow.x) / 200;
    const uy = (shoulder.y - elbow.y) / 200;
    const r = rad(elbowDeg);
    const wrist: P = { x: elbow.x + 200 * (ux * Math.cos(r) - uy * Math.sin(r)), y: elbow.y + 200 * (ux * Math.sin(r) + uy * Math.cos(r)) };
    return kpFrame(t, 0, { shoulder, elbow, wrist, hip });
  }
  const rep: RepTiming = { index: 0, startT: 0, bottomT: 1000, endT: 2000 };
  const run = (spec: ExerciseSpec, build: (t: number) => KpFrame, r: RepTiming = rep) =>
    judge(spec, 'side', times().map(build), [r]);
  const ramp = (a: number, b: number, t: number) => a + ((b - a) * t) / 2000;

  for (const spec of [DUMBBELL_CURL_SPEC, HAMMER_CURL_SPEC]) {
    describe(spec.id, () => {
      it('bottomExtension: 아래 팔꿈치 150은 걸리고 170은 걸리지 않는다(판정 단계)', () => {
        const bent = run(spec, (t) => frame(t, atBottom(t) ? 50 : 150));
        const ok = run(spec, (t) => frame(t, atBottom(t) ? 50 : 170));
        expect(by(bent.j, 'bottomExtension').tier).toBe('judge');
        expect(by(bent.j, 'bottomExtension').hitIndexes).toEqual([0]);
        expect(by(ok.j, 'bottomExtension').hitIndexes).toEqual([]);
      });

      it('topFlexion: 위 팔꿈치 80은 걸리고 40은 걸리지 않는다', () => {
        expect(by(run(spec, (t) => frame(t, atBottom(t) ? 80 : 170)).j, 'topFlexion').hitIndexes).toEqual([0]);
        expect(by(run(spec, (t) => frame(t, atBottom(t) ? 40 : 170)).j, 'topFlexion').hitIndexes).toEqual([]);
      });

      it('upperArmDrift: 위팔이 몸통선에서 30도 변하면 걸리고 10도면 걸리지 않는다', () => {
        const a = run(spec, (t) => frame(t, 100, ramp(5, 35, t)));
        expect(a.items[0]!.values.upperArmDrift).toBeCloseTo(30, 0);
        expect(by(a.j, 'upperArmDrift').hitIndexes).toEqual([0]);
        expect(by(run(spec, (t) => frame(t, 100, ramp(5, 15, t))).j, 'upperArmDrift').hitIndexes).toEqual([]);
      });

      it('torsoSwing: 몸통이 20도 변하면 걸리고 8도면 걸리지 않는다', () => {
        const a = run(spec, (t) => frame(t, 100, 5, ramp(0, 20, t)));
        expect(a.items[0]!.values.torsoSwing).toBeCloseTo(20, 0);
        expect(by(a.j, 'torsoSwing').hitIndexes).toEqual([0]);
        expect(by(run(spec, (t) => frame(t, 100, 5, ramp(0, 8, t))).j, 'torsoSwing').hitIndexes).toEqual([]);
      });

      // 데이터셋 검토(Ruling 5): topFlexion 60 → 70, descent 500 → 700, bottomExtension 160 → 155
      it('문턱 경계: topFlexion 75는 걸리고 65는 걸리지 않는다', () => {
        expect(by(run(spec, (t) => frame(t, atBottom(t) ? 75 : 170)).j, 'topFlexion').hitIndexes).toEqual([0]);
        expect(by(run(spec, (t) => frame(t, atBottom(t) ? 65 : 170)).j, 'topFlexion').hitIndexes).toEqual([]);
      });
      it('문턱 경계: bottomExtension 152는 걸리고 158은 걸리지 않는다', () => {
        expect(by(run(spec, (t) => frame(t, atBottom(t) ? 50 : 152)).j, 'bottomExtension').hitIndexes).toEqual([0]);
        expect(by(run(spec, (t) => frame(t, atBottom(t) ? 50 : 158)).j, 'bottomExtension').hitIndexes).toEqual([]);
      });
      it('문턱 경계: descent 600ms는 걸리고 800ms는 걸리지 않는다', () => {
        const at = (ms: number) => run(spec, (t) => frame(t, 100), { index: 0, startT: 0, bottomT: 2000 - ms, endT: 2000 });
        expect(by(at(600).j, 'descent').hitIndexes).toEqual([0]);
        expect(by(at(800).j, 'descent').hitIndexes).toEqual([]);
      });

      it('descent: 올림 끝에서 복귀까지 300ms는 걸리고 1000ms는 걸리지 않는다', () => {
        const fast = run(spec, (t) => frame(t, 100), { index: 0, startT: 0, bottomT: 1700, endT: 2000 });
        const slow = run(spec, (t) => frame(t, 100), { index: 0, startT: 0, bottomT: 1000, endT: 2000 });
        expect(by(fast.j, 'descent').hitIndexes).toEqual([0]);
        expect(by(slow.j, 'descent').hitIndexes).toEqual([]);
      });
    });
  }
});

describe('PLANK_SPEC (측면, 버티기)', () => {
  /** 엉덩이(0,0), 어깨(−200,0), 발목은 엉덩이 각 hipDeg. 위팔은 어깨에서 수직 기준 armDeg 기운 방향 길이 100 */
  function frame(t: number, hipDeg: number, armDeg = 5): KpFrame {
    const a = rad(hipDeg);
    return kpFrame(t, 0, {
      hip: { x: 0, y: 0 },
      shoulder: { x: -200, y: 0 },
      ankle: { x: -200 * Math.cos(a), y: -200 * Math.sin(a) },
      elbow: { x: -200 + 100 * Math.sin(rad(armDeg)), y: 100 * Math.cos(rad(armDeg)) },
    });
  }
  const frames = (hipAt: (t: number) => number, armDeg = 5) =>
    Array.from({ length: 61 }, (_, i) => frame(i * 50, hipAt(i * 50), armDeg));
  const run = (f: KpFrame[]) => judge(PLANK_SPEC, 'side', f, [holdPseudoRep(0, 3000)]);

  it('hipShift: 처음 1초 이후 엉덩이 각이 15도 변하면 걸리고 5도면 걸리지 않는다', () => {
    const big = run(frames((t) => (t < 1000 ? 175 : 160)));
    const small = run(frames((t) => (t < 1000 ? 175 : 170)));
    expect(by(big.j, 'hipShift').tier).toBe('guide');
    expect(by(big.j, 'hipShift').hitIndexes).toEqual([0]);
    expect(by(small.j, 'hipShift').hitIndexes).toEqual([]);
  });

  it('elbowUnder: 위팔이 수직에서 30도 기울면 걸리고 10도면 걸리지 않는다', () => {
    const lean = run(frames(() => 178, 30));
    expect(lean.items[0]!.values.elbowUnder).toBeCloseTo(30, 0);
    expect(by(lean.j, 'elbowUnder').hitIndexes).toEqual([0]);
    expect(by(run(frames(() => 178, 10)).j, 'elbowUnder').hitIndexes).toEqual([]);
  });

  it('holdTime은 3초이고 info라 걸리지 않는다', () => {
    const r = run(frames(() => 178));
    expect(r.items[0]!.values.holdTime).toBe(3);
    expect(by(r.j, 'holdTime').hit).toBe(false);
  });
});
