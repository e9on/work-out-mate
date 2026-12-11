import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { specFor, validateSpec, type ExerciseSpec, type Joint, type View } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { exerciseLabel, isUnilateral, safetyNote, weightFieldLabel } from '../src/exercises/equipment';
import { INCLINE_DUMBBELL_PRESS_SPEC } from '../src/form/specs/inclineDumbbellPress';
import { INVERTED_ROW_SPEC } from '../src/form/specs/invertedRow';
import { PREACHER_CURL_SPEC } from '../src/form/specs/preacherCurl';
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

/** 어깨 S에서 위팔이 수평 위로 elev도(화면 위가 +) 방향으로 길이 100, 팔꿈치 각도 elbowDeg로 손목을 놓는다 */
function arm(S: P, elev: number, elbowDeg: number): Pts {
  const E = { x: S.x + 100 * Math.cos(rad(elev)), y: S.y - 100 * Math.sin(rad(elev)) };
  const ux = S.x - E.x, uy = S.y - E.y;
  const n = Math.hypot(ux, uy);
  const a = rad(elbowDeg);
  const wx = (ux * Math.cos(a) - uy * Math.sin(a)) / n, wy = (ux * Math.sin(a) + uy * Math.cos(a)) / n;
  return { shoulder: S, elbow: E, wrist: { x: E.x + 100 * wx, y: E.y + 100 * wy } };
}

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];
const FATIGUE_ROW = { id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 };
const SPECS = [INVERTED_ROW_SPEC, INCLINE_DUMBBELL_PRESS_SPEC, PREACHER_CURL_SPEC];
const row = (s: ExerciseSpec, id: string) => s.checks.find((c) => c.id === id);

describe('설정 검증(인버티드 로우·인클라인 덤벨 프레스·프리처 컬)', () => {
  it('세 설정 모두 validateSpec 문제가 없다', () => {
    for (const s of SPECS) expect(validateSpec(s), s.id).toEqual([]);
  });
  it('registerBuiltinSpecs로 등록된다', () => {
    registerBuiltinSpecs();
    for (const s of SPECS) expect(specFor(s.id), s.id).toBe(s);
  });
  it('표의 이름·도구·한쪽·촬영 방향·신호를 그대로 가진다', () => {
    expect(INVERTED_ROW_SPEC.id).toBe('invertedRow');
    expect(INVERTED_ROW_SPEC.label).toBe('인버티드 로우');
    expect(INVERTED_ROW_SPEC.equipment).toBe('bodyweight');
    expect(INVERTED_ROW_SPEC.unilateral).toBe(false);
    expect(INVERTED_ROW_SPEC.views).toEqual([{ view: 'side', checks: ['pullHeight', 'bodyLine', 'fatigue'] }]);
    expect(INVERTED_ROW_SPEC.defaultView).toBe('side');
    expect(INVERTED_ROW_SPEC.signal).toEqual({ joints: ELBOW, restSide: 'high' });

    expect(INCLINE_DUMBBELL_PRESS_SPEC.id).toBe('inclineDumbbellPress');
    expect(INCLINE_DUMBBELL_PRESS_SPEC.label).toBe('인클라인 덤벨 프레스');
    expect(INCLINE_DUMBBELL_PRESS_SPEC.equipment).toBe('dumbbell');
    expect(INCLINE_DUMBBELL_PRESS_SPEC.unilateral).toBe(false);
    expect(INCLINE_DUMBBELL_PRESS_SPEC.views).toEqual([{ view: 'side', checks: ['depth', 'descent', 'lockout', 'fatigue'] }]);
    expect(INCLINE_DUMBBELL_PRESS_SPEC.defaultView).toBe('side');
    expect(INCLINE_DUMBBELL_PRESS_SPEC.signal).toEqual({ joints: ELBOW, restSide: 'high' });

    expect(PREACHER_CURL_SPEC.id).toBe('preacherCurl');
    expect(PREACHER_CURL_SPEC.label).toBe('프리처 컬');
    expect(PREACHER_CURL_SPEC.equipment).toBe('dumbbell');
    expect(PREACHER_CURL_SPEC.unilateral).toBe(true);
    expect(PREACHER_CURL_SPEC.views).toEqual([{ view: 'side', checks: ['bottomExtension', 'fatigue'] }]);
    expect(PREACHER_CURL_SPEC.defaultView).toBe('side');
    expect(PREACHER_CURL_SPEC.signal).toEqual({ joints: ELBOW, restSide: 'high' });

    for (const s of SPECS) expect(row(s, 'fatigue'), s.id).toEqual(FATIGUE_ROW);
  });
  it('항목 값이 표와 같다', () => {
    expect(row(INVERTED_ROW_SPEC, 'pullHeight')).toEqual({
      id: 'pullHeight', label: '덜 당김', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100,
    });
    expect(row(INVERTED_ROW_SPEC, 'bodyLine')).toEqual({
      id: 'bodyLine', label: '엉덩이 처짐·들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep',
    });
    expect(row(INCLINE_DUMBBELL_PRESS_SPEC, 'depth')).toEqual({
      id: 'depth', label: '덜 내림', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100,
    });
    expect(row(INCLINE_DUMBBELL_PRESS_SPEC, 'descent')).toEqual({
      id: 'descent', label: '빠른 내림', tier: 'guide', source: 'provisional', kind: 'tempo', joints: ELBOW,
      phase: 'descent', startDropDeg: 15, op: 'lt', thresholdMs: 500, aggregate: 'perRep',
    });
    expect(row(INCLINE_DUMBBELL_PRESS_SPEC, 'lockout')).toEqual({
      id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 160,
    });
    expect(row(PREACHER_CURL_SPEC, 'bottomExtension')).toEqual({
      id: 'bottomExtension', label: '아래에서 덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 150,
    });
  });
  it('빼는 항목은 없다(인클라인: symmetry·bounce, 프리처: topFlexion·upperArmDrift·torsoSwing·descent)', () => {
    expect(INCLINE_DUMBBELL_PRESS_SPEC.checks.map((c) => c.id)).toEqual(['depth', 'descent', 'lockout', 'fatigue']);
    expect(PREACHER_CURL_SPEC.checks.map((c) => c.id)).toEqual(['bottomExtension', 'fatigue']);
    expect(INVERTED_ROW_SPEC.checks.map((c) => c.id)).toEqual(['pullHeight', 'bodyLine', 'fatigue']);
  });
  it('tier·source 정리: judge 항목이 없고 모두 provisional이다', () => {
    for (const s of SPECS) {
      expect(s.checks.filter((c) => c.tier === 'judge').map((c) => c.id), s.id).toEqual([]);
      expect(s.checks.filter((c) => c.source !== 'provisional').map((c) => c.id), s.id).toEqual([]);
    }
  });
});

