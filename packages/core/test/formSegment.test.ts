import { describe, expect, it } from 'vitest';
import type { KpFrame } from '../src/form/halpe';
import { segmentReps } from '../src/form/segment';
import type { ExerciseSpec } from '../src/form/spec';
import { DEAD_HANG_SPEC, NEGATIVE_SPEC, PUSHUP_SPEC } from '../src/form/specs';
import { angleTrace } from '../src/form/specs/common';
import { framesOf } from './helpers/elbowFrames';

/** 쉬는 값 rest에서 peak까지 갔다 오는 부드러운 한 번(주기 periodMs) */
const bump = (rest: number, peak: number, periodMs: number) => (t: number) =>
  rest + (peak - rest) * 0.5 * (1 - Math.cos((2 * Math.PI * t) / periodMs));

describe('segmentReps', () => {
  it('170→90→170 세 번과 앞뒤 준비 동작: 반복 3개, 준비 동작은 세지 않는다', () => {
    const prep = (t: number) => 170 + 10 * Math.sin(t / 150);
    const frames = [
      ...framesOf(1500, prep),
      ...framesOf(6000, (t) => bump(170, 90, 2000)(t % 2000), 1533),
      ...framesOf(1500, prep, 1533 + 6033),
    ];
    const reps = segmentReps(frames, PUSHUP_SPEC, 'side');
    expect(reps).toHaveLength(3);
    reps.forEach((r, i) => {
      expect(r.index).toBe(i);
      expect(r.startT).toBeLessThan(r.bottomT);
      expect(r.bottomT).toBeLessThan(r.endT);
      // 바닥은 본 동작 구간(1533~7566) 안에 든다
      expect(r.bottomT).toBeGreaterThanOrEqual(1533);
      expect(r.bottomT).toBeLessThanOrEqual(7566);
      // 복귀는 다듬기로 "구간 쉬는 쪽 극값 −5° 안에 처음 든 시각"이라, 마지막 반복은 끝난 뒤 준비 동작(170±10)의
      // 높은 쪽(175 이상)에 든 시각일 수 있다. 준비 동작 한 주기(약 0.95초) 안이다
      expect(r.endT).toBeLessThanOrEqual(7566 + 950);
      // startT는 다듬기(refineRepTimings)로 출발 직전 쉬는 쪽 극값이라, 첫 반복은 준비 동작의 쉬는 자세(170±10)일 수 있다.
      // 그래도 쉬는 자세 시각이어야 한다(각도 165 이상)
      expect(angleTrace(frames, ['shoulder', 'elbow', 'wrist'], 0).find((p) => p.t === r.startT)!.deg).toBeGreaterThanOrEqual(165);
    });
  });

  it('깊이 20°뿐인 흔들림은 반복이 아니다', () => {
    const frames = framesOf(6000, (t) => bump(170, 150, 1500)(t % 1500));
    expect(segmentReps(frames, PUSHUP_SPEC, 'side')).toEqual([]);
  });

  it('쉬는 쪽이 low인 신호(네거티브)에서도 나눈다', () => {
    // 위(굽힘 60°)에서 쉬다가 160°까지 내려갔다 돌아옴
    const frames = framesOf(6000, (t) => bump(60, 160, 2000)(t % 2000));
    expect(segmentReps(frames, NEGATIVE_SPEC, 'front')).toHaveLength(3);
  });

  it('신호가 없는 설정은 빈 배열', () => {
    const spec: ExerciseSpec = { ...PUSHUP_SPEC, signal: undefined };
    expect(segmentReps(framesOf(3000, bump(170, 90, 2000)), spec, 'side')).toEqual([]);
  });

  it('버티기 설정은 사람이 보이는 첫·끝 프레임으로 가짜 반복 하나', () => {
    const frames: KpFrame[] = [{ t: 0, kps: null }, ...framesOf(3000, () => 175, 100), { t: 4000, kps: null }];
    const reps = segmentReps(frames, DEAD_HANG_SPEC, 'front');
    expect(reps).toHaveLength(1);
    expect(reps[0]!.startT).toBe(100);
    expect(reps[0]!.endT).toBe(frames[frames.length - 2]!.t);
  });

  it('사람이 없는 프레임뿐이면 빈 배열', () => {
    expect(segmentReps([{ t: 0, kps: null }], PUSHUP_SPEC, 'side')).toEqual([]);
    expect(segmentReps([{ t: 0, kps: null }], DEAD_HANG_SPEC, 'front')).toEqual([]);
    expect(segmentReps([], PUSHUP_SPEC, 'side')).toEqual([]);
  });

  it('쉬는 값이 반복마다 175→160→145로 흘러도 3개 모두 나뉜다', () => {
    const rests = [175, 160, 145];
    const frames = framesOf(6000, (t) => bump(rests[Math.floor(t / 2000)] ?? 145, 80, 2000)(t % 2000));
    expect(segmentReps(frames, PUSHUP_SPEC, 'side')).toHaveLength(3);
  });

  it('쉬는 구간이 관절 null로 500ms 넘게 가려지면 그 틈을 가로지르는 반복은 만들지 않고, 두 반복이 하나로 합쳐지지 않는다', () => {
    // 규칙: 관절이 없는 틈이 500ms를 넘으면 신호를 거기서 끊고, 틈에 걸친 반복은 버린다.
    const all = framesOf(6000, (t) => bump(170, 90, 2000)(t % 2000));
    const frames: KpFrame[] = all.map((f) => (f.t >= 1700 && f.t <= 2300 ? { t: f.t, kps: null } : f));
    const reps = segmentReps(frames, PUSHUP_SPEC, 'side');
    // 첫 반복은 오른쪽 봉우리가, 둘째 반복은 왼쪽 봉우리가 틈에 가려져 버려지고 셋째만 남는다
    expect(reps).toHaveLength(1);
    for (const r of reps) expect(r.startT > 2300 || r.endT < 1700).toBe(true);
  });

  /** 꺾은선(시각 ms, 각도)을 선형 보간해 33ms 간격 프레임으로 */
  const poly = (pts: [number, number][]) =>
    framesOf(pts[pts.length - 1]![0], (t) => {
      for (let i = 1; i < pts.length; i++) {
        const [t0, a0] = pts[i - 1]!;
        const [t1, a1] = pts[i]!;
        if (t <= t1) return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0);
      }
      return pts[pts.length - 1]![1];
    });

  it('바닥 되튐 175→60→85→60→175는 반복 1개', () => {
    const reps = segmentReps(poly([[0, 175], [500, 175], [1200, 60], [1800, 85], [2400, 60], [3400, 175], [3900, 175]]), PUSHUP_SPEC, 'side');
    expect(reps).toHaveLength(1);
  });

  it('하강 중 멈칫 175→115→140→60→175는 반복 1개이고 startT는 175에서 벗어난 시각', () => {
    const frames = poly([[0, 175], [300, 175], [1000, 115], [1700, 140], [2500, 60], [3500, 175], [4000, 175]]);
    const reps = segmentReps(frames, PUSHUP_SPEC, 'side');
    expect(reps).toHaveLength(1);
    // 140 되튐 지점(약 1200ms)이 아니라 처음 175에서 15° 벗어난 300ms 근처여야 한다
    expect(reps[0]!.startT).toBeLessThan(700);
  });
});
