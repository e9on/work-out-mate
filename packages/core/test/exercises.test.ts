import { describe, expect, it } from 'vitest';
import { EXERCISES, createTracker, replay } from '../src/exercises/runner';
import { isExerciseId } from '../src/exercises/definitions';
import { equipmentsOf, isUnilateral } from '../src/exercises/equipment';
import { resolveItem } from '../src/exercises/resolveItem';
import { resolveVariant } from '../src/exercises/variant';
import type { ExerciseId } from '../src/exercises/definitions';
import { LM } from '../src/types';
import type { TrackerState } from '../src/exercises/runner';
import { buildPose, buildSidePlank, series } from './helpers/poseBuilder';

/** 준비 자세 보정 중인지(reps 상태의 phase) */
const isCal = (s: TrackerState) => s.kind === 'reps' && s.phase === 'calibrating';

/** a에서 b로 n프레임 선형 변화(끝점 제외) */
function lin(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n);
}
/** rest → bottom → rest 한 번. */
function oneRep(rest: number, bottom: number, n = 15): number[] {
  return [...Array(5).fill(rest), ...lin(rest, bottom, n), ...Array(3).fill(bottom), ...lin(bottom, rest, n), ...Array(5).fill(rest)];
}
/**
 * 준비 자세 v에서 약 1초(30프레임) 정지. squat·pushup·dumbbellBench는 준비 자세를 기준으로
 * 보정(700ms 정지)한 뒤에 세므로 합성 반복 앞에 붙인다.
 */
/** 푸시업·벤치의 준비 자세(엎드림·누움): image 몸통이 수평 */
const FLAT = { torso: 'flat' } as const;
function ready(v: number): number[] {
  return Array(30).fill(v);
}

describe('운동 6종: 완전한 1회', () => {
  it('squat: 무릎 175→90→175', () => {
    expect(replay('squat', series([...ready(175), ...oneRep(175, 90)], 'knee')).count).toBe(1);
  });
  it('pushup: 팔꿈치 170→85→170', () => {
    expect(replay('pushup', series([...ready(170), ...oneRep(170, 85)], 'elbow', 33, FLAT)).count).toBe(1);
  });
  it('dumbbellBench: 양팔 170→85→170', () => {
    expect(replay('dumbbellBench', series([...ready(170), ...oneRep(170, 85)], 'elbow', 33, FLAT)).count).toBe(1);
  });
  it('pullup: 팔꿈치 170→70→170', () => {
    expect(replay('pullup', series(oneRep(170, 70), 'elbow')).count).toBe(1);
  });
  it('negative: 팔꿈치 40→170→40', () => {
    expect(replay('negative', series(oneRep(40, 170, 90), 'elbow')).count).toBe(1);
  });
  it('푸시업: 맨 위가 155°까지만 펴지고 바닥이 115°까지만 내려가는 반복 3회 → 3', () => {
    // 실측(옆 바닥 촬영): 준비 자세 166~169, 위 155~157, 바닥 90~114. 한 회 43프레임 x 33ms = 약 1.4초.
    const v = [...ready(168), ...oneRep(155, 115), ...oneRep(155, 115), ...oneRep(155, 115)];
    expect(replay('pushup', series(v, 'elbow', 33, FLAT)).count).toBe(3);
  });
  it('푸시업: 카메라 각도로 전체가 −15° 밀려도(준비 153, 위 140, 바닥 100) 3회 → 3', () => {
    // 고정 임계값(복귀>150)으로는 맨 위 140이 복귀선을 못 넘어 0이 된다.
    const v = [...ready(153), ...oneRep(140, 100), ...oneRep(140, 100), ...oneRep(140, 100)];
    expect(replay('pushup', series(v, 'elbow', 33, FLAT)).count).toBe(3);
  });
  it('2회 연속이면 2', () => {
    const v = [...ready(170), ...oneRep(170, 85), ...oneRep(170, 85)];
    expect(replay('pushup', series(v, 'elbow', 33, FLAT)).count).toBe(2);
  });
});

describe('pullup은 팔꿈치 각도로만 판별', () => {
  it('손목이 코 아래여도 80° 이하로 굽혔다 펴면 1', () => {
    const frames = series(oneRep(170, 75), 'elbow', 33, { wristAboveNose: false });
    expect(replay('pullup', frames).count).toBe(1);
  });
  it('손목이 코 위여도 마찬가지로 1', () => {
    const frames = series(oneRep(170, 75), 'elbow', 33, { wristAboveNose: true });
    expect(replay('pullup', frames).count).toBe(1);
  });
});

describe('dumbbellBench', () => {
  // 신호는 팔 뻗음(pressLift): 사진 위 손목 높이 / 팔 길이. buildPose flat은 elbow 170 → 약 99, 120 → 약 75, 85 → 약 46
  it('바닥에서 조금 올렸다 다시 내린 것은 세지 않고, 맨 위까지 밀어 올렸을 때 1회로 센다', () => {
    // 맨 위 → 바닥 → 반쯤(120) → 다시 바닥 → 맨 위
    const vals = [...ready(170), ...lin(170, 85, 15), ...lin(85, 120, 10), ...lin(120, 85, 10), ...lin(85, 170, 15), ...Array(10).fill(170)];
    const frames = series(vals, 'elbow', 33, FLAT);
    const r = replay('dumbbellBench', frames);
    expect(r.count).toBe(1);
    // 반쯤 올린 120(약 75)에서는 세지 않고, 맨 위 가까이(baseline - 15 = 약 84 이상) 돌아온 마지막 올림에서 센다
    const lastRiseStart = frames[30 + 15 + 10 + 10]!.t;
    expect(r.reps[0]!.endT).toBeGreaterThan(lastRiseStart);
  });
  it('한쪽 팔(왼쪽)이 안 보여도 보이는 팔로 1회를 세고 paused는 false', () => {
    const frames = series([...ready(170), ...oneRep(170, 85)], 'elbow', 33, { ...FLAT, hidden: [LM.L_ELBOW, LM.L_WRIST] });
    const r = replay('dumbbellBench', frames);
    expect(r.count).toBe(1);
    expect(r.diagnosis).toBe('ok');
  });
  it('한쪽 팔(13,15)만 hidden이어도 마찬가지', () => {
    const frames = series([...ready(170), ...oneRep(170, 85)], 'elbow', 33, { ...FLAT, hidden: [13, 15] });
    const r = replay('dumbbellBench', frames);
    expect(r.count).toBe(1);
    expect(r.diagnosis).toBe('ok');
  });
  it('양팔이 모두 hidden이면 count 0, paused', () => {
    const frames = series(oneRep(170, 85), 'elbow', 33, { hidden: [13, 15, 14, 16] });
    const r = replay('dumbbellBench', frames);
    expect(r.count).toBe(0);
    expect(r.diagnosis).toBe('notVisible');
  });
});

