import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { specFor, validateSpec, type ExerciseSpec, type Joint, type View } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { isUnilateral } from '../src/exercises/equipment';
import { BULGARIAN_SPLIT_SQUAT_SPEC } from '../src/form/specs/bulgarianSplitSquat';
import { HIP_THRUST_SPEC } from '../src/form/specs/hipThrust';
import { LUNGE_SPEC } from '../src/form/specs/lunge';
import { ONE_ARM_ROW_SPEC } from '../src/form/specs/oneArmRow';
import { OVERHEAD_PRESS_SPEC } from '../src/form/specs/overheadPress';
import { OVERHEAD_TRICEPS_EXTENSION_SPEC } from '../src/form/specs/overheadTricepsExtension';
import { SHOULDER_PRESS_SPEC } from '../src/form/specs/shoulderPress';
import type { RepTiming } from '../src/session/model';
import { kpFrame, type JointPt } from './helpers/kpFrames';

const rad = (d: number) => (d * Math.PI) / 180;
type Pts = Partial<Record<Joint, JointPt>>;
type P = { x: number; y: number };

/** 한 반복(0~2000ms, 반대 끝 1000ms) */
const REP: RepTiming = { index: 0, startT: 0, bottomT: 1000, endT: 2000 };
const times = Array.from({ length: 201 }, (_, i) => i * 10);

function judge(spec: ExerciseSpec, view: View, frames: KpFrame[], reps: RepTiming[] = [REP]) {
  const items = computeRepItems(spec, view, frames, reps);
  return { items, j: judgeSet(spec, view, items, frames, reps) };
}
const by = (j: ReturnType<typeof judge>['j'], id: string) => j.checks.find((c) => c.id === id)!;
/** 걸린 항목 id(info는 걸리지 않으므로 judge·guide만 나온다) */
const hitIds = (j: ReturnType<typeof judge>['j']) => j.checks.filter((c) => c.hitIndexes.length > 0).map((c) => c.id);

/**
 * 쉬는 자세(0~300ms, 1700ms~) rest, 반대 끝(700~1300ms) end, 그 사이는 직선.
 * 반복 값 창(±150ms)이 startT에서는 rest, bottomT에서는 end만 보게 한다.
 */
const wave = (rest: number, end: number) => (t: number) => {
  const u = t <= 300 || t >= 1700 ? 0 : t >= 700 && t <= 1300 ? 1 : t < 700 ? (t - 300) / 400 : (1700 - t) / 400;
  return rest + (end - rest) * u;
};

/**
 * 어깨 S에서 위팔이 수평 위로 elev도(화면 위가 +) 방향으로 길이 100, 팔꿈치 각도 elbowDeg로 손목을 놓는다.
 * 앞쪽은 +x.
 */
function arm(S: P, elev: number, elbowDeg: number): Pts {
  const E = { x: S.x + 100 * Math.cos(rad(elev)), y: S.y - 100 * Math.sin(rad(elev)) };
  // 팔꿈치 → 어깨 방향을 elbowDeg만큼 돌린 방향이 팔꿈치 → 손목
  const ux = S.x - E.x, uy = S.y - E.y;
  const n = Math.hypot(ux, uy);
  const a = rad(elbowDeg);
  const wx = (ux * Math.cos(a) - uy * Math.sin(a)) / n, wy = (ux * Math.sin(a) + uy * Math.cos(a)) / n;
  return { shoulder: S, elbow: E, wrist: { x: E.x + 100 * wx, y: E.y + 100 * wy } };
}

/** 엉덩이 H에서 무릎은 아래 100, 발목은 무릎 각도 kneeDeg */
function leg(H: P, kneeDeg: number): Pts {
  const K = { x: H.x, y: H.y + 100 };
  return { hip: H, knee: K, ankle: { x: K.x + 100 * Math.sin(rad(kneeDeg)), y: K.y - 100 * Math.cos(rad(kneeDeg)) } };
}

