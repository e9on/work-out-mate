import { beforeEach, describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import type { RepTiming } from '../src/session/model';
import { __resetSpecsForTest, type CheckSpec, type ExerciseSpec } from '../src/form/spec';
import { jointIndex } from '../src/form/geometry';
import { kpFrame } from './helpers/kpFrames';

beforeEach(() => __resetSpecsForTest());

const mkSpec = (checks: CheckSpec[], extra: Partial<ExerciseSpec> = {}): ExerciseSpec => ({
  id: 'test',
  label: '테스트',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: checks.map((c) => c.id) }],
  defaultView: 'side',
  checks,
  ...extra,
});

const mkReps = (n: number): RepTiming[] =>
  Array.from({ length: n }, (_, i) => ({ index: i, startT: i * 1000, bottomT: i * 1000 + 500, endT: i * 1000 + 1000 }));

/** 반복마다 50ms 간격 프레임을 만든다. make(반복 번호, t, 바닥 여부) */
const mkFrames = (reps: RepTiming[], make: (i: number, t: number, atBottom: boolean) => KpFrame): KpFrame[] =>
  reps.flatMap((r, i) => {
    const out: KpFrame[] = [];
    for (let t = r.startT; t < r.endT; t += 50) out.push(make(i, t, Math.abs(t - r.bottomT) <= 150));
    return out;
  });

// 꼭짓점 elbow(0,0), shoulder(0,-1), wrist를 각도 deg로 둔다
const elbowAt = (t: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  return kpFrame(t, 0, {
    shoulder: { x: 0, y: -100 },
    elbow: { x: 0, y: 0 },
    wrist: { x: 100 * Math.sin(r), y: -100 * Math.cos(r) },
  });
};

const angleCheck: CheckSpec = {
  id: 'elbow', label: '팔꿈치', tier: 'judge', source: 'provisional', kind: 'angle',
  joints: ['shoulder', 'elbow', 'wrist'], at: 'bottom', op: 'lt', threshold: 150,
};