describe('negative', () => {
  it('outMs는 내려온(40→170) 구간 시간', () => {
    // 100 초과 시점 ~ 140 이상 시점. 선형 40→170을 90프레임(약 3000ms)에 걸쳐 진행.
    const n = 90;
    const frames = series(oneRep(40, 170, n), 'elbow');
    const r = replay('negative', frames);
    expect(r.reps).toHaveLength(1);
    // 100→140 구간은 전체의 40/130. EMA 지연이 같은 폭으로 양쪽에 걸리므로 시간차는 유지된다.
    const expected = (40 / 130) * n * 33;
    expect(Math.abs(r.reps[0]!.outMs - expected)).toBeLessThanOrEqual(50);
  });
});

describe('deadHang', () => {
  it('손목이 코보다 위, 팔꿈치 170으로 5초 → heldMs 약 5000', () => {
    const frames = Array.from({ length: 152 }, (_, i) =>
      buildPose({ t: i * 33, elbow: 170, wristAboveNose: true }),
    );
    const r = replay('deadHang', frames);
    expect(Math.abs(r.heldMs - 5000)).toBeLessThanOrEqual(100);
    expect(r.reps).toHaveLength(0);
  });
  it('손목이 코 아래면 시간이 올라가지 않는다', () => {
    const frames = Array.from({ length: 60 }, (_, i) => buildPose({ t: i * 33, elbow: 170 }));
    expect(replay('deadHang', frames).heldMs).toBe(0);
  });
  it('팔꿈치가 구부러지면(< 150) holding이 아니다', () => {
    const frames = Array.from({ length: 60 }, (_, i) =>
      buildPose({ t: i * 33, elbow: 110, wristAboveNose: true }),
    );
    expect(replay('deadHang', frames).heldMs).toBe(0);
  });
  it('관련 랜드마크가 안 보이면 paused', () => {
    const frames = Array.from({ length: 10 }, (_, i) =>
      buildPose({ t: i * 33, elbow: 170, wristAboveNose: true, hidden: [LM.NOSE] }),
    );
    expect(replay('deadHang', frames).diagnosis).toBe('notVisible');
  });
});

describe('createTracker와 replay', () => {
  const cases: Array<['squat' | 'pushup' | 'negative', ReturnType<typeof series>]> = [
    ['squat', series([...ready(175), ...oneRep(175, 90)], 'knee')],
    ['pushup', series([...ready(170), ...oneRep(170, 85)], 'elbow', 33, FLAT)],
    ['negative', series(oneRep(40, 170, 90), 'elbow')],
  ];
  it.each(cases)('%s: 프레임 단위 push 결과 = replay 결과', (id, frames) => {
    const tr = createTracker(id);
    let last = tr.state();
    for (const f of frames) last = tr.push(f);
    const { reps, ...rest } = replay(id, frames);
    expect(last).toEqual(rest);
    expect(tr.state()).toEqual(last);
    expect(reps.length).toBe(last.count);
    expect(last.lastRep).toEqual(reps[reps.length - 1] ?? null);
  });

  it('push는 각 프레임에서 즉시 현재 상태를 돌려준다', () => {
    const tr = createTracker('squat');
    const frames = series([...ready(175), ...oneRep(175, 90)], 'knee');
    const counts = frames.map((f) => tr.push(f).count);
    // 완료 프레임 이전에는 0, 마지막에는 1. 중간에 줄어들지 않는다.
    expect(counts[0]).toBe(0);
    expect(counts[counts.length - 1]).toBe(1);
    for (let i = 1; i < counts.length; i++) expect(counts[i]!).toBeGreaterThanOrEqual(counts[i - 1]!);
  });

  it('EXERCISES는 32종을 모두 가진다', () => {
    expect(Object.keys(EXERCISES).sort()).toEqual([
      'bulgarianSplitSquat', 'calfRaise', 'deadHang', 'deadlift', 'dumbbellBench', 'dumbbellCurl', 'dumbbellFly',
      'gluteBridge', 'hammerCurl', 'hangingKneeRaise', 'hipThrust',
      'inclineDumbbellPress', 'invertedRow',
      'latPulldown', 'lateralRaise', 'lunge', 'negative', 'nordicCurl', 'oneArmLatPulldown', 'oneArmRow', 'overheadPress', 'overheadTricepsExtension', 'plank',
      'preacherCurl', 'pullup', 'pushup', 'romanianDeadlift', 'ropePushdown', 'shoulderPress', 'sidePlank', 'squat', 'tbarRow',
    ]);
    expect(Object.keys(EXERCISES)).toHaveLength(32);
  });
});

describe('NaN 방어', () => {
  /** 한 프레임(index 3)의 양쪽 어깨·팔꿈치 좌표를 같게 만들어 각도를 NaN으로 만든다. */
  function poison(frames: ReturnType<typeof series>) {
    return frames.map((f, i) => {
      if (i !== 3) return f;
      const bad = buildPose({ t: f.t, elbow: 170 });
      for (const side of [0, 1]) {
        const s = bad.world[LM.L_SHOULDER + side]!;
        const e = bad.world[LM.L_ELBOW + side]!;
        e.x = s.x; e.y = s.y; e.z = s.z;
      }
      return bad;
    });
  }

  it.each([
    ['pushup', 85],
    ['pullup', 70],
    ['dumbbellBench', 85],
    ['negative', -1],
  ] as const)('%s: NaN 각도 프레임이 끼어도 이후 반복이 정상적으로 세진다', (id, bottom) => {
    const v = id === 'negative' ? oneRep(40, 170, 90) : [...ready(170), ...oneRep(170, bottom)];
    const flat = id === 'pushup' || id === 'dumbbellBench' ? FLAT : {};
    expect(replay(id, poison(series(v, 'elbow', 33, flat))).count).toBe(1);
  });

  it('squat도 마찬가지(무릎)', () => {
    const frames = series([...ready(175), ...oneRep(175, 90)], 'knee').map((f, i) => {
      if (i !== 3) return f;
      const bad = buildPose({ t: f.t });
      for (const side of [0, 1]) {
        const h = bad.world[LM.L_HIP + side]!;
        const k = bad.world[LM.L_KNEE + side]!;
        k.x = h.x; k.y = h.y; k.z = h.z;
      }
      return bad;
    });
    expect(replay('squat', frames).count).toBe(1);
  });
});