describe('도구 표(인버티드 로우·인클라인 덤벨 프레스·프리처 컬)', () => {
  it('무게 칸·한쪽·학습 이름·안전 안내', () => {
    expect(weightFieldLabel('preacherCurl', 'dumbbell')).toBe('덤벨 무게(kg)');
    expect(weightFieldLabel('inclineDumbbellPress', 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel('invertedRow', 'bodyweight')).toBeNull();
    expect(isUnilateral('preacherCurl', 'dumbbell')).toBe(true);
    expect(isUnilateral('inclineDumbbellPress', 'dumbbell')).toBe(false);
    expect(isUnilateral('invertedRow', 'bodyweight')).toBe(false);
    expect(exerciseLabel('preacherCurl', 'dumbbell')).toBe('덤벨 프리처 컬');
    expect(exerciseLabel('inclineDumbbellPress', 'dumbbell')).toBe('인클라인 덤벨 프레스');
    expect(exerciseLabel('invertedRow', 'bodyweight')).toBe('인버티드 로우');
    expect(safetyNote('invertedRow', 'bodyweight')).toBe(
      '튼튼한 바나 받침을 쓰십시오. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인하십시오.',
    );
    expect(safetyNote('inclineDumbbellPress', 'dumbbell')).toBeNull();
    expect(safetyNote('preacherCurl', 'dumbbell')).toBeNull();
  });
});

describe('INVERTED_ROW_SPEC(측면, 쉬는 자세 = 팔을 편 자세)', () => {
  /**
   * 몸은 가로로 누움(어깨 왼쪽, 엉덩이 오른쪽), 위팔은 위(바 쪽)로. 팔꿈치 170 → bottom.
   * 무릎은 엉덩이에서 어깨 반대쪽으로, 쉬는 자세에서 sagRest도·당긴 끝에서 sagEnd도 아래로 꺾인다(엉덩이 각 = 180 − 꺾임).
   */
  const set = (o: { bottom?: number; sagRest?: number; sagEnd?: number }) => {
    const e = wave(170, o.bottom ?? 80);
    const sag = wave(o.sagRest ?? 0, o.sagEnd ?? 0);
    return times.map((t) => {
      const H = { x: 0, y: 300 };
      const S = { x: -300, y: 300 };
      const d = sag(t);
      const K = { x: H.x + 150 * Math.cos(rad(d)), y: H.y + 150 * Math.sin(rad(d)) };
      return kpFrame(t, 0, { ...arm(S, 90, e(t)), hip: H, knee: K });
    });
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(INVERTED_ROW_SPEC, 'side', set({}));
    expect(r.items[0]!.values.pullHeight).toBeCloseTo(80, 0);
    expect(r.items[0]!.values.bodyLine).toBeCloseTo(0, 1);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('pullHeight: 당긴 끝 팔꿈치 120도면 걸린다(기준 100 초과)', () => {
    expect(by(judge(INVERTED_ROW_SPEC, 'side', set({ bottom: 120 })).j, 'pullHeight').hitIndexes).toEqual([0]);
  });
  it('bodyLine: 당긴 끝에서 엉덩이가 25도 꺾이면 걸리고 10도면 걸리지 않는다', () => {
    const big = judge(INVERTED_ROW_SPEC, 'side', set({ sagEnd: 25 }));
    expect(big.items[0]!.values.bodyLine).toBeCloseTo(25, 0);
    expect(by(big.j, 'bodyLine').hitIndexes).toEqual([0]);
    expect(by(judge(INVERTED_ROW_SPEC, 'side', set({ sagEnd: 10 })).j, 'bodyLine').hitIndexes).toEqual([]);
  });
  it('bodyLine: 쉬는 자세(팔을 편 자세)에서만 꺾여도 걸린다', () => {
    const r = judge(INVERTED_ROW_SPEC, 'side', set({ sagRest: 20 }));
    expect(r.items[0]!.values.bodyLine).toBeCloseTo(20, 0);
    expect(by(r.j, 'bodyLine').hitIndexes).toEqual([0]);
  });
  it('bodyLine: 무릎이 안 보이면 null이고 걸리지 않는다', () => {
    const f = times.map((t) => kpFrame(t, 0, { ...arm({ x: -300, y: 300 }, 90, wave(170, 80)(t)), hip: { x: 0, y: 300 } }));
    const r = judge(INVERTED_ROW_SPEC, 'side', f);
    expect(r.items[0]!.values.bodyLine).toBeNull();
    expect(by(r.j, 'bodyLine').hitIndexes).toEqual([]);
  });
});

describe('INCLINE_DUMBBELL_PRESS_SPEC(측면, 쉬는 자세 = 팔을 편 위쪽)', () => {
  /** 몸통은 기댄 자세(어깨만 씀), 위팔은 아래로. 팔꿈치 top → bottom. fast면 800~950ms에 툭 내린다 */
  const set = (o: { top?: number; bottom?: number; fast?: boolean }) => {
    const top = o.top ?? 172;
    const bottom = o.bottom ?? 80;
    const slow = wave(top, bottom);
    const fast = (t: number) => {
      const u = t <= 800 || t >= 1700 ? 0 : t >= 950 && t <= 1300 ? 1 : t < 950 ? (t - 800) / 150 : (1700 - t) / 400;
      return top + (bottom - top) * u;
    };
    const e = o.fast ? fast : slow;
    return times.map((t) => kpFrame(t, 0, arm({ x: 0, y: 0 }, -60, e(t))));
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(INCLINE_DUMBBELL_PRESS_SPEC, 'side', set({}));
    expect(r.items[0]!.values.depth).toBeCloseTo(80, 0);
    expect(r.items[0]!.values.lockout).toBeCloseTo(172, 0);
    expect(r.items[0]!.values.descent).toBeGreaterThan(500);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('depth: 바닥 팔꿈치 120도면 걸린다(기준 100 초과, 안내)', () => {
    const c = by(judge(INCLINE_DUMBBELL_PRESS_SPEC, 'side', set({ bottom: 120 })).j, 'depth');
    expect(c.hitIndexes).toEqual([0]);
    expect(c.tier).toBe('guide');
  });
  it('descent: 0.15초 만에 툭 내리면 걸린다(기준 500ms 미만)', () => {
    expect(by(judge(INCLINE_DUMBBELL_PRESS_SPEC, 'side', set({ fast: true })).j, 'descent').hitIndexes).toEqual([0]);
  });
  it('lockout: 맨 위 팔꿈치 145도면 걸린다(기준 160 미만)', () => {
    expect(by(judge(INCLINE_DUMBBELL_PRESS_SPEC, 'side', set({ top: 145 })).j, 'lockout').hitIndexes).toEqual([0]);
  });
});

describe('PREACHER_CURL_SPEC(측면, 한쪽, 쉬는 자세 = 팔을 편 아래쪽)', () => {
  /** 위팔은 받침대에 기대 앞아래로, 팔꿈치 rest → 50 */
  const set = (rest: number) => {
    const e = wave(rest, 50);
    return times.map((t) => kpFrame(t, 0, arm({ x: 0, y: 0 }, -45, e(t))));
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(PREACHER_CURL_SPEC, 'side', set(170));
    expect(r.items[0]!.values.bottomExtension).toBeCloseTo(170, 0);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('bottomExtension: 내린 자세 팔꿈치 140도면 걸린다(기준 150 미만)', () => {
    expect(by(judge(PREACHER_CURL_SPEC, 'side', set(140)).j, 'bottomExtension').hitIndexes).toEqual([0]);
  });
  it('bottomExtension: 153도는 덤벨 컬(155)과 달리 걸리지 않는다(받침대 가림 여유)', () => {
    expect(by(judge(PREACHER_CURL_SPEC, 'side', set(153)).j, 'bottomExtension').hitIndexes).toEqual([]);
  });
});