describe('공통 판정 엔진', () => {
  it('angle: 바닥 각도 160 3개, 120 2개 -> 120인 반복이 걸린다', () => {
    const spec = mkSpec([angleCheck]);
    const reps = mkReps(5);
    const frames = mkFrames(reps, (i, t) => elbowAt(t, i < 3 ? 160 : 120));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.values.elbow).toBeCloseTo(160);
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.hitIndexes).toEqual([3, 4]);
    expect(r.judged).toBe(5);
    expect(r.total).toBe(5);
    expect(r.hit).toBe(true);
    expect(r.value).toBeNull();
  });

  it('contact: 바닥에서 어깨 거리/아래팔 0.2, 0.2, 0.8 -> 세 번째만 걸린다', () => {
    const c: CheckSpec = {
      id: 'chest', label: '가슴', tier: 'judge', source: 'provisional', kind: 'contact',
      point: 'shoulder', ref: 'floorProne', scale: 'forearm', at: 'bottom', op: 'gt', threshold: 0.5,
    };
    const spec = mkSpec([c]);
    const reps = mkReps(3);
    // 손목 (0,0)~발끝 (1000,0)의 수평 바닥, 아래팔 길이 100, 어깨 높이는 바닥 위 20/20/80
    const frames = mkFrames(reps, (i, t, bottom) =>
      kpFrame(t, 0, {
        elbow: { x: 0, y: -100 },
        wrist: { x: 0, y: 0 },
        bigToe: { x: 1000, y: 0 },
        shoulder: { x: 50, y: bottom ? -[20, 20, 80][i]! : -200 },
      }),
    );
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[2]!.values.chest).toBeCloseTo(0.8);
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.hitIndexes).toEqual([2]);
  });

  it('사람 없음: 바닥 창이 kps null이면 noPerson이고 judged·hitIndexes에서 빠진다', () => {
    const spec = mkSpec([angleCheck]);
    const reps = mkReps(3);
    const frames = mkFrames(reps, (i, t, bottom) => (i === 1 && bottom ? { t, kps: null } : elbowAt(t, 120)));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[1]!.skipped.elbow).toBe('noPerson');
    expect(items[1]!.values.elbow).toBeNull();
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.judged).toBe(2);
    expect(r.hitIndexes).toEqual([0, 2]);
  });

  it('점수 낮음: 관절 점수가 MIN_SCORE 미만이면 lowScore', () => {
    const spec = mkSpec([angleCheck]);
    const reps = mkReps(1);
    const frames = mkFrames(reps, (_i, t) => {
      const f = elbowAt(t, 120);
      const e = jointIndex('elbow', 0);
      f.kps![e] = { ...f.kps![e]!, score: 0.1 };
      return f;
    });
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.skipped.elbow).toBe('lowScore');
  });

  it('기준 물체 없음: 발 점이 없어 floorStanding이 null이면 noReference, hit false', () => {
    const c: CheckSpec = {
      id: 'c', label: '접촉', tier: 'judge', source: 'provisional', kind: 'contact',
      point: 'knee', ref: 'floorStanding', scale: 'shin', at: 'bottom', op: 'lt', threshold: 5,
    };
    const spec = mkSpec([c]);
    const reps = mkReps(2);
    const frames = mkFrames(reps, (_i, t) => kpFrame(t, 0, { knee: { x: 0, y: -50 }, ankle: { x: 0, y: 0, score: 0 } }));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.skipped.c).toBe('noReference');
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.hit).toBe(false);
    expect(r.skipped).toBe('noReference');
    expect(r.judged).toBe(0);
  });

  it('tempo setMean: 내림 800, 900, 700ms 평균 800 < 1000이면 hit', () => {
    const c: CheckSpec = {
      id: 'tempo', label: '내림', tier: 'judge', source: 'provisional', kind: 'tempo',
      joints: ['shoulder', 'elbow', 'wrist'], phase: 'descent', startDropDeg: 10,
      op: 'lt', thresholdMs: 1000, aggregate: 'setMean',
    };
    const spec = mkSpec([c]);
    const downs = [800, 900, 700];
    const reps: RepTiming[] = downs.map((d, i) => ({ index: i, startT: i * 2000, bottomT: i * 2000 + d, endT: i * 2000 + d + 500 }));
    // 시작 후 100ms까지 180도, 그 뒤 급히 내려가 바닥에서 90도: 100ms 시점에 처음 변하므로 내림 시간이 d-100이 되지 않게 시작 직후부터 변화
    const frames = reps.flatMap((r) => {
      const out: KpFrame[] = [elbowAt(r.startT, 170)];
      for (let t = r.startT + 50; t <= r.endT; t += 50) out.push(elbowAt(t, t <= r.bottomT ? 120 : 170));
      return out;
    });
    const items = computeRepItems(spec, 'side', frames, reps);
    // 첫 변화 프레임이 startT+50 이므로 값은 d-50
    expect(items.map((i) => i.values.tempo)).toEqual([750, 850, 650]);
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.value).toBeCloseTo(750);
    expect(r.hit).toBe(true);
    expect(r.hitIndexes).toEqual([]);
  });

  it('tempo ascent: endT - bottomT', () => {
    const c: CheckSpec = {
      id: 'up', label: '올림', tier: 'info', source: 'provisional', kind: 'tempo',
      joints: ['shoulder', 'elbow', 'wrist'], phase: 'ascent', startDropDeg: 10,
      op: 'gt', thresholdMs: 0, aggregate: 'setMean',
    };
    const spec = mkSpec([c]);
    const reps = mkReps(2);
    const frames = mkFrames(reps, (_i, t) => elbowAt(t, 120));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.values.up).toBe(500);
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.value).toBe(500);
    expect(r.hit).toBe(false); // info는 항상 false
  });


  it('tempo descent: 내림 앞부분을 못 보면 값은 null(lowScore)이고 걸림에 들지 않는다', () => {
    const c: CheckSpec = {
      id: 'tempo', label: '내림', tier: 'judge', source: 'provisional', kind: 'tempo',
      joints: ['shoulder', 'elbow', 'wrist'], phase: 'descent', startDropDeg: 10,
      op: 'lt', thresholdMs: 1000, aggregate: 'perRep',
    };
    const spec = mkSpec([c]);
    const reps: RepTiming[] = [{ index: 0, startT: 0, bottomT: 500, endT: 1000 }];
    // 0~250ms는 사람 없음, 300ms부터 바닥 자세(120도), 올림에서 170도로 바뀐다
    const frames: KpFrame[] = [];
    for (let t = 0; t < 1000; t += 50) frames.push(t < 300 ? { t, kps: null } : elbowAt(t, t <= 500 ? 120 : 170));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.values.tempo).toBeNull();
    expect(items[0]!.skipped.tempo).toBe('lowScore');
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.hitIndexes).toEqual([]);
    expect(r.judged).toBe(0);
  });

  it('tempo descent: 변화가 바닥 프레임에서야 처음 보이면 값은 null(lowScore)이고 걸리지 않는다', () => {
    const c: CheckSpec = {
      id: 'tempo', label: '내림', tier: 'judge', source: 'provisional', kind: 'tempo',
      joints: ['shoulder', 'elbow', 'wrist'], phase: 'descent', startDropDeg: 10,
      op: 'lt', thresholdMs: 1000, aggregate: 'perRep',
    };
    const spec = mkSpec([c]);
    const reps: RepTiming[] = [{ index: 0, startT: 0, bottomT: 500, endT: 1000 }];
    const frames: KpFrame[] = [];
    for (let t = 0; t < 1000; t += 50) frames.push(elbowAt(t, t < 500 ? 170 : t === 500 ? 120 : 170));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.values.tempo).toBeNull();
    expect(items[0]!.skipped.tempo).toBe('lowScore');
    const r = judgeSet(spec, 'side', items, frames, reps).checks[0]!;
    expect(r.hitIndexes).toEqual([]);
    expect(r.judged).toBe(0);
  });

  it('발 관절(bigToe)은 점수 0.2여도 FOOT_MIN_SCORE 이상이라 값이 나온다', () => {
    const c: CheckSpec = {
      id: 'toe', label: '발끝', tier: 'judge', source: 'provisional', kind: 'angle',
      joints: ['ankle', 'heel', 'bigToe'], at: 'bottom', op: 'lt', threshold: 150,
    };
    const spec = mkSpec([c]);
    const reps = mkReps(1);
    const frames = mkFrames(reps, (_i, t) =>
      kpFrame(t, 0, { ankle: { x: 0, y: -50 }, heel: { x: 0, y: 0, score: 0.2 }, bigToe: { x: 100, y: 0, score: 0.2 } }),
    );
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[0]!.skipped.toe).toBeNull();
    expect(items[0]!.values.toe).toBeCloseTo(90);
  });

  it('tempo 사람 없음: contact·tempo도 바닥 창이 비면 noPerson', () => {
    const t1: CheckSpec = {
      id: 'tempo', label: '내림', tier: 'judge', source: 'provisional', kind: 'tempo',
      joints: ['shoulder', 'elbow', 'wrist'], phase: 'ascent', startDropDeg: 10,
      op: 'lt', thresholdMs: 1000, aggregate: 'perRep',
    };
    const spec = mkSpec([t1]);
    const reps = mkReps(1);
    const frames: KpFrame[] = mkFrames(reps, (_i, t) => ({ t, kps: null }));
    expect(computeRepItems(spec, 'side', frames, reps)[0]!.skipped.tempo).toBe('noPerson');
  });

  describe('fatigue', () => {
    const c: CheckSpec = {
      id: 'fat', label: '피로', tier: 'guide', source: 'provisional', kind: 'fatigue',
      minReps: 5, op: 'gt', threshold: 1.3,
    };
    it('3회 세트는 notEnoughReps, hit false', () => {
      const spec = mkSpec([c]);
      const reps = mkReps(3);
      const r = judgeSet(spec, 'side', computeRepItems(spec, 'side', [], reps), [], reps).checks[0]!;
      expect(r.skipped).toBe('notEnoughReps');
      expect(r.hit).toBe(false);
      expect(r.value).toBeNull();
    });
    it('6회: 올림 처음 2회 500, 마지막 3회 800이면 1.6', () => {
      const spec = mkSpec([c]);
      const ups = [500, 500, 600, 800, 800, 800];
      const reps: RepTiming[] = ups.map((u, i) => ({ index: i, startT: i * 2000, bottomT: i * 2000 + 500, endT: i * 2000 + 500 + u }));
      const r = judgeSet(spec, 'side', computeRepItems(spec, 'side', [], reps), [], reps).checks[0]!;
      expect(r.value).toBeCloseTo(1.6);
      expect(r.hit).toBe(true);
      expect(r.hitIndexes).toEqual([]);
    });
  });

  it('보기 방향: views에 없는 항목은 결과에 나오지 않는다', () => {
    const other: CheckSpec = { ...angleCheck, id: 'other' };
    const spec = mkSpec([angleCheck, other], {
      views: [
        { view: 'side', checks: ['elbow'] },
        { view: 'front', checks: ['other'] },
      ],
    });
    const reps = mkReps(2);
    const frames = mkFrames(reps, (_i, t) => elbowAt(t, 120));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(Object.keys(items[0]!.values)).toEqual(['elbow']);
    expect(judgeSet(spec, 'side', items, frames, reps).checks.map((c) => c.id)).toEqual(['elbow']);
  });

  it('custom: computeCustom 값을 쓰고 null이면 lowScore(사람 없음 검사 없음), setMedian은 info', () => {
    const perRep: CheckSpec = {
      id: 'cu', label: '맞춤', tier: 'judge', source: 'provisional', kind: 'custom', op: 'gt', threshold: 5, aggregate: 'perRep',
    };
    const med: CheckSpec = {
      id: 'med', label: '중앙', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian',
    };
    const spec = mkSpec([perRep, med], {
      computeCustom: () => ({ cu: [3, 9, null], med: [1, 5, null] }),
    });
    const reps = mkReps(3);
    const frames: KpFrame[] = reps.map((r) => ({ t: r.bottomT, kps: null }));
    const items = computeRepItems(spec, 'side', frames, reps);
    expect(items[2]!.skipped.cu).toBe('lowScore');
    expect(items[1]!.skipped.cu).toBeNull();
    const res = judgeSet(spec, 'side', items, frames, reps).checks;
    expect(res[0]!.hitIndexes).toEqual([1]);
    expect(res[0]!.judged).toBe(2);
    expect(res[1]!.value).toBe(3);
    expect(res[1]!.hit).toBe(false);
  });
});