describe('pullup·negative 신호는 양팔 팔꿈치 각도 평균', () => {
  /** 왼팔은 left도, 오른팔은 right도인 포즈(오른팔 좌표를 다른 포즈에서 가져옴). */
  function asym(left: number, right: number, opts: { hidden?: number[] } = {}) {
    const a = buildPose({ t: 0, elbow: left, ...opts });
    const b = buildPose({ t: 0, elbow: right });
    for (const i of [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST]) {
      a.world[i] = { ...b.world[i]! };
      a.image[i] = { ...b.image[i]!, visibility: a.image[i]!.visibility };
    }
    return a;
  }
  const uniform = (id: 'pullup' | 'negative', deg: number) =>
    EXERCISES[id].signal(buildPose({ t: 0, elbow: deg }));
  const sig = (id: 'pullup' | 'negative', f: ReturnType<typeof buildPose>) =>
    EXERCISES[id].signal(f);

  it.each(['pullup', 'negative'] as const)('%s: 왼팔 120, 오른팔 160이면 평균', (id) => {
    const expected = (uniform(id, 120)! + uniform(id, 160)!) / 2;
    expect(sig(id, asym(120, 160))).toBeCloseTo(expected, 5);
    // 가시성이 한쪽이 높아도(왼팔) 평균이어야 한다
    const f = asym(120, 160);
    for (const i of [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST]) f.image[i]!.visibility = 0.6;
    expect(sig(id, f)).toBeCloseTo(expected, 5);
  });

  it.each(['pullup', 'negative'] as const)('%s: 한쪽 팔만 보이면 그쪽 값', (id) => {
    const f = asym(120, 160, { hidden: [LM.L_ELBOW, LM.L_WRIST] });
    expect(sig(id, f)).toBeCloseTo(uniform(id, 160)!, 5);
    const g = asym(120, 160);
    for (const i of [LM.R_ELBOW, LM.R_WRIST]) g.image[i]!.visibility = 0;
    expect(sig(id, g)).toBeCloseTo(uniform(id, 120)!, 5);
  });

  it.each(['pullup', 'negative'] as const)('%s: 둘 다 안 보이면 null', (id) => {
    const f = buildPose({ t: 0, elbow: 120, hidden: [LM.L_ELBOW, LM.L_WRIST, LM.R_ELBOW, LM.R_WRIST] });
    expect(sig(id, f)).toBeNull();
  });
});

describe('negative: 바닥에 닿는 즉시 센다', () => {
  it('enter→turn이 약 300ms인 빠른 내려오기도 1회(교정은 outMs로 따로)', () => {
    const v = [...Array(5).fill(40), ...lin(40, 170, 30), ...Array(10).fill(170)];
    const r = replay('negative', series(v, 'elbow'));
    expect(r.count).toBe(1);
    expect(r.reps[0]!.outMs).toBeLessThan(400);
  });
  it('위(40)에서 바닥(170)까지 내려가고 끝나도 1', () => {
    const v = [...Array(5).fill(40), ...lin(40, 170, 90), ...Array(10).fill(170)];
    expect(replay('negative', series(v, 'elbow')).count).toBe(1);
  });
});

describe('준비 자세 보정 상태(phase === calibrating)', () => {
  it.each(['squat', 'pushup', 'dumbbellBench'] as const)('%s: 처음엔 calibrating, 1초 정지 뒤 false', (id) => {
    const key = id === 'squat' ? 'knee' : 'elbow';
    const tr = createTracker(id);
    const frames = series(ready(170), key, 33, id === 'squat' ? {} : FLAT);
    expect(isCal(tr.push(frames[0]!))).toBe(true);
    let last = tr.state();
    for (const f of frames.slice(1)) last = tr.push(f);
    expect(isCal(last)).toBe(false);
  });
  it.each(['pullup', 'negative', 'deadHang'] as const)('%s: 보정 없음(항상 false)', (id) => {
    const tr = createTracker(id);
    expect(isCal(tr.push(buildPose({ t: 0, elbow: 170 })))).toBe(false);
  });
});

describe('수정 1회차: 준비 자세 확인(몸통 방향)', () => {
  const at = (frames: ReturnType<typeof series>, t0: number) => frames.map((f) => ({ ...f, t: f.t + t0 }));

  it('pushup: 서 있는 자세(몸통 수직, 팔 170°)로 1초 가만히 있어도 보정되지 않는다', () => {
    const tr = createTracker('pushup');
    let s = tr.state();
    for (const f of series(ready(170), 'elbow')) s = tr.push(f);
    expect(isCal(s)).toBe(true);
    expect(s.baseline).toBeNull();
  });

  it('pushup: 서 있다가 엎드려(수평) 1초 → 보정 → 반복 3회 → 3', () => {
    const standing = series([...ready(170), ...ready(170)], 'elbow');
    const t0 = standing[standing.length - 1]!.t + 33;
    const v = [...ready(168), ...oneRep(155, 115), ...oneRep(155, 115), ...oneRep(155, 115)];
    const r = replay('pushup', [...standing, ...at(series(v, 'elbow', 33, FLAT), t0)]);
    expect(isCal(r)).toBe(false);
    expect(r.baseline).toBeCloseTo(168, 0);
    expect(r.count).toBe(3);
  });

  it('pushup: 서서 팔을 굽혔다 편 뒤 엎드려도 가짜 1회가 생기지 않는다', () => {
    const standing = series([...ready(170), ...oneRep(170, 90)], 'elbow');
    const t0 = standing[standing.length - 1]!.t + 33;
    const r = replay('pushup', [...standing, ...at(series(ready(168), 'elbow', 33, FLAT), t0)]);
    expect(r.count).toBe(0);
  });

  it('squat: 수평 자세는 보정되지 않는다', () => {
    const tr = createTracker('squat');
    let s = tr.state();
    for (const f of series(ready(175), 'knee', 33, FLAT)) s = tr.push(f);
    expect(isCal(s)).toBe(true);
    expect(s.baseline).toBeNull();
  });

  it('dumbbellBench: 몸통 수직이면 보정되지 않고, 수평이면 보정된다', () => {
    const a = createTracker('dumbbellBench');
    let s = a.state();
    for (const f of series(ready(170), 'elbow')) s = a.push(f);
    expect(isCal(s)).toBe(true);
    const b = createTracker('dumbbellBench');
    for (const f of series(ready(170), 'elbow', 33, FLAT)) s = b.push(f);
    expect(isCal(s)).toBe(false);
  });

  it('ready 함수: 어깨나 엉덩이가 안 보이면 null', () => {
    for (const id of ['squat', 'pushup', 'dumbbellBench'] as const) {
      const def = EXERCISES[id];
      expect(def.ready(buildPose({ t: 0, hidden: [LM.L_SHOULDER, LM.R_SHOULDER] }))).toBeNull();
      expect(def.ready(buildPose({ t: 0, hidden: [LM.L_HIP, LM.R_HIP] }))).toBeNull();
    }
  });

  it('보정 중 신호가 끊겨도(null) calibrating은 true로 남는다', () => {
    const tr = createTracker('pushup');
    tr.push(buildPose({ t: 0, elbow: 170, torso: 'flat' }));
    const s = tr.push(buildPose({ t: 33, elbow: 170, torso: 'flat', hidden: [LM.L_ELBOW, LM.R_ELBOW] }));
    expect(isCal(s)).toBe(true);
  });
});

