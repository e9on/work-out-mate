import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import { specFor, validateSpec, type ExerciseSpec, type Joint, type View } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { inV2CoachScope, equipmentsOf, exerciseLabel, isUnilateral, safetyNote, weightFieldLabel } from '../src/exercises/equipment';
import { variantsOf } from '../src/exercises/variant';
import { CALF_RAISE_SPEC } from '../src/form/specs/calfRaise';
import { thighTiltTrace } from '../src/form/specs/common';
import { GLUTE_BRIDGE_SPEC } from '../src/form/specs/gluteBridge';
import { HANGING_KNEE_RAISE_SPEC } from '../src/form/specs/hangingKneeRaise';
import { NORDIC_CURL_SPEC } from '../src/form/specs/nordicCurl';
import { SIDE_PLANK_SPEC } from '../src/form/specs/sidePlank';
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
      '튼튼한 바나 받침을 써야 합니다. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인해야 합니다.',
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

// ---- 새 운동 ②: 행잉 니 레이즈·사이드 플랭크·카프 레이즈·노르딕 컬·글루트 브리지 ----

const HIP: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];
const BODY: [Joint, Joint, Joint] = ['shoulder', 'hip', 'ankle'];
const SPECS2 = [HANGING_KNEE_RAISE_SPEC, SIDE_PLANK_SPEC, CALF_RAISE_SPEC, NORDIC_CURL_SPEC, GLUTE_BRIDGE_SPEC];
/** 점 P에서 화면 위(0,-1)를 시계 방향으로 deg도 돌린 방향으로 len만큼 간 점 */
const from = (P: P, deg: number, len: number): P => ({ x: P.x + len * Math.sin(rad(deg)), y: P.y - len * Math.cos(rad(deg)) });

