import { describe, expect, it } from 'vitest';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { Kp2, KpFrame } from '../src/form/halpe';
import { validateSpec, type ExerciseSpec, type Joint } from '../src/form/spec';
import { NEGATIVE_SPEC } from '../src/form/specs/negative';
import { PULLUP_SPEC } from '../src/form/specs/pullup';
import type { RepTiming } from '../src/session/model';
import { kpFrame, type JointPt } from './helpers/kpFrames';

const rad = (d: number) => (d * Math.PI) / 180;

/** 키프레임 [시각, 값]을 선형 보간한다 */
function lerp(keys: [number, number][], t: number): number {
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]!;
    const [t0, v0] = keys[i - 1]!;
    if (t <= t1) return t1 === t0 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return keys[keys.length - 1]![1];
}

/**
 * 정면 한 시점의 몸. 손목(0,0)은 철봉에 고정, 팔꿈치(0,100)(아래팔 길이 100), 어깨는 팔꿈치 각도대로.
 * 코는 y가 클수록 아래(철봉 아래). wristScore 0이면 손목이 화면 밖인 영상.
 */
function pose(t: number, elbowDeg: number, noseY: number, side: 0 | 1 = 0, wristScore = 0.9): KpFrame {
  const pts: Partial<Record<Joint, JointPt>> = {
    wrist: { x: 0, y: 0, score: wristScore },
    elbow: { x: 0, y: 100 },
    shoulder: { x: 100 * Math.sin(rad(elbowDeg)), y: 100 - 100 * Math.cos(rad(elbowDeg)) },
    nose: { x: 50, y: noseY },
  };
  return kpFrame(t, side, pts);
}

type Rep = { startT: number; bottomT: number; endT: number; elbow: [number, number][]; nose: [number, number][] };

function build(reps: Rep[], side: 0 | 1 = 0, wristScore = 0.9) {
  const frames: KpFrame[] = [];
  const timings: RepTiming[] = [];
  reps.forEach((r, i) => {
    for (let t = r.startT; t <= r.endT; t += 10) {
      frames.push(pose(t, lerp(r.elbow, t - r.startT), lerp(r.nose, t - r.startT), side, wristScore));
    }
    timings.push({ index: i, startT: r.startT, bottomT: r.bottomT, endT: r.endT });
  });
  return { frames, reps: timings };
}

function judge(spec: ExerciseSpec, frames: KpFrame[], reps: RepTiming[]) {
  const items = computeRepItems(spec, 'front', frames, reps);
  return judgeSet(spec, 'front', items, frames, reps);
}
const by = (j: ReturnType<typeof judge>, id: string) => j.checks.find((c) => c.id === id)!;

/** 턱걸이 한 번(2초). 매달림 hang → 당긴 꼭대기 top(1초) → 매달림. 코는 매달림에서 철봉 아래 300, 꼭대기에서 topNoseY */
function pullRep(i: number, hang: number, top: number, topNoseY: number): Rep {
  const s = i * 3000;
  return {
    startT: s,
    bottomT: s + 1000,
    endT: s + 2000,
    elbow: [[0, hang], [300, hang], [700, top], [1300, top], [1700, hang], [2000, hang]],
    nose: [[0, 300], [300, 300], [700, topNoseY], [1300, topNoseY], [1700, 300], [2000, 300]],
  };
}

describe('설정 검증', () => {
  it('두 설정 모두 문제가 없다', () => {
    expect(validateSpec(PULLUP_SPEC)).toEqual([]);
    expect(validateSpec(NEGATIVE_SPEC)).toEqual([]);
  });
  it('signal은 어깨-팔꿈치-손목이고 쉬는 쪽이 턱걸이 high, 네거티브 low', () => {
    expect(PULLUP_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'high' });
    expect(NEGATIVE_SPEC.signal).toEqual({ joints: ['shoulder', 'elbow', 'wrist'], restSide: 'low' });
  });
  it('둘 다 정면 보기에 항목 전부를 쓴다', () => {
    for (const spec of [PULLUP_SPEC, NEGATIVE_SPEC]) {
      expect(spec.views).toEqual([{ view: 'front', checks: spec.checks.map((c) => c.id) }]);
    }
  });
});