describe('몸통 기울기는 world 좌표 기준(#3)', () => {
  type Pt = { x: number; y: number; z: number };
  type Frame = ReturnType<typeof buildPose>;
  /** 어깨(11,12)를 s, 엉덩이(23,24)를 h에 둔 사본. which로 world/image 중 어느 쪽을 바꿀지 고른다. */
  function withTorso(f: Frame, which: 'world' | 'image', s: Pt, h: Pt): Frame {
    const edit = (lm: Frame['world']) =>
      lm.map((p, i) => {
        if (i === LM.L_SHOULDER || i === LM.R_SHOULDER) return { ...p, ...s };
        if (i === LM.L_HIP || i === LM.R_HIP) return { ...p, ...h };
        return p;
      });
    return { ...f, [which]: edit(f[which]) };
  }
  const deg = (d: number) => (d * Math.PI) / 180;
  const ready = (id: 'pushup' | 'squat' | 'dumbbellBench', f: Frame) =>
    EXERCISES[id].ready(f);
  const HORIZ_S = { x: -0.25, y: 0, z: 0 }, HORIZ_H = { x: 0.25, y: 0, z: 0 };

  it('world는 수평인데 image는 세로로 서 있어도 lyingReady는 true', () => {
    const f = withTorso(buildPose({ t: 0 }), 'world', HORIZ_S, HORIZ_H);
    expect(ready('dumbbellBench', f)).toBe(true);
    expect(ready('squat', f)).toBe(false);
  });

  // 2026-12-30 촬영: 손잡이를 집으려 허리를 숙였을 때 푸시업 세트가 시작됐다
  it('몸통만 수평이고 무릎이 서 있으면(허리 숙임) 푸시업 준비 자세가 아니다, 벤치는 그대로', () => {
    const flatTorso = withTorso(buildPose({ t: 0 }), 'world', HORIZ_S, HORIZ_H);
    // 다리를 펴고 숙임: 무릎이 엉덩이 바로 아래(어깨→무릎 선이 수평에서 약 63°)
    const bentOver = { ...flatTorso, world: flatTorso.world.map((p, i) => (i === LM.L_KNEE || i === LM.R_KNEE ? { ...p, x: 0.25, y: 1.0, z: 0 } : p)) };
    expect(ready('pushup', bentOver)).toBe(false);
    expect(ready('dumbbellBench', bentOver)).toBe(true);
    expect(ready('pushup', buildPose({ t: 0, torso: 'flat' }))).toBe(true);
  });

  it('world 수평 + 세로 화면처럼 image를 세로로 늘려 45°로 보여도 lyingReady는 true', () => {
    const f = withTorso(
      withTorso(buildPose({ t: 0 }), 'world', HORIZ_S, HORIZ_H),
      'image', { x: 0.3, y: 0.3, z: 0 }, { x: 0.5, y: 0.5, z: 0 },
    );
    expect(ready('dumbbellBench', f)).toBe(true);
  });

  it('world 50° 기울기를 image만 가로로 1.78배 늘려 약 29°로 보이게 해도 false', () => {
    const t = deg(50);
    const w = withTorso(buildPose({ t: 0 }), 'world', { x: 0, y: 0, z: 0 }, { x: 0.5 * Math.cos(t), y: 0.5 * Math.sin(t), z: 0 });
    const f = withTorso(w, 'image', { x: 0.3, y: 0.3, z: 0 }, { x: 0.3 + 0.2 * 1.78, y: 0.5, z: 0 });
    expect(ready('pushup', f)).toBe(false);
  });

  it('world 기준 수평에서 50° 기울면 image가 수평이어도 false', () => {
    const t = deg(50);
    const tilted = withTorso(buildPose({ t: 0 }), 'world', { x: 0, y: 0, z: 0 }, { x: 0.5 * Math.cos(t), y: 0.5 * Math.sin(t), z: 0 });
    const f = withTorso(tilted, 'image', { x: 0.3, y: 0.5, z: 0 }, { x: 0.6, y: 0.5, z: 0 });
    expect(ready('pushup', f)).toBe(false);
  });

  it('world 기준 수직이면 image가 수평이어도 squat ready는 true', () => {
    const f = withTorso(buildPose({ t: 0 }), 'image', { x: 0.3, y: 0.5, z: 0 }, { x: 0.6, y: 0.5, z: 0 });
    expect(ready('squat', f)).toBe(true);
    expect(ready('pushup', f)).toBe(false);
  });

  it('깊이(z) 방향으로 누운 몸통도 수평으로 본다', () => {
    const f = withTorso(buildPose({ t: 0 }), 'world', { x: 0, y: 0, z: -0.25 }, { x: 0, y: 0, z: 0.25 });
    expect(ready('dumbbellBench', f)).toBe(true);
  });

  describe('한쪽만 보일 때는 같은 쪽 어깨·엉덩이끼리 짝짓는다', () => {
    const hideOf = (idx: number[]) => buildPose({ t: 0, hidden: idx });
    // 기본 포즈: 어깨(11,12) y=0.3, 엉덩이(23,24) y=0.6 world 수직. 왼쪽/오른쪽을 서로 다른 z로 둬 반대편 짝이면 기울어 보이게 한다.
    const skewed = (hidden: number[]) => {
      const f = hideOf(hidden);
      const world = f.world.map((p, i) => (i === LM.R_SHOULDER || i === LM.R_HIP ? { ...p, z: 0.3 } : p));
      return { ...f, world };
    };
    it('왼쪽만 보임 -> 정상 판정(서 있음)', () => {
      const f = skewed([LM.R_SHOULDER, LM.R_HIP]);
      expect(ready('squat', f)).toBe(true);
      expect(ready('pushup', f)).toBe(false);
    });
    it('왼쪽 어깨 + 오른쪽 엉덩이만 보임 -> null', () => {
      const f = skewed([LM.R_SHOULDER, LM.L_HIP]);
      expect(ready('squat', f)).toBeNull();
      expect(ready('pushup', f)).toBeNull();
    });
    it('전부 숨김 -> null', () => {
      const f = skewed([LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP]);
      expect(ready('squat', f)).toBeNull();
    });
    it('양쪽 다 보이면 중점', () => {
      expect(ready('squat', skewed([]))).toBe(true);
    });
  });
});

