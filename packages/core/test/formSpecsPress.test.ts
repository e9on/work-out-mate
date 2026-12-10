import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { Kp2, KpFrame } from '../src/form/halpe';
import { validateSpec, type Joint } from '../src/form/spec';
import { DUMBBELL_BENCH_SPEC } from '../src/form/specs/dumbbellBench';
import { PUSHUP_SPEC } from '../src/form/specs/pushup';
import type { RepTiming } from '../src/session/model';
import { kpFrame, type JointPt } from './helpers/kpFrames';

type RepOpt = { bottomDeg: number; holdMs?: number; hipY?: number; kneeDeg?: number };

const rad = (d: number) => (d * Math.PI) / 180;

/** 한 시점의 측면 몸: 어깨(0,0) 팔꿈치(100,0) 손목은 팔꿈치 각도로, 엉덩이(100,hipY) 무릎(150,0) 발목은 무릎 각도로 */
function pose(t: number, elbowDeg: number, hipY: number, kneeDeg: number, side: 0 | 1 = 0): KpFrame {
  const pts: Partial<Record<Joint, JointPt>> = {
    shoulder: { x: 0, y: 0 },
    elbow: { x: 100, y: 0 },
    wrist: { x: 100 + 100 * Math.cos(Math.PI - rad(elbowDeg)), y: 100 * Math.sin(Math.PI - rad(elbowDeg)) },
    hip: { x: 100, y: hipY },
    knee: { x: 150, y: 0 },
    ankle: { x: 150 - 50 * Math.cos(rad(kneeDeg)), y: 50 * Math.sin(rad(kneeDeg)) },
  };
  return kpFrame(t, side, pts);
}

/**
 * 반복 n개. 팔꿈치 각도는 170에서 시작해 바닥 값에서 holdMs 동안 머물고 돌아온다.
 * 바닥 평탄 구간 밖에서는 1ms당 1도로 바로 벗어난다(머문 시간 측정을 또렷하게 하려는 합성값).
 */
function makeSet(opts: RepOpt[], step = 10, side: 0 | 1 = 0) {
  const frames: KpFrame[] = [];
  const reps: RepTiming[] = [];
  opts.forEach((o, i) => {
    const startT = i * 3000;
    const bottomT = startT + 1000;
    const endT = startT + 2000;
    const hold = o.holdMs ?? 400;
    for (let t = startT; t <= endT; t += step) {
      const over = Math.max(0, Math.abs(t - bottomT) - hold / 2);
      const deg = Math.min(170, o.bottomDeg + over);
      frames.push(pose(t, deg, o.hipY ?? 0, o.kneeDeg ?? 180, side));
    }
    reps.push({ index: i, startT, bottomT, endT });
  });
  return { frames, reps };
}

function judge(spec: typeof PUSHUP_SPEC, view: 'side' | 'feet', frames: KpFrame[], reps: RepTiming[]) {
  const items = computeRepItems(spec, view, frames, reps);
  return judgeSet(spec, view, items, frames, reps);
}
const by = (j: ReturnType<typeof judge>, id: string) => j.checks.find((c) => c.id === id)!;