describe('설정 검증(행잉 니 레이즈·사이드 플랭크·카프 레이즈·노르딕 컬·글루트 브리지)', () => {
  it('다섯 설정 모두 validateSpec 문제가 없다', () => {
    for (const s of SPECS2) expect(validateSpec(s), s.id).toEqual([]);
  });
  it('registerBuiltinSpecs로 등록된다', () => {
    registerBuiltinSpecs();
    for (const s of SPECS2) expect(specFor(s.id), s.id).toBe(s);
  });
  it('표의 이름·도구·한쪽·종류·촬영 방향·신호를 그대로 가진다', () => {
    expect(HANGING_KNEE_RAISE_SPEC).toMatchObject({
      id: 'hangingKneeRaise', label: '행잉 니 레이즈', equipment: 'bodyweight', unilateral: false, defaultView: 'side',
      views: [{ view: 'side', checks: ['raiseHeight', 'swing', 'fatigue'] }],
    });
    expect(HANGING_KNEE_RAISE_SPEC.kind ?? 'reps').toBe('reps');
    expect(HANGING_KNEE_RAISE_SPEC.signal).toEqual({ joints: HIP, restSide: 'high' });

    expect(SIDE_PLANK_SPEC).toMatchObject({
      id: 'sidePlank', label: '사이드 플랭크', equipment: 'bodyweight', unilateral: true, kind: 'hold', defaultView: 'front',
      views: [{ view: 'front', checks: ['hipLine', 'holdTime'] }],
    });
    expect(SIDE_PLANK_SPEC.signal).toEqual({ joints: BODY, restSide: 'high' });

    expect(CALF_RAISE_SPEC).toMatchObject({
      id: 'calfRaise', label: '카프 레이즈', equipment: 'bodyweight', unilateral: false, defaultView: 'side',
      views: [{ view: 'side', checks: [] }],
    });
    expect(CALF_RAISE_SPEC.checks).toEqual([]);
    expect(CALF_RAISE_SPEC.signal).toEqual({ joints: ['knee', 'ankle', 'bigToe'], restSide: 'low' });

    expect(NORDIC_CURL_SPEC).toMatchObject({
      id: 'nordicCurl', label: '노르딕 햄스트링 컬', equipment: 'bodyweight', unilateral: false, defaultView: 'side',
      views: [{ view: 'side', checks: ['hipBreak', 'lowerTime'] }],
    });
    expect(NORDIC_CURL_SPEC.signal).toEqual({ joints: HIP, restSide: 'low', trace: thighTiltTrace });

    expect(GLUTE_BRIDGE_SPEC).toMatchObject({
      id: 'gluteBridge', label: '글루트 브리지', equipment: 'bodyweight', unilateral: false, defaultView: 'side',
      views: [{ view: 'side', checks: ['lockout', 'fatigue'] }],
    });
    expect(GLUTE_BRIDGE_SPEC.signal).toEqual({ joints: HIP, restSide: 'low' });

    for (const s of [HANGING_KNEE_RAISE_SPEC, GLUTE_BRIDGE_SPEC]) expect(row(s, 'fatigue'), s.id).toEqual(FATIGUE_ROW);
    for (const s of [SIDE_PLANK_SPEC, CALF_RAISE_SPEC, NORDIC_CURL_SPEC]) expect(row(s, 'fatigue'), s.id).toBeUndefined();
  });
  it('항목 값이 표와 같다', () => {
    expect(row(HANGING_KNEE_RAISE_SPEC, 'raiseHeight')).toEqual({
      id: 'raiseHeight', label: '덜 올림', tier: 'guide', source: 'provisional', kind: 'angle', joints: HIP, at: 'bottom', op: 'gt', threshold: 100,
    });
    expect(row(HANGING_KNEE_RAISE_SPEC, 'swing')).toEqual({
      id: 'swing', label: '몸 흔들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 20, aggregate: 'perRep',
    });
    expect(row(SIDE_PLANK_SPEC, 'hipLine')).toEqual({
      id: 'hipLine', label: '엉덩이 처짐·들림', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 15, aggregate: 'perRep',
    });
    expect(row(SIDE_PLANK_SPEC, 'holdTime')).toEqual({
      id: 'holdTime', label: '버틴 시간(초)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian',
    });
    expect(row(NORDIC_CURL_SPEC, 'hipBreak')).toEqual({
      id: 'hipBreak', label: '엉덩이 꺾임', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 25, aggregate: 'perRep',
    });
    expect(row(NORDIC_CURL_SPEC, 'lowerTime')).toEqual({
      id: 'lowerTime', label: '내려간 시간(초)', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian',
    });
    expect(row(GLUTE_BRIDGE_SPEC, 'lockout')).toEqual({
      id: 'lockout', label: '엉덩이 덜 올림', tier: 'guide', source: 'provisional', kind: 'angle', joints: HIP, at: 'bottom', op: 'lt', threshold: 160,
    });
  });
  it('항목 목록(글루트 브리지는 힙 쓰러스트의 shinAngle을 뺀다)', () => {
    expect(HANGING_KNEE_RAISE_SPEC.checks.map((c) => c.id)).toEqual(['raiseHeight', 'swing', 'fatigue']);
    expect(SIDE_PLANK_SPEC.checks.map((c) => c.id)).toEqual(['hipLine', 'holdTime']);
    expect(NORDIC_CURL_SPEC.checks.map((c) => c.id)).toEqual(['hipBreak', 'lowerTime']);
    expect(GLUTE_BRIDGE_SPEC.checks.map((c) => c.id)).toEqual(['lockout', 'fatigue']);
  });
  it('tier·source 정리: judge 항목이 없고 모두 provisional이다', () => {
    for (const s of SPECS2) {
      expect(s.checks.filter((c) => c.tier === 'judge').map((c) => c.id), s.id).toEqual([]);
      expect(s.checks.filter((c) => c.source !== 'provisional').map((c) => c.id), s.id).toEqual([]);
    }
  });
});