describe('TrackerState 판별 유니온과 진단(#4, #2)', () => {
  const allHidden = Array.from({ length: 33 }, (_, i) => i);

  it('squat 트래커 상태는 kind가 reps', () => {
    const s = createTracker('squat').push(buildPose({ t: 0, knee: 175 }));
    expect(s.kind).toBe('reps');
  });

  it('deadHang 트래커 상태는 kind가 hold', () => {
    const s = createTracker('deadHang').push(buildPose({ t: 0, elbow: 170, wristAboveNose: true }));
    expect(s.kind).toBe('hold');
  });

  it('관절을 다 가리면 reps·hold 모두 notVisible', () => {
    const hidden = buildPose({ t: 0, hidden: allHidden });
    expect(createTracker('squat').push(hidden).diagnosis).toBe('notVisible');
    expect(createTracker('pullup').push(hidden).diagnosis).toBe('notVisible');
    expect(createTracker('deadHang').push(hidden).diagnosis).toBe('notVisible');
  });

  it('서 있는 자세의 pushup 보정 중에는 notReady', () => {
    const tr = createTracker('pushup');
    let s = tr.state();
    for (const f of series(ready(170), 'elbow')) s = tr.push(f);
    expect(s.diagnosis).toBe('notReady');
  });

  it('준비 자세로 보정되면 ok', () => {
    const tr = createTracker('pushup');
    let s = tr.state();
    for (const f of series(ready(170), 'elbow', 33, FLAT)) s = tr.push(f);
    expect(s.diagnosis).toBe('ok');
  });

  it('3초 타임아웃 때 본 최고점이 준비 자세다우면(관측값 보정) ok', () => {
    const wobble = Array.from({ length: 140 }, (_, i) => (Math.floor(i / 6) % 2 === 0 ? 170 : 120));
    const tr = createTracker('pushup');
    let s = tr.state();
    for (const f of series(wobble, 'elbow', 33, FLAT)) s = tr.push(f);
    expect(s.kind === 'reps' && s.phase !== 'calibrating').toBe(true);
    expect(s.diagnosis).toBe('ok');
  });

  it('3초 타임아웃 때 본 값이 모두 기준 하한(140°) 아래면 기본값 보정이라 calibratedByDefault', () => {
    const wobble = Array.from({ length: 140 }, (_, i) => (Math.floor(i / 6) % 2 === 0 ? 130 : 100));
    const tr = createTracker('pushup');
    let s = tr.state();
    for (const f of series(wobble, 'elbow', 33, FLAT)) s = tr.push(f);
    expect(s.kind === 'reps' && s.phase !== 'calibrating').toBe(true);
    expect(s.diagnosis).toBe('calibratedByDefault');
  });

  it('보정 없는 운동은 보이면 ok', () => {
    expect(createTracker('pullup').push(buildPose({ t: 0, elbow: 170 })).diagnosis).toBe('ok');
  });

  it('운동별 시작 방식과 idleEndMs', () => {
    expect(EXERCISES.squat.start).toBe('calibrate');
    expect(EXERCISES.pushup.start).toBe('calibrate');
    expect(EXERCISES.dumbbellBench.start).toBe('calibrate');
    expect(EXERCISES.pullup.start).toBe('pose');
    expect(EXERCISES.pullup.startPose).toBeTypeOf('function');
    expect(EXERCISES.deadHang.start).toBe('pose');
    expect(EXERCISES.negative.start).toBe('visible');
    expect(EXERCISES.negative.idleEndMs).toBe(8000);
    for (const id of ['squat', 'pushup', 'dumbbellBench', 'pullup', 'deadHang'] as const) {
      expect(EXERCISES[id].idleEndMs).toBe(5000);
    }
  });

  it('mode 판별자: squat·pushup·dumbbellBench는 adaptive, pullup·negative는 fixed', () => {
    for (const id of ['squat', 'pushup', 'dumbbellBench'] as const) expect(EXERCISES[id].mode).toBe('adaptive');
    for (const id of ['pullup', 'negative'] as const) expect(EXERCISES[id].mode).toBe('fixed');
  });
});

// ---- 묶음 2·3: 남은 운동 11개(임시 세기 정의) ----
type Tri = readonly [number, number, number];
const T = {
  elbow: [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST] as Tri,
  knee: [LM.L_HIP, LM.L_KNEE, LM.L_ANKLE] as Tri,
  hip: [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE] as Tri,
  raise: [LM.L_HIP, LM.L_SHOULDER, LM.L_ELBOW] as Tri,
  fly: [LM.R_SHOULDER, LM.L_SHOULDER, LM.L_ELBOW] as Tri,
};
/** 세 점 a-b-c에서 c를 b 둘레로 돌려 각도를 deg로 맞춘다(좌우 같은 번호 쌍 모두, image·world 모두, 2D). */
function setAngle(f: ReturnType<typeof buildPose>, tri: Tri, deg: number): void {
  const mirror = (i: number) => (i === LM.R_SHOULDER ? LM.L_SHOULDER : i === LM.L_SHOULDER ? LM.R_SHOULDER : i % 2 === 1 ? i + 1 : i - 1);
  for (const t of [tri, [mirror(tri[0]), mirror(tri[1]), mirror(tri[2])] as unknown as Tri]) {
    for (const arr of [f.image, f.world]) {
      const [a, b, c] = [arr[t[0]]!, arr[t[1]]!, arr[t[2]]!];
      const len = Math.hypot(c.x - b.x, c.y - b.y) || 0.15;
      const base = Math.atan2(a.y - b.y, a.x - b.x);
      const th = base + (deg * Math.PI) / 180;
      c.x = b.x + len * Math.cos(th);
      c.y = b.y + len * Math.sin(th);
    }
  }
}
function seriesOf(values: number[], tri: Tri, extra: Partial<Omit<Parameters<typeof buildPose>[0], 't'>> = {}) {
  return values.map((v, i) => {
    const f = buildPose({ ...extra, t: i * 33 });
    setAngle(f, tri, v);
    return f;
  });
}
const ids11 = ['plank', 'lunge', 'dumbbellFly', 'lateralRaise', 'dumbbellCurl', 'hammerCurl', 'ropePushdown', 'latPulldown', 'tbarRow', 'romanianDeadlift', 'deadlift'] as const;