describe('PULLUP_SPEC', () => {
  it('매달림 팔꿈치가 150인 반복만 hangExtension에 걸린다', () => {
    const { frames, reps } = build([170, 170, 150, 170].map((h, i) => pullRep(i, h, 60, -40)));
    const h = by(judge(PULLUP_SPEC, frames, reps), 'hangExtension');
    expect(h.tier).toBe('judge');
    expect(h.hitIndexes).toEqual([2]);
    expect(h.judged).toBe(4);
  });

  it('코가 철봉 선보다 아래인 반복만 topReach에 걸린다', () => {
    const { frames, reps } = build([
      pullRep(0, 170, 60, -40),
      pullRep(1, 170, 60, 40),
      pullRep(2, 170, 60, -40),
    ]);
    const t = by(judge(PULLUP_SPEC, frames, reps), 'topReach');
    expect(t.hitIndexes).toEqual([1]);
    expect(t.judged).toBe(3);
  });

  it('손목이 화면 밖이면 topReach는 noReference이고 걸리지 않는다', () => {
    const { frames, reps } = build([pullRep(0, 170, 60, 40), pullRep(1, 170, 60, 40)], 0, 0);
    const t = by(judge(PULLUP_SPEC, frames, reps), 'topReach');
    expect(t.skipped).toBe('noReference');
    expect(t.judged).toBe(0);
    expect(t.hit).toBe(false);
    expect(t.hitIndexes).toEqual([]);
  });

  it('내려오기가 400ms인 반복만 lowering에 걸리고 600ms는 안 걸린다(문턱 500ms)', () => {
    const slow = pullRep(0, 170, 60, -40);
    // 문턱(500ms) 위: 내려오기 600ms
    const mid: Rep = { ...pullRep(1, 170, 60, -40), endT: 3000 + 1600, elbow: [[0, 170], [300, 170], [700, 60], [1300, 60], [1500, 170], [1600, 170]], nose: [[0, 300], [1600, 300]] };
    // 문턱 아래: 내려오기 400ms
    const fast: Rep = { ...pullRep(2, 170, 60, -40), endT: 6000 + 1400, elbow: [[0, 170], [300, 170], [700, 60], [1100, 60], [1200, 170], [1400, 170]], nose: [[0, 300], [1400, 300]] };
    const { frames, reps } = build([slow, mid, fast]);
    const l = by(judge(PULLUP_SPEC, frames, reps), 'lowering');
    expect(l.hitIndexes).toEqual([2]);
  });

  /** 왼팔·오른팔 프레임을 합친다. right가 null이면 오른팔은 가려진 것 */
  function bothArms(leftTop: number, rightTop: number | null) {
    const left = build([pullRep(0, 170, leftTop, -40), pullRep(1, 170, leftTop, -40)]);
    if (rightTop === null) return left;
    const right = build([pullRep(0, 170, rightTop, -40), pullRep(1, 170, rightTop, -40)], 1);
    const frames = left.frames.map((f, i) => ({
      t: f.t,
      kps: f.kps!.map((k, j): Kp2 => (right.frames[i]!.kps![j]!.score > k.score ? right.frames[i]!.kps![j]! : k)),
    }));
    return { frames, reps: left.reps };
  }

  it('꼭대기에서 좌우 팔꿈치 차이가 크면 symmetry에 걸린다', () => {
    const { frames, reps } = bothArms(60, 90);
    expect(by(judge(PULLUP_SPEC, frames, reps), 'symmetry').hitIndexes).toEqual([0, 1]);
  });

  it('좌우 차이가 작으면 걸리지 않는다', () => {
    const { frames, reps } = bothArms(60, 65);
    const s = by(judge(PULLUP_SPEC, frames, reps), 'symmetry');
    expect(s.hit).toBe(false);
    expect(s.judged).toBe(2);
  });

  it('한쪽 팔이 가려지면 symmetry는 lowScore이고 걸림이 아니다', () => {
    const { frames, reps } = bothArms(60, null);
    const s = by(judge(PULLUP_SPEC, frames, reps), 'symmetry');
    expect(s.skipped).toBe('lowScore');
    expect(s.hitIndexes).toEqual([]);
  });
});