describe('도구 표(행잉 니 레이즈·사이드 플랭크·카프 레이즈·노르딕 컬·글루트 브리지)', () => {
  it('도구·이름·무게 칸·한쪽·안전 안내', () => {
    expect(equipmentsOf('hangingKneeRaise')).toEqual(['bodyweight']);
    expect(equipmentsOf('sidePlank')).toEqual(['bodyweight']);
    expect(equipmentsOf('calfRaise')).toEqual(['bodyweight', 'dumbbell']);
    expect(equipmentsOf('nordicCurl')).toEqual(['bodyweight']);
    expect(equipmentsOf('gluteBridge')).toEqual(['bodyweight']);
    expect(exerciseLabel('hangingKneeRaise', 'bodyweight')).toBe('행잉 니 레이즈');
    expect(exerciseLabel('sidePlank', 'bodyweight')).toBe('사이드 플랭크');
    expect(exerciseLabel('calfRaise', 'bodyweight')).toBe('카프 레이즈');
    expect(exerciseLabel('calfRaise', 'dumbbell')).toBe('덤벨 카프 레이즈');
    expect(exerciseLabel('nordicCurl', 'bodyweight')).toBe('노르딕 햄스트링 컬');
    expect(exerciseLabel('gluteBridge', 'bodyweight')).toBe('글루트 브리지');
    expect(weightFieldLabel('calfRaise', 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel('calfRaise', 'bodyweight')).toBeNull();
    expect(isUnilateral('sidePlank', 'bodyweight')).toBe(true);
    for (const id of ['hangingKneeRaise', 'nordicCurl', 'gluteBridge'] as const) expect(isUnilateral(id, 'bodyweight'), id).toBe(false);
    for (const eq of ['bodyweight', 'dumbbell'] as const) expect(isUnilateral('calfRaise', eq)).toBe(false);
    expect(safetyNote('nordicCurl', 'bodyweight')).toBe('두 발목을 단단히 고정하고 앞쪽 바닥에 푹신한 매트를 깔아 두어야 합니다. 처음에는 세트와 반복 수를 적게 하고 몇 주에 걸쳐 차츰 늘려야 합니다.');
    expect(safetyNote('hangingKneeRaise', 'bodyweight')).toBe('허리가 아프면 멈춰야 합니다. 무릎을 굽혀도 허리 부담은 줄지 않습니다.');
    expect(safetyNote('calfRaise', 'bodyweight')).toBeNull();
    expect(safetyNote('calfRaise', 'dumbbell')).toBeNull();
    expect(safetyNote('sidePlank', 'bodyweight')).toBeNull();
    expect(safetyNote('gluteBridge', 'bodyweight')).toBeNull();
    for (const id of ['hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge'] as const) {
      for (const eq of equipmentsOf(id)) expect(inV2CoachScope(id, eq), `${id} ${eq}`).toBe(false);
      expect(variantsOf(id)).toEqual(['standard']);
    }
  });
});

describe('HANGING_KNEE_RAISE_SPEC(측면, 쉬는 자세 = 몸을 편 매달림)', () => {
  /** 어깨에서 손목이 위로(흔들림 swingDeg만큼 기욺), 엉덩이 각 175 → top(무릎 든 끝) */
  const set = (o: { top?: number; swing?: number }) => {
    const hip = wave(175, o.top ?? 80);
    const sw = wave(0, o.swing ?? 0);
    return times.map((t) => {
      const S = { x: 0, y: 0 };
      const H = { x: 0, y: 300 };
      return kpFrame(t, 0, {
        shoulder: S, elbow: from(S, sw(t), 100), wrist: from(S, sw(t), 200), hip: H, knee: from(H, hip(t), 150),
      });
    });
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(HANGING_KNEE_RAISE_SPEC, 'side', set({}));
    expect(r.items[0]!.values.raiseHeight).toBeCloseTo(80, 0);
    expect(r.items[0]!.values.swing).toBeCloseTo(0, 1);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('raiseHeight: 무릎을 덜 올려 엉덩이 각 120도면 걸린다(기준 100 초과)', () => {
    expect(by(judge(HANGING_KNEE_RAISE_SPEC, 'side', set({ top: 120 })).j, 'raiseHeight').hitIndexes).toEqual([0]);
  });
  it('swing: 어깨-손목 선이 30도 흔들리면 걸리고 10도면 걸리지 않는다', () => {
    const big = judge(HANGING_KNEE_RAISE_SPEC, 'side', set({ swing: 30 }));
    expect(big.items[0]!.values.swing).toBeCloseTo(30, 0);
    expect(by(big.j, 'swing').hitIndexes).toEqual([0]);
    expect(by(judge(HANGING_KNEE_RAISE_SPEC, 'side', set({ swing: 10 })).j, 'swing').hitIndexes).toEqual([]);
  });
});

describe('SIDE_PLANK_SPEC(정면, 버티기, 가짜 반복 1개)', () => {
  /** 어깨(0,0)·발목(400,0) 일직선에서 엉덩이를 아래로 내려 엉덩이 각이 180 − sag가 되게 한다 */
  const set = (sag: number) =>
    times.map((t) => kpFrame(t, 0, { shoulder: { x: 0, y: 0 }, hip: { x: 200, y: 200 * Math.tan(rad(sag / 2)) }, ankle: { x: 400, y: 0 } }));
  it('일직선으로 버티면 걸리지 않고 버틴 시간은 2초', () => {
    const r = judge(SIDE_PLANK_SPEC, 'front', set(4));
    expect(r.items[0]!.values.hipLine).toBeCloseTo(4, 0);
    expect(r.items[0]!.values.holdTime).toBe(2);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('hipLine: 엉덩이가 25도 처지면 걸린다(기준 15 초과)', () => {
    const r = judge(SIDE_PLANK_SPEC, 'front', set(25));
    expect(r.items[0]!.values.hipLine).toBeCloseTo(25, 0);
    expect(by(r.j, 'hipLine').hitIndexes).toEqual([0]);
  });
  it('hipLine: 구간 값의 90번째 백분위라 잠깐(10%) 처진 것은 걸리지 않는다', () => {
    const f = times.map((t) => {
      const sag = t >= 1850 ? 30 : 3;
      return kpFrame(t, 0, { shoulder: { x: 0, y: 0 }, hip: { x: 200, y: 200 * Math.tan(rad(sag / 2)) }, ankle: { x: 400, y: 0 } });
    });
    expect(by(judge(SIDE_PLANK_SPEC, 'front', f).j, 'hipLine').hitIndexes).toEqual([]);
  });
  /**
   * 무릎 짚은 쉬운 단계: 어깨(0,0)·무릎(400,0) 일직선에서 엉덩이를 sag만큼 내리고, 뒤로 접힌 정강이는 위에서 내려다보는
   * 폰에 무릎 위쪽(화면 y −120)으로 비친다고 둔다(어깨–엉덩이–발목은 일직선에서 크게 벗어남)
   */
  const kneeSet = (sag: number) =>
    times.map((t) =>
      kpFrame(t, 0, { shoulder: { x: 0, y: 0 }, hip: { x: 200, y: 200 * Math.tan(rad(sag / 2)) }, knee: { x: 400, y: 0 }, ankle: { x: 400, y: -120 } }),
    );
  it('hipLine: 무릎 짚은 단계는 발목 대신 어깨–엉덩이–무릎으로 본다(일직선이면 걸리지 않는다)', () => {
    const r = judge(SIDE_PLANK_SPEC, 'front', kneeSet(4));
    expect(r.items[0]!.values.hipLine).toBeCloseTo(4, 0);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('hipLine: 무릎 짚은 단계라도 엉덩이가 25도 처지면 걸린다', () => {
    const r = judge(SIDE_PLANK_SPEC, 'front', kneeSet(25));
    expect(r.items[0]!.values.hipLine).toBeCloseTo(25, 0);
    expect(by(r.j, 'hipLine').hitIndexes).toEqual([0]);
  });
});

describe('CALF_RAISE_SPEC(판정 항목 없음, 반복만)', () => {
  it('어떤 반복도 걸리지 않는다', () => {
    const e = wave(110, 140);
    const f = times.map((t) => {
      const A = { x: 0, y: 400 };
      return kpFrame(t, 0, { knee: { x: 0, y: 200 }, ankle: A, bigToe: from(A, e(t), 60) });
    });
    const r = judge(CALF_RAISE_SPEC, 'side', f);
    expect(r.j.checks).toEqual([]);
    expect(hitIds(r.j)).toEqual([]);
  });
});

describe('NORDIC_CURL_SPEC(측면, 쉬는 자세 = 무릎 꿇고 선 자세)', () => {
  /** 무릎(0,0)에서 허벅지가 lean도 앞으로 기울고, 몸통은 엉덩이에서 허벅지보다 brk도 더 숙인다(엉덩이 각 180 − brk) */
  const set = (o: { brk?: number; brkLate?: number }) => {
    const lean = wave(5, 70);
    return times.map((t) => {
      const K = { x: 0, y: 0 };
      const H = from(K, lean(t), 150);
      // 마지막 20%(800~1000ms)만 꺾임 brkLate
      const b = t > 800 && t <= 1300 && o.brkLate !== undefined ? o.brkLate : (o.brk ?? 0);
      return kpFrame(t, 0, { knee: K, hip: H, shoulder: from(H, lean(t) + b, 200) });
    });
  };
  it('thighTiltTrace: 허벅지가 화면 수직과 이루는 각도(쉬는 자세 5, 끝 70)', () => {
    const tr = thighTiltTrace(set({}));
    expect(tr.find((p) => p.t === 0)!.deg).toBeCloseTo(5, 5);
    expect(tr.find((p) => p.t === 1000)!.deg).toBeCloseTo(70, 5);
  });
  it('바른 반복은 judge·guide 항목에 걸리지 않고 내려간 시간은 1초', () => {
    const r = judge(NORDIC_CURL_SPEC, 'side', set({}));
    expect(r.items[0]!.values.hipBreak).toBeCloseTo(0, 1);
    expect(r.items[0]!.values.lowerTime).toBe(1);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('hipBreak: 엉덩이가 35도 꺾이면 걸린다(기준 25 초과)', () => {
    const r = judge(NORDIC_CURL_SPEC, 'side', set({ brk: 35 }));
    expect(r.items[0]!.values.hipBreak).toBeCloseTo(35, 0);
    expect(by(r.j, 'hipBreak').hitIndexes).toEqual([0]);
  });
  it('hipBreak: 손으로 받는 마지막 20% 구간의 꺾임은 보지 않는다', () => {
    const r = judge(NORDIC_CURL_SPEC, 'side', set({ brkLate: 60 }));
    expect(r.items[0]!.values.hipBreak).toBeCloseTo(0, 1);
    expect(by(r.j, 'hipBreak').hitIndexes).toEqual([]);
  });
});

describe('GLUTE_BRIDGE_SPEC(측면, 쉬는 자세 = 엉덩이를 내린 누운 자세)', () => {
  /** 어깨(0,0)·엉덩이(300,0) 누운 몸, 엉덩이 각 135 → top */
  const set = (top: number) => {
    const a = wave(135, top);
    return times.map((t) => {
      const H = { x: 300, y: 0 };
      // 엉덩이→어깨는 화면 왼쪽(−90°), 무릎은 거기서 a도 돈 방향
      return kpFrame(t, 0, { shoulder: { x: 0, y: 0 }, hip: H, knee: from(H, -90 + a(t), 150) });
    });
  };
  it('바른 반복은 judge·guide 항목에 걸리지 않는다', () => {
    const r = judge(GLUTE_BRIDGE_SPEC, 'side', set(175));
    expect(r.items[0]!.values.lockout).toBeCloseTo(175, 0);
    expect(hitIds(r.j)).toEqual([]);
  });
  it('lockout: 맨 위 엉덩이 각 150도면 걸리고 163도는 힙 쓰러스트(165)와 달리 걸리지 않는다', () => {
    expect(by(judge(GLUTE_BRIDGE_SPEC, 'side', set(150)).j, 'lockout').hitIndexes).toEqual([0]);
    expect(by(judge(GLUTE_BRIDGE_SPEC, 'side', set(163)).j, 'lockout').hitIndexes).toEqual([]);
  });
});