describe('운동 11종 추가', () => {
  it('11개 모두 EXERCISES에 있고 plank만 hold', () => {
    for (const id of ids11) {
      expect(EXERCISES[id].id).toBe(id);
      expect(EXERCISES[id].kind).toBe(id === 'plank' ? 'hold' : 'reps');
    }
  });
  it('한쪽 운동(런지·덤벨컬·해머컬·원암 로우·불가리안·프리처 컬·사이드 플랭크·원암 랫풀다운)은 어떤 도구에서 isUnilateral이 참이다', () => {
    const list: ExerciseId[] = ['lunge', 'dumbbellCurl', 'hammerCurl', 'oneArmRow', 'bulgarianSplitSquat', 'preacherCurl', 'sidePlank', 'oneArmLatPulldown'];
    for (const ex of list) expect(equipmentsOf(ex).some((eq) => isUnilateral(ex, eq))).toBe(true);
    const others = (Object.keys(EXERCISES) as ExerciseId[]).filter((ex) => !list.includes(ex));
    for (const ex of others) expect(equipmentsOf(ex).some((eq) => isUnilateral(ex, eq))).toBe(false);
  });
  describe('isExerciseId', () => {
    it('운동 id만 참이다', () => {
      expect(isExerciseId('squat')).toBe(true);
      expect(isExerciseId('x')).toBe(false);
      expect(isExerciseId('toString')).toBe(false);
      expect(isExerciseId('constructor')).toBe(false);
      expect(isExerciseId('')).toBe(false);
    });
  });
  const three = (rest: number, bottom: number) => [...ready(rest), ...oneRep(rest, bottom), ...oneRep(rest, bottom), ...oneRep(rest, bottom)];
  it.each([
    ['dumbbellCurl', T.elbow, 170, 50],
    ['hammerCurl', T.elbow, 170, 50],
    ['lunge', T.knee, 170, 95],
    ['lateralRaise', T.raise, 15, 90],
    // 데드리프트는 바닥(엉덩이 각 80)이 쉬는 자세다
    ['deadlift', T.hip, 80, 178],
    ['romanianDeadlift', T.hip, 175, 90],
  ] as const)('%s: 3회', (id, tri, rest, bottom) => {
    expect(replay(id, seriesOf(three(rest, bottom), tri)).count).toBe(3);
  });
  // 새 운동(2026-12-11): 숄더·오버헤드 프레스는 팔꿈치를 굽힌 자세가 쉬는 자세(restSide low)
  it.each([
    ['shoulderPress', T.elbow, 90, 170],
    ['overheadPress', T.elbow, 70, 170],
    ['overheadTricepsExtension', T.elbow, 170, 70],
    ['bulgarianSplitSquat', T.knee, 170, 100],
  ] as const)('%s: 3회(새 운동)', (id, tri, rest, bottom) => {
    expect(EXERCISES[id].kind).toBe('reps');
    expect(replay(id, seriesOf(three(rest, bottom), tri)).count).toBe(3);
  });
  // 원암 로우·힙 쓰러스트는 몸통이 가로에 가까운 자세에서 한다(힙 쓰러스트는 엉덩이를 내린 엉덩이 각 100이 쉬는 자세)
  it.each([
    ['oneArmRow', T.elbow, 170, 80],
    ['hipThrust', T.hip, 100, 175],
  ] as const)('%s: 몸통이 가로인 자세로 3회(새 운동)', (id, tri, rest, bottom) => {
    expect(replay(id, seriesOf(three(rest, bottom), tri, FLAT)).count).toBe(3);
  });
  it.each(['oneArmRow', 'hipThrust'] as const)('%s: 몸통이 가로면 준비 자세, 똑바로 서면 아니다', (id) => {
    const def = EXERCISES[id];
    if (def.kind !== 'reps' || def.mode !== 'adaptive') throw new Error(id);
    expect(def.ready(buildPose({ t: 0, ...FLAT }))).toBe(true);
    expect(def.ready(buildPose({ t: 0 }))).toBe(false);
  });
  // 새 운동(맨몸 작업): 인버티드 로우·인클라인 덤벨 프레스는 서 있지만 않으면, 프리처 컬은 누워 있지만 않으면 준비 자세
  it.each([
    ['invertedRow', T.elbow, 170, 80],
    // 인클라인 덤벨 프레스는 팔꿈치 각도 대신 몸통 대비 팔 들림 각도(엉덩이-어깨-팔꿈치)를 센다
    ['inclineDumbbellPress', T.raise, 165, 70],
  ] as const)('%s: 몸통이 누운 자세로 3회(새 운동)', (id, tri, rest, bottom) => {
    expect(EXERCISES[id].kind).toBe('reps');
    expect(replay(id, seriesOf(three(rest, bottom), tri, FLAT)).count).toBe(3);
  });
  // 실제 세트(2026-12-21): 덤벨 옆에서 손목 점이 튀어 팔꿈치 각도가 한 프레임에 147°→18°로 바뀌었다.
  // 팔 들림 각도는 손목을 쓰지 않으므로 팔꿈치 각도만 튀면 세지 않는다
  it('inclineDumbbellPress: 팔 들림이 그대로면 팔꿈치 각도가 튀어도 0회', () => {
    expect(replay('inclineDumbbellPress', seriesOf(three(170, 20), T.elbow, FLAT)).count).toBe(0);
  });
  it.each(['invertedRow', 'inclineDumbbellPress'] as const)('%s: 몸통이 가로면 준비 자세, 똑바로 서면 아니다', (id) => {
    const def = EXERCISES[id];
    if (def.kind !== 'reps' || def.mode !== 'adaptive') throw new Error(id);
    expect(def.ready(buildPose({ t: 0, ...FLAT }))).toBe(true);
    expect(def.ready(buildPose({ t: 0 }))).toBe(false);
  });
  it('preacherCurl: 팔꿈치 170→50 ×3 = 3회, 누운 자세는 준비 자세가 아니다', () => {
    expect(replay('preacherCurl', seriesOf(three(170, 50), T.elbow)).count).toBe(3);
    const def = EXERCISES.preacherCurl;
    if (def.kind !== 'reps' || def.mode !== 'adaptive') throw new Error('preacherCurl');
    expect(def.ready(buildPose({ t: 0 }))).toBe(true);
    expect(def.ready(buildPose({ t: 0, ...FLAT }))).toBe(false);
  });
  it('dumbbellFly: 팔 벌림 90→165→90 ×3 = 3회(누운 자세)', () => {
    expect(replay('dumbbellFly', seriesOf(three(90, 165), T.fly, FLAT)).count).toBe(3);
  });
  it.each([
    ['ropePushdown', T.elbow, 70, 165],
    ['latPulldown', T.elbow, 170, 70],
    ['tbarRow', T.elbow, 170, 80],
  ] as const)('%s: 3회(고정 임계값)', (id, tri, rest, bottom) => {
    // buildPose는 허벅지가 세로인 선 몸이라 랫풀다운은 '일어섬'으로 보고 세지 않는다. 무릎을 가려 팔 각도만 보게 한다(일어섬은 latPulldownCount.test.ts)
    const extra = id === 'latPulldown' ? { hidden: [LM.L_KNEE, LM.R_KNEE] } : {};
    expect(replay(id, seriesOf([...oneRep(rest, bottom), ...oneRep(rest, bottom), ...oneRep(rest, bottom)], tri, extra)).count).toBe(3);
  });
  it('oneArmLatPulldown: 팔꿈치 170→70 ×3 = 3회, 한쪽 팔만 보여도 팔을 위로 뻗으면 시작한다', () => {
    // 무릎을 가려 팔 각도만 본다(위 고정 임계값 시험과 같은 이유)
    expect(replay('oneArmLatPulldown', seriesOf([...oneRep(170, 70), ...oneRep(170, 70), ...oneRep(170, 70)], T.elbow, { hidden: [LM.L_KNEE, LM.R_KNEE] })).count).toBe(3);
    const def = EXERCISES.oneArmLatPulldown;
    if (def.kind !== 'reps' || def.start !== 'pose') throw new Error('oneArmLatPulldown');
    const far = [LM.L_HIP, LM.R_HIP, LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST];
    expect(def.startPose!(buildPose({ t: 0, elbow: 170, wristAboveNose: true, hidden: far }))).toBe(true);
    expect(def.startPose!(buildPose({ t: 0, elbow: 170, hidden: far }))).toBe(false);
  });
  // 실제 세트(2026-12-22): 팔꿈치를 80~95°까지 당겼는데 운동 중 3D 각도는 84~104°로 나와 105° 문턱을 자주 못 넘었다
  // 2026-12-30 촬영 2D: 내려 편 팔 156~159°, 당김 68~85°. 편 팔이 155°대여도 센다
  it('tbarRow: 편 팔 155°·당김 105°여도 3회', () => {
    expect(replay('tbarRow', seriesOf([...oneRep(155, 105), ...oneRep(155, 105), ...oneRep(155, 105)], T.elbow)).count).toBe(3);
  });
  // 실제 세트(2026-12-22): 앉은 기구에 엉덩이가 가려져 몸통 판정이 안 나와 시작조차 못 했다
  it('latPulldown 시작 자세: 엉덩이가 가려져도 팔을 위로 뻗어 바를 잡으면 시작한다', () => {
    const def = EXERCISES.latPulldown;
    if (def.kind !== 'reps' || def.start !== 'pose') throw new Error('latPulldown');
    const seated = [LM.L_HIP, LM.R_HIP, LM.L_KNEE, LM.R_KNEE, LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST];
    expect(def.startPose!(buildPose({ t: 0, elbow: 170, wristAboveNose: true, hidden: seated }))).toBe(true);
    expect(def.startPose!(buildPose({ t: 0, elbow: 170, hidden: seated }))).toBe(false);
  });
  it('ropePushdown: 윗자세 팔꿈치 100°에서 시작해도 3회', () => {
    const v = [...oneRep(100, 165), ...oneRep(100, 165), ...oneRep(100, 165)];
    expect(replay('ropePushdown', seriesOf(v, T.elbow)).count).toBe(3);
  });
  it('plank: 몸통 수평 5초 버티면 heldMs ≈ 5000', () => {
    const frames = Array.from({ length: 160 }, (_, i) => buildPose({ t: i * 33, torso: 'flat' }));
    const r = replay('plank', frames);
    expect(r.kind).toBe('hold');
    expect(r.heldMs).toBeGreaterThan(4500);
    expect(r.heldMs).toBeLessThanOrEqual(5300);
  });
  it('plank: 버티기는 holding만 보므로 쓰이지 않는 startPose가 없다', () => {
    expect('startPose' in EXERCISES.plank).toBe(false);
  });
  it('plank: 서 있으면(몸통 수직) 버티기가 아니다', () => {
    const frames = Array.from({ length: 160 }, (_, i) => buildPose({ t: i * 33 }));
    expect(replay('plank', frames).heldMs).toBe(0);
  });
});