/** 네거티브 한 번. 위(팔 굽힘 60)에서 시작해 descentMs 동안 내려와 매달림(170)에서 0.5초 머문 뒤 올라간다 */
function negRep(i: number, descentMs: number, profile?: [number, number][]): Rep {
  const s = i * 20000;
  const bottom = 100 + descentMs;
  return {
    startT: s,
    bottomT: s + bottom,
    endT: s + bottom + 1000,
    elbow: profile ?? [[0, 60], [100, 60], [bottom, 170], [bottom + 500, 170], [bottom + 1000, 60]],
    nose: [[0, -40], [100, -40], [bottom, 300], [bottom + 1000, 300]],
  };
}

describe('NEGATIVE_SPEC', () => {
  it('내림 6000ms는 통과, 2000ms는 descent에 걸린다', () => {
    const { frames, reps } = build([negRep(0, 6000), negRep(1, 2000)]);
    const d = by(judge(NEGATIVE_SPEC, frames, reps), 'descent');
    expect(d.tier).toBe('judge');
    expect(d.hitIndexes).toEqual([1]);
    expect(d.judged).toBe(2);
  });

  it('내림 5000ms는 통과, 3800ms는 descent(문턱 4300ms)에 걸린다', () => {
    const { frames, reps } = build([negRep(0, 5000), negRep(1, 3800)]);
    const d = by(judge(NEGATIVE_SPEC, frames, reps), 'descent');
    expect(d.hitIndexes).toEqual([1]);
  });

  it('끝까지 안 내려온 반복(팔꿈치 150)은 endExtension에 걸린다', () => {
    const { frames, reps } = build([negRep(0, 6000), { ...negRep(1, 6000), elbow: [[0, 60], [100, 60], [6100, 150], [6600, 150], [7100, 60]] }]);
    expect(by(judge(NEGATIVE_SPEC, frames, reps), 'endExtension').hitIndexes).toEqual([1]);
  });

  it('시작 때 코가 철봉 아래인 반복은 startHeight에 걸리고, 손목이 안 보이면 noReference다', () => {
    const low = { ...negRep(1, 6000), nose: [[0, 40], [100, 40], [6100, 300], [7100, 300]] as [number, number][] };
    const { frames, reps } = build([negRep(0, 6000), low]);
    expect(by(judge(NEGATIVE_SPEC, frames, reps), 'startHeight').hitIndexes).toEqual([1]);

    const hidden = build([negRep(0, 6000), low], 0, 0);
    const s = by(judge(NEGATIVE_SPEC, hidden.frames, hidden.reps), 'startHeight');
    expect(s.skipped).toBe('noReference');
    expect(s.hitIndexes).toEqual([]);
  });

  it('마지막 1/3을 빨리 지나간 반복만 endDrop에 걸린다', () => {
    // 60→96.7(2000ms), 96.7→133.3(2000ms), 133.3→170(200ms)
    const fastEnd: [number, number][] = [[0, 60], [100, 60], [2100, 96.67], [4100, 133.33], [4300, 170], [4800, 170], [5300, 60]];
    const base = negRep(0, 6000);
    const bad: Rep = { ...negRep(1, 4200, fastEnd), nose: [[0, -40], [4300, 300], [5300, 300]] };
    const { frames, reps } = build([base, bad]);
    const e = by(judge(NEGATIVE_SPEC, frames, reps), 'endDrop');
    expect(e.hitIndexes).toEqual([1]);
    expect(e.judged).toBe(2);
  });
});
