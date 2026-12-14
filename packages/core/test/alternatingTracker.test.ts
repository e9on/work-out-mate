import { describe, expect, it } from 'vitest';
import { replay, createTracker } from '../src/exercises/runner';
import { armFrames as frames, frame } from './helpers/armFrames';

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
});