// ---- 새 운동 ②(맨몸 작업): 행잉 니 레이즈·사이드 플랭크·카프 레이즈·노르딕 컬·글루트 브리지 ----
describe('새 운동 ② 세기', () => {
  const T2 = {
    hip: [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE] as Tri,
    ankle: [LM.L_KNEE, LM.L_ANKLE, LM.L_FOOT_INDEX] as Tri,
  };
  const three = (rest: number, bottom: number) => [...ready(rest), ...oneRep(rest, bottom), ...oneRep(rest, bottom), ...oneRep(rest, bottom)];
  const adaptiveDef = (id: 'calfRaise' | 'nordicCurl' | 'gluteBridge') => {
    const def = EXERCISES[id];
    if (def.kind !== 'reps' || def.mode !== 'adaptive') throw new Error(id);
    return def;
  };

  it('LM에 MediaPipe 발 점(뒤꿈치 29·30, 발끝 31·32)이 있다', () => {
    expect([LM.L_HEEL, LM.R_HEEL, LM.L_FOOT_INDEX, LM.R_FOOT_INDEX]).toEqual([29, 30, 31, 32]);
  });

  it('카프 레이즈는 발목 신호로 5회를 센다', () => {
    // 2026-12-30 촬영 2D: 내린 88~95° → 든 115~122°
    const vals = [...ready(92), ...Array.from({ length: 5 }, () => oneRep(92, 120)).flat()];
    const r = replay('calfRaise', seriesOf(vals, T2.ankle));
    expect(r.count).toBe(5);
    expect(EXERCISES.calfRaise.start).toBe('calibrate');
    // 서 있으면 준비 자세, 누우면 아니다
    expect(adaptiveDef('calfRaise').ready(buildPose({ t: 0 }))).toBe(true);
    expect(adaptiveDef('calfRaise').ready(buildPose({ t: 0, ...FLAT }))).toBe(false);
  });
  it('카프 레이즈는 발끝이 안 보이면 신호가 없다', () => {
    const f = buildPose({ t: 0, hidden: [LM.L_FOOT_INDEX, LM.R_FOOT_INDEX] });
    expect(EXERCISES.calfRaise.signal(f)).toBeNull();
  });

  it('글루트 브리지는 누운 준비 자세에서 시작한다', () => {
    const def = adaptiveDef('gluteBridge');
    expect(def.start).toBe('calibrate');
    expect(def.ready(buildPose({ t: 0, ...FLAT }))).toBe(true);
    expect(def.ready(buildPose({ t: 0 }))).toBe(false);
    // 엉덩이 각 135(내린 자세) → 175(올린 자세) ×3
    expect(replay('gluteBridge', seriesOf(three(135, 175), T2.hip, FLAT)).count).toBe(3);
    // 서 있으면 보정 중 notReady
    const tr = createTracker('gluteBridge');
    let s = tr.state();
    for (const f of seriesOf(ready(135), T2.hip)) s = tr.push(f);
    expect(s.diagnosis).toBe('notReady');
  });

  /** 무릎 꿇고 선 몸을 무릎 둘레로 lean도 앞으로 기울인다(허벅지·몸통 일직선, world·image 모두) */
  function nordicPose(t: number, lean: number) {
    const f = buildPose({ t });
    const r = (lean * Math.PI) / 180;
    for (const arr of [f.image, f.world]) {
      for (const [k, h, s] of [[LM.L_KNEE, LM.L_HIP, LM.L_SHOULDER], [LM.R_KNEE, LM.R_HIP, LM.R_SHOULDER]] as const) {
        const K = arr[k]!;
        arr[h] = { ...arr[h]!, x: K.x + 0.2 * Math.sin(r), y: K.y - 0.2 * Math.cos(r) };
        arr[s] = { ...arr[s]!, x: K.x + 0.5 * Math.sin(r), y: K.y - 0.5 * Math.cos(r) };
      }
    }
    return f;
  }
  it('노르딕 컬은 허벅지 기울기(world)로 센다: 5 → 45 ×3 = 3회, 무릎 꿇고 선 자세가 준비 자세', () => {
    const frames = three(5, 45).map((v, i) => nordicPose(i * 33, v));
    expect(EXERCISES.nordicCurl.signal(frames[0]!)).toBeCloseTo(5, 5);
    expect(replay('nordicCurl', frames).count).toBe(3);
    expect(adaptiveDef('nordicCurl').ready(nordicPose(0, 5))).toBe(true);
    expect(adaptiveDef('nordicCurl').ready(buildPose({ t: 0, ...FLAT }))).toBe(false);
  });

  it('행잉 니 레이즈: 매달려 엉덩이 각 175 → 80 ×3 = 3회(고정 임계값, 시작 자세는 매달림)', () => {
    const def = EXERCISES.hangingKneeRaise;
    expect(def.kind).toBe('reps');
    if (def.kind !== 'reps' || def.mode !== 'fixed') throw new Error('hangingKneeRaise');
    expect(def.start).toBe('pose');
    const vals = [...oneRep(175, 80), ...oneRep(175, 80), ...oneRep(175, 80)];
    expect(replay('hangingKneeRaise', seriesOf(vals, T2.hip, { wristAboveNose: true })).count).toBe(3);
  });
  it('행잉 니 레이즈 시작 자세(sideHangHolding): 측면에서 먼 팔이 가려져도 매달림으로 본다', () => {
    const def = EXERCISES.hangingKneeRaise;
    const farHidden = [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST];
    const hang = buildPose({ t: 0, elbow: 170, wristAboveNose: true, hidden: farHidden });
    expect(def.startPose!(hang)).toBe(true);
    // 매달리기(두 팔 필요)는 같은 몸에서 판단하지 못한다
    expect(EXERCISES.deadHang.holding(hang)).toBeNull();
    // 손목이 코 아래면 매달림이 아니다
    expect(def.startPose!(buildPose({ t: 0, elbow: 170, hidden: farHidden }))).toBe(false);
    // 팔꿈치를 굽혀 매달리면(150 미만) 아니다
    expect(def.startPose!(buildPose({ t: 0, elbow: 120, wristAboveNose: true, hidden: farHidden }))).toBe(false);
    // 코가 안 보이면 판단하지 않는다
    expect(def.startPose!(buildPose({ t: 0, elbow: 170, wristAboveNose: true, hidden: [...farHidden, LM.NOSE] }))).toBeNull();
  });

  it('사이드 플랭크는 버티기이고 일직선이면 holding이다', () => {
    const def = EXERCISES.sidePlank;
    expect(def.kind).toBe('hold');
    expect(def.start).toBe('pose');
    if (def.kind !== 'hold') throw new Error('sidePlank');
    expect(def.holding(buildSidePlank(0, 0))).toBe(true);
    expect(def.holding(buildSidePlank(0, 25))).toBe(true);
  });
  it('사이드 플랭크는 엉덩이가 처지면 holding이 아니다', () => {
    const def = EXERCISES.sidePlank;
    if (def.kind !== 'hold') throw new Error('sidePlank');
    // 정면 기준 어깨-엉덩이-발목 각 140(처짐 40 > 30)
    expect(def.holding(buildSidePlank(0, 40))).toBe(false);
    // 서 있으면 아니다
    expect(def.holding(buildPose({ t: 0 }))).toBe(false);
    // 관절이 안 보이면 판단하지 않는다
    expect(def.holding(buildSidePlank(0, 0, 0))).toBeNull();
  });
  it('무릎 짚은 사이드 플랭크(정강이 뒤로 접힘): 어깨–엉덩이–무릎이 일직선이면 holding이다', () => {
    const def = EXERCISES.sidePlank;
    if (def.kind !== 'hold') throw new Error('sidePlank');
    // 발목이 무릎 뒤로 접혀 어깨–엉덩이–발목은 일직선에서 45° 벗어나지만 무릎 기준은 일직선
    expect(def.holding(buildSidePlank(0, 0, 1, { kneeDown: true }))).toBe(true);
    expect(def.holding(buildSidePlank(0, 25, 1, { kneeDown: true }))).toBe(true);
  });
  it('무릎 짚은 사이드 플랭크라도 엉덩이가 처지면 holding이 아니다', () => {
    const def = EXERCISES.sidePlank;
    if (def.kind !== 'hold') throw new Error('sidePlank');
    expect(def.holding(buildSidePlank(0, 45, 1, { kneeDown: true }))).toBe(false);
  });
  it('무릎 짚은 사이드 플랭크도 버티기 시간을 잰다', () => {
    const frames = Array.from({ length: 120 }, (_, i) => buildSidePlank(i * 33, i < 90 ? 0 : 45, 1, { kneeDown: true }));
    const r = replay('sidePlank', frames);
    if (r.kind !== 'hold') throw new Error('hold');
    expect(r.heldMs).toBeGreaterThan(2000);
  });
  it('사이드 플랭크 버티기 시간을 잰다(처지면 멈춤)', () => {
    const frames = Array.from({ length: 120 }, (_, i) => buildSidePlank(i * 33, i < 90 ? 0 : 45));
    const r = replay('sidePlank', frames);
    expect(r.kind).toBe('hold');
    if (r.kind !== 'hold') throw new Error('hold');
    expect(r.heldMs).toBeGreaterThan(2000);
    expect(r.heldMs).toBeLessThan(3300);
  });
});

describe('resolveItem', () => {
  it('도구 없는 스쿼트는 무게로 도구를 정한다', () => {
    expect(resolveItem({ exercise: 'squat', weightKg: 60 })).toEqual({
      equipment: 'barbell',
      variant: resolveVariant('squat', undefined, 'barbell'),
      unilateral: false,
    });
  });
  it('런지 덤벨은 한쪽 운동 여부가 isUnilateral과 같다', () => {
    const r = resolveItem({ exercise: 'lunge', equipment: 'dumbbell' });
    expect(r.equipment).toBe('dumbbell');
    expect(r.unilateral).toBe(isUnilateral('lunge', 'dumbbell', r.variant));
  });
  it('바벨 컬에 번갈아가 저장돼 있으면 기본 방식으로 돌아온다', () => {
    const r = resolveItem({ exercise: 'dumbbellCurl', equipment: 'barbell', variant: 'alternating' });
    expect(r.variant).toBe(resolveVariant('dumbbellCurl', undefined, 'barbell'));
    expect(r.variant).not.toBe('alternating');
  });
});