/** 몸통이 수직에서 lean도 기운 측면 몸. 엉덩이 (0,300), 어깨는 엉덩이에서 300 */
function sideBody(o: { elev: number; elbow: number; knee?: number; lean?: number }): Pts {
  const lean = o.lean ?? 0;
  const H = { x: 0, y: 300 };
  const S = { x: H.x + 300 * Math.sin(rad(lean)), y: H.y - 300 * Math.cos(rad(lean)) };
  return { ...arm(S, o.elev, o.elbow), ...leg(H, o.knee ?? 178) };
}

/** 양쪽 점을 함께 가진 정면 프레임(왼쪽 0, 오른쪽 1) */
function twoSides(t: number, left: Pts, right: Pts): KpFrame {
  const a = kpFrame(t, 0, left);
  const b = kpFrame(t, 1, right);
  return { t, kps: a.kps!.map((k, i) => (b.kps![i]!.score > 0 ? b.kps![i]! : k)) };
}

describe('설정 검증', () => {
  it('세 설정 모두 validateSpec 문제가 없다', () => {
    for (const s of [SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC]) {
      expect(validateSpec(s), s.id).toEqual([]);
    }
  });
  it('표의 항목·촬영 방향·신호를 그대로 가진다', () => {
    expect(SHOULDER_PRESS_SPEC.label).toBe('덤벨 숄더 프레스');
    expect(SHOULDER_PRESS_SPEC.views).toEqual([{ view: 'front', checks: ['depth', 'lockout', 'symmetry', 'fatigue'] }]);
    expect(SHOULDER_PRESS_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'low' });
    expect(OVERHEAD_PRESS_SPEC.label).toBe('바벨 오버헤드 프레스');
    expect(OVERHEAD_PRESS_SPEC.equipment).toBe('barbell');
    expect(OVERHEAD_PRESS_SPEC.views).toEqual([{ view: 'side', checks: ['lockout', 'kneeDip', 'descent', 'torsoLean', 'fatigue'] }]);
    expect(OVERHEAD_PRESS_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'low' });
    expect(OVERHEAD_TRICEPS_EXTENSION_SPEC.label).toBe('오버헤드 트라이셉스 익스텐션');
    expect(OVERHEAD_TRICEPS_EXTENSION_SPEC.views).toEqual([{ view: 'side', checks: ['stretch', 'upperArmDrift', 'fatigue'] }]);
    expect(OVERHEAD_TRICEPS_EXTENSION_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' });
    for (const s of [SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC]) {
      expect(s.unilateral, s.id).toBe(false);
      expect(s.checks.find((c) => c.id === 'fatigue'), s.id).toEqual({
        id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4,
      });
    }
  });
  it('source 정리: 오버헤드 트라이셉스 stretch만 paper, 나머지는 provisional', () => {
    const paper = (s: ExerciseSpec) => s.checks.filter((c) => c.source === 'paper').map((c) => c.id);
    expect(paper(SHOULDER_PRESS_SPEC)).toEqual([]);
    expect(paper(OVERHEAD_PRESS_SPEC)).toEqual([]);
    expect(paper(OVERHEAD_TRICEPS_EXTENSION_SPEC)).toEqual(['stretch']);
  });
});