describe('설정 검증', () => {
  it('두 설정 모두 문제가 없다', () => {
    expect(validateSpec(PUSHUP_SPEC)).toEqual([]);
    expect(validateSpec(DUMBBELL_BENCH_SPEC)).toEqual([]);
  });
  it('signal은 둘 다 어깨-팔꿈치-손목, restSide high', () => {
    const sig = { joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' };
    expect(PUSHUP_SPEC.signal).toEqual(sig);
    expect(DUMBBELL_BENCH_SPEC.signal).toEqual(sig);
  });
});

describe('PUSHUP_SPEC', () => {
  it('5회 중 팔꿈치가 120인 반복만 depth에 걸리고 판정 단계다', () => {
    const { frames, reps } = makeSet([90, 95, 120, 90, 90].map((d) => ({ bottomDeg: d })));
    const d = by(judge(PUSHUP_SPEC, 'side', frames, reps), 'depth');
    expect(d.tier).toBe('judge');
    expect(d.hitIndexes).toEqual([2]);
    expect(d.judged).toBe(5);
  });

  // bodyLine은 각도 기준(2026-12-04 전환): |180 − 어깨–엉덩이–발목 각도| > 15. 어깨(0,0)-발목(200,0), 엉덩이(100,hipY)
  it('엉덩이가 20도 처진 반복만 bodyLine에 걸리고 5도는 걸리지 않는다', () => {
    const hipFor = (devDeg: number) => 100 / Math.tan(rad((180 - devDeg) / 2));
    const { frames, reps } = makeSet([{ bottomDeg: 90 }, { bottomDeg: 90, hipY: hipFor(20) }, { bottomDeg: 90, hipY: hipFor(5) }]);
    const b = by(judge(PUSHUP_SPEC, 'side', frames, reps), 'bodyLine');
    expect(b.hitIndexes).toEqual([1]);
  });

  // 데이터셋 검토(Ruling 5)로 15 → 12
  it('bodyLine 문턱은 각도 12도(임시값)다', () => {
    const c = PUSHUP_SPEC.checks.find((x) => x.id === 'bodyLine')!;
    expect(c).toMatchObject({ op: 'gt', threshold: 12, source: 'provisional', tier: 'guide' });
  });

  it('bodyLine 경계: 13.5도 처짐은 걸리고 10.5도는 걸리지 않는다', () => {
    const hipFor = (devDeg: number) => 100 / Math.tan(rad((180 - devDeg) / 2));
    const { frames, reps } = makeSet([{ bottomDeg: 90, hipY: hipFor(13.5) }, { bottomDeg: 90, hipY: hipFor(10.5) }]);
    expect(by(judge(PUSHUP_SPEC, 'side', frames, reps), 'bodyLine').hitIndexes).toEqual([0]);
  });

  it('엉덩이가 솟아도 절댓값이라 bodyLine에 걸린다', () => {
    const { frames, reps } = makeSet([{ bottomDeg: 90, hipY: -26 }, { bottomDeg: 90 }]);
    expect(by(judge(PUSHUP_SPEC, 'side', frames, reps), 'bodyLine').hitIndexes).toEqual([0]);
  });

  it('무릎 각도 중앙값 100이면 knees 값이 100이고 걸리지 않는다(info)', () => {
    const { frames, reps } = makeSet(Array.from({ length: 5 }, () => ({ bottomDeg: 90, kneeDeg: 100 })));
    const k = by(judge(PUSHUP_SPEC, 'side', frames, reps), 'knees');
    expect(k.tier).toBe('info');
    expect(k.value).toBeCloseTo(100, 3);
    expect(k.hit).toBe(false);
  });
});

describe('DUMBBELL_BENCH_SPEC', () => {
  it('바닥 머묾 40ms인 반복만 bounce에 걸리고 300ms는 걸리지 않는다', () => {
    const { frames, reps } = makeSet([
      { bottomDeg: 90, holdMs: 40 },
      { bottomDeg: 90, holdMs: 300 },
    ]);
    const b = by(judge(DUMBBELL_BENCH_SPEC, 'side', frames, reps), 'bounce');
    expect(b.hitIndexes).toEqual([0]);
  });

  /** 왼쪽·오른쪽 프레임을 합친다. right가 null이면 오른쪽은 가려진 것 */
  function bothArms(leftDeg: number, rightDeg: number | null): { frames: KpFrame[]; reps: RepTiming[] } {
    const { frames: lf, reps } = makeSet([{ bottomDeg: leftDeg }, { bottomDeg: leftDeg }]);
    if (rightDeg === null) return { frames: lf, reps };
    const { frames: rf } = makeSet([{ bottomDeg: rightDeg }, { bottomDeg: rightDeg }], 10, 1);
    const frames = lf.map((f, i) => ({
      t: f.t,
      kps: f.kps!.map((k, j): Kp2 => (rf[i]!.kps![j]!.score > k.score ? rf[i]!.kps![j]! : k)),
    }));
    return { frames, reps };
  }

  it('발 쪽 보기에서 좌우 팔꿈치 차이가 크면 symmetry에 걸린다', () => {
    const { frames, reps } = bothArms(90, 120);
    const s = by(judge(DUMBBELL_BENCH_SPEC, 'feet', frames, reps), 'symmetry');
    expect(s.hitIndexes).toEqual([0, 1]);
  });

  it('발 쪽 보기에서 좌우 차이가 작으면 걸리지 않는다', () => {
    const { frames, reps } = bothArms(90, 95);
    const s = by(judge(DUMBBELL_BENCH_SPEC, 'feet', frames, reps), 'symmetry');
    expect(s.hit).toBe(false);
    expect(s.judged).toBe(2);
  });

  it('오른팔이 가려지면 symmetry는 lowScore이고 걸림이 아니다', () => {
    const { frames, reps } = bothArms(90, null);
    const s = by(judge(DUMBBELL_BENCH_SPEC, 'feet', frames, reps), 'symmetry');
    expect(s.skipped).toBe('lowScore');
    expect(s.judged).toBe(0);
    expect(s.hit).toBe(false);
    expect(s.hitIndexes).toEqual([]);
  });

  it('측면 보기 결과에는 symmetry가 없다', () => {
    const { frames, reps } = makeSet([{ bottomDeg: 90 }]);
    const ids = judge(DUMBBELL_BENCH_SPEC, 'side', frames, reps).checks.map((c) => c.id);
    expect(ids).toEqual(['depth', 'bounce', 'descent', 'lockout', 'fatigue']);
  });
});
