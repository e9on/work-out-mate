import { describe, expect, it } from 'vitest';
import { armImageAngleOf } from '../src/exercises/signals';
import { replay, createTracker } from '../src/exercises/runner';
import { armFrames as frames, frame, DT } from './helpers/armFrames';
import { buildPose } from './helpers/poseBuilder';
import type { PoseFrame } from '../src/types';

describe('번갈아 추적기', () => {
  it('오른팔 3번과 왼팔 3번을 번갈아 하면 3회', () => {
    const s = replay('dumbbellCurl', frames(['R', 'L', 'R', 'L', 'R', 'L']), 'alternating');
    expect(s.count).toBe(3);
    expect(s.reps).toHaveLength(3);
    expect(s.lastArmPair?.first.side).toBe('right');
    expect(s.lastArmPair?.second.side).toBe('left');
    expect(s.diagnosis).toBe('ok');
    expect(s.baseline).not.toBeNull();
  });

  it('해머 컬도 같다', () => {
    expect(replay('hammerCurl', frames(['R', 'L', 'R', 'L']), 'alternating').count).toBe(2);
  });

  it('오른팔만 3번 하면 0회', () => {
    expect(replay('dumbbellCurl', frames(['R', 'R', 'R']), 'alternating').count).toBe(0);
  });

  it('마지막에 오른팔만 한 번 더 하고 끝나면 횟수는 그대로', () => {
    expect(replay('dumbbellCurl', frames(['R', 'L', 'R']), 'alternating').count).toBe(1);
  });

  it('왼팔 점이 안 보이면 0회이고 notVisible, 예외 없음', () => {
    const s = replay('dumbbellCurl', frames(['R', 'L', 'R', 'L'], { hideLeft: true }), 'alternating');
    expect(s.count).toBe(0);
    expect(s.diagnosis).toBe('notVisible');
  });

  it('회귀: 방식 없음은 한쪽(동률이면 왼쪽) 팔만 본다(lastArmPair 없음)', () => {
    const s = replay('dumbbellCurl', frames(['L', 'L', 'L']));
    expect(s.count).toBeGreaterThan(0);
    expect(s.lastArmPair).toBeUndefined();
    const t = createTracker('dumbbellCurl', 'standard').push(frame(0, 170, 170));
    expect(t.lastArmPair).toBeUndefined();
  });

  it('보정 중에는 phase가 calibrating', () => {
    const t = createTracker('dumbbellCurl', 'alternating');
    expect(t.push(frame(0, 170, 170)).phase).toBe('calibrating');
  });

  describe('두 팔 상태 합치기', () => {
    /** (왼, 오른) 각도 열을 DT 간격으로 넣고 마지막 상태를 돌려준다. */
    const feed = (rows: [number, number][]) => {
      const tr = createTracker('dumbbellCurl', 'alternating');
      let t = 0;
      let s = tr.state();
      const push = (f: PoseFrame) => { s = tr.push(f); };
      for (const [l, r] of rows) push(frame((t += DT), l, r));
      return { tr, s: () => s, push, next: () => (t += DT) };
    };
    const calib = (l = 170, r = 170): [number, number][] => Array.from({ length: 40 }, () => [l, r]);

    it('보정이 끝나기 전에는 한 팔만 끝나도 calibrating, baseline은 null', () => {
      const f = feed(calib().slice(0, 5));
      expect(f.s().phase).toBe('calibrating');
      expect(f.s().baseline).toBeNull();
    });

    it('두 팔 보정이 끝나면 baseline은 두 기준값 중 작은 값', () => {
      const s = feed(calib(160, 175)).s();
      expect(s.phase).toBe('rest');
      expect(s.diagnosis).toBe('ok');
      // 번갈아 추적기는 사진 위 2D 각도를 쓴다(합성 몸은 사진 비율 때문에 3D 160°가 2D로 몇 도 다르다)
      const bent = armImageAngleOf(frame(0, 160, 160), 'left')!;
      expect(s.baseline).toBeCloseTo(bent, 0);
      expect(feed(calib(175, 160)).s().baseline).toBeCloseTo(bent, 0);
    });

    it('한 팔만 보정을 마쳤으면 baseline은 null', () => {
      // 오른팔은 계속 흔들려 보정이 안 끝나고 왼팔만 안정된다.
      const rows: [number, number][] = Array.from({ length: 30 }, (_, i) => [170, i % 2 ? 175 : 140]);
      const s = feed(rows).s();
      expect(s.phase).toBe('calibrating');
      expect(s.baseline).toBeNull();
    });

    it('한 팔만 out이면 out, turned면 turned(turned 우선)', () => {
      const f = feed(calib());
      f.push(frame(f.next(), 170, 140)); // 오른팔만 굽힘(시작 임계 12°를 넘고 바닥 전)
      f.push(frame(f.next(), 170, 120));
      expect(f.s().phase).toBe('out');
      for (const v of [90, 70, 55]) f.push(frame(f.next(), 170, v));
      expect(f.s().phase).toBe('turned');
      // 왼팔은 out, 오른팔은 turned: turned 우선
      for (const v of [150, 130]) f.push(frame(f.next(), v, 55));
      expect(f.s().phase).toBe('turned');
    });

    it('한 팔만 paused면 rest, 두 팔 다 paused면 paused', () => {
      const f = feed(calib());
      const hideL = (t: number) => { const b = frame(t, 170, 170); b.image[11] = { ...b.image[11]!, visibility: 0 }; return b; };
      const hideBoth = (t: number) => buildPose({ t, hidden: [11, 12, 13, 14, 15, 16] });
      for (let i = 0; i < 60; i++) f.push(hideL(f.next()));
      expect(f.s().phase).toBe('rest');
      expect(f.s().diagnosis).toBe('notVisible');
      for (let i = 0; i < 60; i++) f.push(hideBoth(f.next()));
      expect(f.s().phase).toBe('paused');
    });

    it('보정 중 준비 자세가 아니면 notReady', () => {
      const tr = createTracker('dumbbellCurl', 'alternating');
      let s = tr.state();
      for (let i = 0; i < 20; i++) s = tr.push(buildPose({ t: i * DT, elbow: 170, torso: 'flat' }));
      expect(s.diagnosis).toBe('notReady');
      expect(s.phase).toBe('calibrating');
    });

    it('한 팔만 기본값으로 보정되면 calibratedByDefault', () => {
      // 왼팔은 안정, 오른팔은 보정 시간(3초) 내내 기준 하한(140°) 아래에서 흔들려 타임아웃 때 기본값으로 잡힌다.
      const rows: [number, number][] = Array.from({ length: 140 }, (_, i) => [170, i % 2 ? 125 : 95]);
      const s = feed(rows).s();
      expect(s.phase).not.toBe('calibrating');
      expect(s.diagnosis).toBe('calibratedByDefault');
    });
  });
});