describe('SHOULDER_PRESS_SPEC(정면, 쉬는 자세 = 어깨 높이)', () => {
  /** 양팔 모두 쉬는 자세 rest(왼)·restR(오), 맨 위 end */
  const set = (o: { rest?: number; restR?: number; end?: number }) => {
    const l = wave(o.rest ?? 90, o.end ?? 172);
    const r = wave(o.restR ?? o.rest ?? 90, o.end ?? 172);
    return times.map((t) => twoSides(t, arm({ x: 100, y: 0 }, 0, l(t)), arm({ x: -100, y: 0 }, 0, r(t))));
  };
  it('바른 반복은 어느 항목에도 걸리지 않는다', () => {
    const r = judge(SHOULDER_PRESS_SPEC, 'front', set({}));
    expect(r.items[0]!.values.depth).toBeCloseTo(90, 0);
    expect(r.items[0]!.values.lockout).toBeCloseTo(172, 0);
    expect(r.items[0]!.values.symmetry).toBeCloseTo(0, 1);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('depth: 쉬는 자세 팔꿈치 120도면 걸린다(기준 100 초과)', () => {
    expect(by(judge(SHOULDER_PRESS_SPEC, 'front', set({ rest: 120 })).j, 'depth').hitIndexes).toEqual([0]);
  });
  it('lockout: 맨 위 팔꿈치 140도면 걸린다(기준 160 미만)', () => {
    expect(by(judge(SHOULDER_PRESS_SPEC, 'front', set({ end: 140 })).j, 'lockout').hitIndexes).toEqual([0]);
  });
  it('symmetry: 쉬는 자세 좌우 팔꿈치가 25도 다르면 걸리고 10도면 걸리지 않는다', () => {
    const big = judge(SHOULDER_PRESS_SPEC, 'front', set({ rest: 90, restR: 115 }));
    expect(big.items[0]!.values.symmetry).toBeCloseTo(25, 0);
    expect(by(big.j, 'symmetry').hitIndexes).toEqual([0]);
    expect(by(judge(SHOULDER_PRESS_SPEC, 'front', set({ rest: 90, restR: 100 })).j, 'symmetry').hitIndexes).toEqual([]);
  });
  it('symmetry: 한쪽 팔이 안 보이면 null이고 걸리지 않는다', () => {
    const f = times.map((t) => kpFrame(t, 0, arm({ x: 100, y: 0 }, 0, wave(90, 172)(t))));
    const r = judge(SHOULDER_PRESS_SPEC, 'front', f);
    expect(r.items[0]!.values.symmetry).toBeNull();
    expect(by(r.j, 'symmetry').judged).toBe(0);
  });
});

describe('OVERHEAD_PRESS_SPEC(측면, 쉬는 자세 = 쇄골 앞)', () => {
  /** 팔꿈치 rest → end, 무릎은 knee(t), 몸통 기울기 lean */
  const set = (o: { end?: number; kneeDip?: number; lean?: number }) => {
    const e = wave(70, o.end ?? 172);
    const k = (t: number) => 178 - (o.kneeDip ?? 0) * Math.max(0, 1 - Math.abs(t - 150) / 150);
    return times.map((t) => kpFrame(t, 0, sideBody({ elev: 80, elbow: e(t), knee: k(t), lean: o.lean })));
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(OVERHEAD_PRESS_SPEC, 'side', set({}));
    expect(r.items[0]!.values.lockout).toBeCloseTo(172, 0);
    expect(r.items[0]!.values.kneeDip).toBeCloseTo(0, 1);
    expect(r.items[0]!.values.descent).toBe(1000);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('lockout: 맨 위 팔꿈치 140도면 걸린다', () => {
    expect(by(judge(OVERHEAD_PRESS_SPEC, 'side', set({ end: 140 })).j, 'lockout').hitIndexes).toEqual([0]);
  });
  it('kneeDip: 반복 중 무릎이 30도 굽었다 펴지면 걸리고 10도면 걸리지 않는다', () => {
    const big = judge(OVERHEAD_PRESS_SPEC, 'side', set({ kneeDip: 30 }));
    expect(big.items[0]!.values.kneeDip).toBeCloseTo(30, 0);
    expect(by(big.j, 'kneeDip').hitIndexes).toEqual([0]);
    expect(by(judge(OVERHEAD_PRESS_SPEC, 'side', set({ kneeDip: 10 })).j, 'kneeDip').hitIndexes).toEqual([]);
  });
  it('descent: 맨 위에서 쉬는 자세로 0.4초 만에 돌아오면 걸리고 1초면 걸리지 않는다', () => {
    const fast: RepTiming = { index: 0, startT: 0, bottomT: 1000, endT: 1400 };
    expect(by(judge(OVERHEAD_PRESS_SPEC, 'side', set({}), [fast]).j, 'descent').hitIndexes).toEqual([0]);
    expect(by(judge(OVERHEAD_PRESS_SPEC, 'side', set({})).j, 'descent').hitIndexes).toEqual([]);
  });
  it('torsoLean: 맨 위에서 몸통이 15도 뒤로 기울면 값 15를 기록만 하고 걸리지 않는다', () => {
    const r = judge(OVERHEAD_PRESS_SPEC, 'side', set({ lean: -15 }));
    expect(r.items[0]!.values.torsoLean).toBeCloseTo(15, 0);
    const c = by(r.j, 'torsoLean');
    expect(c.tier).toBe('info');
    expect(c.hit).toBe(false);
  });
});

describe('OVERHEAD_TRICEPS_EXTENSION_SPEC(측면, 쉬는 자세 = 머리 위로 편 팔)', () => {
  /** 위팔은 수직 위(elev 90)가 기본. 팔꿈치 170 → bottom, 위팔은 반대 끝에서 drift만큼 앞으로 내려온다 */
  const set = (o: { bottom?: number; drift?: number }) => {
    const e = wave(170, o.bottom ?? 80);
    const up = wave(90, 90 - (o.drift ?? 0));
    return times.map((t) => kpFrame(t, 0, sideBody({ elev: up(t), elbow: e(t) })));
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(OVERHEAD_TRICEPS_EXTENSION_SPEC, 'side', set({}));
    expect(r.items[0]!.values.stretch).toBeCloseTo(80, 0);
    expect(r.items[0]!.values.upperArmDrift).toBeCloseTo(0, 1);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('stretch: 내렸을 때 팔꿈치 120도면 걸린다(기준 100 초과)', () => {
    expect(by(judge(OVERHEAD_TRICEPS_EXTENSION_SPEC, 'side', set({ bottom: 120 })).j, 'stretch').hitIndexes).toEqual([0]);
  });
  it('upperArmDrift: 위팔 기울기가 40도 바뀌면 걸리고 10도면 걸리지 않는다', () => {
    const big = judge(OVERHEAD_TRICEPS_EXTENSION_SPEC, 'side', set({ drift: 40 }));
    expect(big.items[0]!.values.upperArmDrift).toBeCloseTo(40, 0);
    expect(by(big.j, 'upperArmDrift').hitIndexes).toEqual([0]);
    expect(by(judge(OVERHEAD_TRICEPS_EXTENSION_SPEC, 'side', set({ drift: 10 })).j, 'upperArmDrift').hitIndexes).toEqual([]);
  });
});

describe('바벨 벤치프레스', () => {
  registerBuiltinSpecs();
  it('바벨 벤치프레스는 Task 1이 남긴 항목만 판정한다', () => {
    const s = specFor('dumbbellBench', 'barbell')!;
    expect(s.checks.map((c) => c.id)).toEqual(['depth', 'descent', 'lockout']);
    expect(s.views.find((v) => v.view === 'side')!.checks).toEqual(['depth', 'descent', 'lockout']);
    expect(specFor('dumbbellBench', 'dumbbell')!.checks.map((c) => c.id)).toContain('symmetry');
  });
  it('새 운동 세 개가 등록된다', () => {
    for (const id of ['shoulderPress', 'overheadPress', 'overheadTricepsExtension']) expect(specFor(id)?.id).toBe(id);
  });
});

// ---- Task 7: 원암 덤벨 로우·불가리안 스플릿 스쿼트·힙 쓰러스트 ----

const FATIGUE_ROW = {
  id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4,
};

describe('설정 검증(Task 7)', () => {
  const SPECS7 = [ONE_ARM_ROW_SPEC, BULGARIAN_SPLIT_SQUAT_SPEC, HIP_THRUST_SPEC];
  it('세 설정 모두 validateSpec 문제가 없다', () => {
    for (const s of SPECS7) expect(validateSpec(s), s.id).toEqual([]);
  });
  it('표의 항목·촬영 방향·신호를 그대로 가진다', () => {
    expect(ONE_ARM_ROW_SPEC.label).toBe('원암 덤벨 로우');
    expect(ONE_ARM_ROW_SPEC.equipment).toBe('dumbbell');
    expect(ONE_ARM_ROW_SPEC.views).toEqual([{ view: 'side', checks: ['pullHeight', 'torsoChange', 'fatigue'] }]);
    expect(ONE_ARM_ROW_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' });
    expect(BULGARIAN_SPLIT_SQUAT_SPEC.label).toBe('불가리안 스플릿 스쿼트');
    expect(BULGARIAN_SPLIT_SQUAT_SPEC.equipment).toBe('bodyweight');
    expect(BULGARIAN_SPLIT_SQUAT_SPEC.views).toEqual([{ view: 'side', checks: ['depth', 'shortStep', 'backKnee', 'torsoLean', 'fatigue'] }]);
    expect(BULGARIAN_SPLIT_SQUAT_SPEC.signal).toEqual({ joints: ['hip', 'knee', 'ankle'], restSide: 'high' });
    expect(HIP_THRUST_SPEC.label).toBe('힙 쓰러스트');
    expect(HIP_THRUST_SPEC.equipment).toBe('barbell');
    expect(HIP_THRUST_SPEC.views).toEqual([{ view: 'side', checks: ['lockout', 'shinAngle', 'fatigue'] }]);
    expect(HIP_THRUST_SPEC.signal).toEqual({ joints: ['shoulder', 'hip', 'knee'], restSide: 'low' });
    expect(ONE_ARM_ROW_SPEC.unilateral).toBe(true);
    expect(BULGARIAN_SPLIT_SQUAT_SPEC.unilateral).toBe(true);
    expect(HIP_THRUST_SPEC.unilateral).toBe(false);
    for (const s of SPECS7) expect(s.checks.find((c) => c.id === 'fatigue'), s.id).toEqual(FATIGUE_ROW);
  });
  it('항목 값이 표와 같다', () => {
    const row = (s: ExerciseSpec, id: string) => s.checks.find((c) => c.id === id);
    expect(row(ONE_ARM_ROW_SPEC, 'pullHeight')).toEqual({
      id: 'pullHeight', label: '덜 당김', tier: 'guide', source: 'provisional', kind: 'angle',
      joints: ['shoulder', 'elbow', 'wrist'], at: 'bottom', op: 'gt', threshold: 100,
    });
    expect(row(ONE_ARM_ROW_SPEC, 'torsoChange')).toEqual({
      id: 'torsoChange', label: '몸통 들림·돌아감', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep',
    });
    expect(row(BULGARIAN_SPLIT_SQUAT_SPEC, 'depth')).toEqual({
      id: 'depth', label: '덜 내려감', tier: 'guide', source: 'paper', kind: 'angle',
      joints: ['hip', 'knee', 'ankle'], at: 'bottom', op: 'gt', threshold: 120,
    });
    expect(row(BULGARIAN_SPLIT_SQUAT_SPEC, 'shortStep')).toEqual({
      id: 'shortStep', label: '보폭 짧음', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep',
    });
    expect(row(BULGARIAN_SPLIT_SQUAT_SPEC, 'backKnee')).toEqual({
      id: 'backKnee', label: '뒷무릎 높이', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 0.6, aggregate: 'perRep',
    });
    expect(row(BULGARIAN_SPLIT_SQUAT_SPEC, 'torsoLean')).toEqual({
      id: 'torsoLean', label: '몸통 기울기(도)', tier: 'info', source: 'paper', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian',
    });
    expect(row(HIP_THRUST_SPEC, 'lockout')).toEqual({
      id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle',
      joints: ['shoulder', 'hip', 'knee'], at: 'bottom', op: 'lt', threshold: 165,
    });
    expect(row(HIP_THRUST_SPEC, 'shinAngle')).toEqual({
      id: 'shinAngle', label: '정강이 기울기', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep',
    });
  });
  it('source 정리: 불가리안 depth·torsoLean만 paper, 나머지는 provisional', () => {
    const paper = (s: ExerciseSpec) => s.checks.filter((c) => c.source === 'paper').map((c) => c.id);
    expect(paper(ONE_ARM_ROW_SPEC)).toEqual([]);
    expect(paper(BULGARIAN_SPLIT_SQUAT_SPEC)).toEqual(['depth', 'torsoLean']);
    expect(paper(HIP_THRUST_SPEC)).toEqual([]);
  });
  it('원암 로우는 isUnilateral이 true다', () => {
    expect(isUnilateral('oneArmRow', 'dumbbell')).toBe(true);
    expect(ONE_ARM_ROW_SPEC.unilateral).toBe(true);
  });
});

describe('ONE_ARM_ROW_SPEC(측면, 한쪽, 쉬는 자세 = 팔을 아래로 편 자세)', () => {
  /** 몸통은 수직에서 앞으로 70도 숙임(반대 끝에서 lift만큼 들림), 위팔은 아래로 늘어뜨림. 팔꿈치 170 → bottom */
  const set = (o: { bottom?: number; lift?: number }) => {
    const e = wave(170, o.bottom ?? 80);
    const lean = wave(70, 70 - (o.lift ?? 0));
    return times.map((t) => kpFrame(t, 0, sideBody({ elev: -90, elbow: e(t), lean: lean(t) })));
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(ONE_ARM_ROW_SPEC, 'side', set({}));
    expect(r.items[0]!.values.pullHeight).toBeCloseTo(80, 0);
    expect(r.items[0]!.values.torsoChange).toBeCloseTo(0, 1);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('pullHeight: 당긴 끝 팔꿈치 120도면 걸린다(기준 100 초과)', () => {
    expect(by(judge(ONE_ARM_ROW_SPEC, 'side', set({ bottom: 120 })).j, 'pullHeight').hitIndexes).toEqual([0]);
  });
  it('torsoChange: 반복 중 몸통이 30도 들리면 걸리고 10도면 걸리지 않는다', () => {
    const big = judge(ONE_ARM_ROW_SPEC, 'side', set({ lift: 30 }));
    expect(big.items[0]!.values.torsoChange).toBeCloseTo(30, 0);
    expect(by(big.j, 'torsoChange').hitIndexes).toEqual([0]);
    expect(by(judge(ONE_ARM_ROW_SPEC, 'side', set({ lift: 10 })).j, 'torsoChange').hitIndexes).toEqual([]);
  });
});

describe('BULGARIAN_SPLIT_SQUAT_SPEC(측면, 한쪽: 가까운 쪽 = 앞다리)', () => {
  /** 런지 테스트와 같은 몸. 왼쪽(가까운 쪽) 발목 (200,400), 정강이 길이 200, 뒷무릎(오른쪽) 높이 backH */
  function frame(t: number, o: { kneeDeg?: number; shinDeg?: number; torsoDeg?: number; backH?: number | null }): KpFrame {
    const kneeDeg = o.kneeDeg ?? 100;
    const shin = rad(o.shinDeg ?? 10);
    const ankle: P = { x: 200, y: 400 };
    const knee: P = { x: 200 + 200 * Math.sin(shin), y: 400 - 200 * Math.cos(shin) };
    const dx = (ankle.x - knee.x) / 200;
    const dy = (ankle.y - knee.y) / 200;
    const k = rad(kneeDeg);
    const hip: P = { x: knee.x + 200 * (dx * Math.cos(k) + dy * Math.sin(k)), y: knee.y + 200 * (-dx * Math.sin(k) + dy * Math.cos(k)) };
    const tau = rad(o.torsoDeg ?? 5);
    const shoulder: P = { x: hip.x + 300 * Math.sin(tau), y: hip.y - 300 * Math.cos(tau) };
    const near = kpFrame(t, 0, { ankle, knee, hip, shoulder, bigToe: { x: 260, y: 400 }, heel: { x: 160, y: 400 } });
    const far = kpFrame(t, 1, {
      bigToe: { x: 40, y: 400 },
      heel: { x: -60, y: 400 },
      ...(o.backH === null ? {} : { knee: { x: 0, y: 400 - (o.backH ?? 60) } }),
    });
    return { t, kps: near.kps!.map((p, i) => (far.kps![i]!.score > p.score ? far.kps![i]! : p)) };
  }
  /** 반대 끝(700~1300ms) 밖은 선 자세(무릎 175, 정강이 수직) */
  const frames = (o: Parameters<typeof frame>[1]) =>
    times.map((t) => frame(t, t >= 700 && t <= 1300 ? o : { ...o, kneeDeg: 175, shinDeg: 0 }));
  const run = (spec: ExerciseSpec, o: Parameters<typeof frame>[1]) => judge(spec, 'side', frames(o));

  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = run(BULGARIAN_SPLIT_SQUAT_SPEC, {});
    expect(r.items[0]!.values.depth).toBeCloseTo(100, 0);
    expect(r.items[0]!.values.shortStep).toBeCloseTo(10, 0);
    expect(r.items[0]!.values.backKnee).toBeCloseTo(0.3, 2);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('depth: 바닥 무릎 130도면 걸린다(기준 120 초과)', () => {
    expect(by(run(BULGARIAN_SPLIT_SQUAT_SPEC, { kneeDeg: 130 }).j, 'depth').hitIndexes).toEqual([0]);
  });
  it('shortStep: 앞 정강이가 30도 기울면 걸린다', () => {
    expect(by(run(BULGARIAN_SPLIT_SQUAT_SPEC, { shinDeg: 30 }).j, 'shortStep').hitIndexes).toEqual([0]);
  });
  it('backKnee: 뒷무릎이 정강이 길이의 0.8배 높이면 걸리고, 가려지면 null이라 걸리지 않는다', () => {
    expect(by(run(BULGARIAN_SPLIT_SQUAT_SPEC, { backH: 160 }).j, 'backKnee').hitIndexes).toEqual([0]);
    const hidden = run(BULGARIAN_SPLIT_SQUAT_SPEC, { backH: null });
    expect(hidden.items[0]!.values.backKnee).toBeNull();
    expect(by(hidden.j, 'backKnee').judged).toBe(0);
  });
  it('torsoLean: 몸통 20도 기울면 값 약 20을 기록만 하고 걸리지 않는다', () => {
    const c = by(run(BULGARIAN_SPLIT_SQUAT_SPEC, { torsoDeg: 20 }).j, 'torsoLean');
    expect(c.tier).toBe('info');
    expect(c.value).toBeCloseTo(20, 0);
    expect(c.hit).toBe(false);
  });
  it('불가리안은 런지 덜 내려감 기준을 같이 쓴다', () => {
    // 덜 내려감 항목은 런지와 같은 방식(앞무릎 각도, 반대 끝, gt, 이름 같음)이고 기준값만 표대로 120(런지 110)
    const b = BULGARIAN_SPLIT_SQUAT_SPEC.checks.find((c) => c.id === 'depth')!;
    const l = LUNGE_SPEC.checks.find((c) => c.id === 'depth')!;
    const th = (c: typeof b) => (c as { threshold: number | null }).threshold;
    expect({ ...b, threshold: null }).toEqual({ ...l, threshold: null });
    expect(th(b)).toBe(120);
    expect(th(l)).toBe(110);
    // 같은 몸이면 런지와 값이 모두 같다(공통 계산을 같이 쓴다)
    for (const o of [{}, { kneeDeg: 115, shinDeg: 30, torsoDeg: 20, backH: 160 }, { shinDeg: -30, backH: null }]) {
      const rb = run(BULGARIAN_SPLIT_SQUAT_SPEC, o);
      const rl = run(LUNGE_SPEC, o);
      expect(rb.items[0]!.values).toEqual(rl.items[0]!.values);
    }
    // 무릎 115도: 런지는 걸리고(110 초과) 불가리안은 걸리지 않는다(120 이하)
    expect(by(run(LUNGE_SPEC, { kneeDeg: 115 }).j, 'depth').hitIndexes).toEqual([0]);
    expect(by(run(BULGARIAN_SPLIT_SQUAT_SPEC, { kneeDeg: 115 }).j, 'depth').hitIndexes).toEqual([]);
  });
});

describe('HIP_THRUST_SPEC(측면, 쉬는 자세 = 엉덩이를 내린 자세)', () => {
  /**
   * 왼쪽 발목 (200,400), 정강이(길이 100)는 수직에서 shin도 기욺(+면 무릎이 앞(+x)). 허벅지는 무릎에서 뒤로 수평 150.
   * 어깨는 엉덩이에서 엉덩이→무릎 방향을 hipDeg 돌린 곳(엉덩이 각 = hipDeg). 엉덩이 각 100 → end
   */
  const set = (o: { end?: number; shin?: number }) => {
    const h = wave(100, o.end ?? 175);
    const s = rad(o.shin ?? 5);
    return times.map((t) => {
      const ankle = { x: 200, y: 400 };
      const knee = { x: 200 + 100 * Math.sin(s), y: 400 - 100 * Math.cos(s) };
      const hip = { x: knee.x - 150, y: knee.y };
      const a = rad(h(t));
      const shoulder = { x: hip.x + 200 * Math.cos(a), y: hip.y + 200 * Math.sin(a) };
      return kpFrame(t, 0, { ankle, knee, hip, shoulder });
    });
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(HIP_THRUST_SPEC, 'side', set({}));
    expect(r.items[0]!.values.lockout).toBeCloseTo(175, 0);
    expect(r.items[0]!.values.shinAngle).toBeCloseTo(5, 0);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('lockout: 맨 위 엉덩이 각 150도면 걸린다(기준 165 미만)', () => {
    expect(by(judge(HIP_THRUST_SPEC, 'side', set({ end: 150 })).j, 'lockout').hitIndexes).toEqual([0]);
  });
  it('shinAngle: 정강이가 앞으로든 뒤로든 30도 기울면 걸리고 10도면 걸리지 않는다', () => {
    const fwd = judge(HIP_THRUST_SPEC, 'side', set({ shin: 30 }));
    expect(fwd.items[0]!.values.shinAngle).toBeCloseTo(30, 0);
    expect(by(fwd.j, 'shinAngle').hitIndexes).toEqual([0]);
    const back = judge(HIP_THRUST_SPEC, 'side', set({ shin: -30 }));
    expect(back.items[0]!.values.shinAngle).toBeCloseTo(30, 0);
    expect(by(back.j, 'shinAngle').hitIndexes).toEqual([0]);
    expect(by(judge(HIP_THRUST_SPEC, 'side', set({ shin: 10 })).j, 'shinAngle').hitIndexes).toEqual([]);
  });
});

describe('Task 7 등록', () => {
  registerBuiltinSpecs();
  it('새 운동 세 개가 등록된다', () => {
    for (const id of ['oneArmRow', 'bulgarianSplitSquat', 'hipThrust']) expect(specFor(id)?.id).toBe(id);
  });
});
