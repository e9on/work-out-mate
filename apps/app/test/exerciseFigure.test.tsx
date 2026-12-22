import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { equipmentsOf, type ExerciseId } from '@wom/core';
import { EXERCISE_IDS } from '../src/domain/validate';
import { figureFor, HOLD_FIGURES } from '../src/figures/exerciseFigures';
import { FLOOR, GROUND, SEG, layoutFigure, type JointName } from '../src/figures/geometry';
import { ExerciseFigure } from '../src/screens/ExerciseFigure';

afterEach(cleanup);

/** 바닥에 닿을 수 있는 몸 점(손·발·무릎·팔꿈치·엉덩이·어깨·머리) */
const BODY: JointName[] = ['handA', 'handB', 'elbowA', 'elbowB', 'kneeA', 'kneeB', 'ankleA', 'ankleB', 'toeA', 'toeB', 'hip', 'shoulder', 'head'];

describe('운동 그림 자료', () => {
  it('32개 운동과 고를 수 있는 모든 도구에 그림이 있다', () => {
    expect(EXERCISE_IDS).toHaveLength(32);
    for (const id of EXERCISE_IDS) {
      for (const eq of equipmentsOf(id)) expect(figureFor(id, eq), `${id}/${eq}`).toBeTruthy();
    }
  });

  it('버티는 운동은 한 장면, 반복 운동은 시작·끝 두 장면이다', () => {
    for (const id of EXERCISE_IDS) {
      const n = figureFor(id).frames.length;
      expect(n, id).toBe(HOLD_FIGURES.has(id) ? 1 : 2);
    }
    expect([...HOLD_FIGURES].sort()).toEqual(['deadHang', 'plank', 'sidePlank']);
  });

  it('바닥이 있는 그림은 몸이 바닥을 뚫지 않고 어딘가는 바닥에 닿는다', () => {
    for (const id of EXERCISE_IDS) {
      for (const eq of equipmentsOf(id)) {
        const fig = figureFor(id, eq);
        if (!fig.ground) continue;
        layoutFigure(fig).frames.forEach((f, i) => {
          const ys = BODY.map((j) => f.joints[j][1]);
          const lowest = Math.max(...ys);
          expect(lowest, `${id}/${eq} 장면${i + 1} 가장 낮은 점`).toBeGreaterThan(FLOOR - 1.5);
          expect(lowest, `${id}/${eq} 장면${i + 1} 바닥 아래`).toBeLessThan(FLOOR + 1.5);
          expect(f.joints.head[1] + SEG.head, `${id}/${eq} 장면${i + 1} 머리가 바닥 아래`).toBeLessThan(GROUND + 1);
        });
      }
    }
  });

  it('봉을 잡는 운동은 두 장면 모두 손이 같은 자리(봉)에 있다', () => {
    const bar: ExerciseId[] = ['pullup', 'negative', 'hangingKneeRaise', 'invertedRow'];
    for (const id of bar) {
      const [a, b] = layoutFigure(figureFor(id)).frames;
      expect(Math.abs(a!.joints.handB[1] - b!.joints.handB[1]), `${id} 높이`).toBeLessThan(1);
      expect(Math.abs(a!.joints.handB[0] - b!.joints.handB[0]), `${id} 가로`).toBeLessThan(1);
    }
  });

  it('불가리안 스플릿 스쿼트는 두 장면 모두 뒷발이 벤치 위 같은 자리에 있다', () => {
    const [a, b] = layoutFigure(figureFor('bulgarianSplitSquat')).frames;
    expect(Math.hypot(a!.joints.ankleA[0] - b!.joints.ankleA[0], a!.joints.ankleA[1] - b!.joints.ankleA[1])).toBeLessThan(1.5);
  });

  it('스쿼트는 끝 장면에서 엉덩이가 내려가고, 컬은 손이 올라간다', () => {
    const [s0, s1] = layoutFigure(figureFor('squat')).frames;
    expect(s1!.joints.hip[1] - s0!.joints.hip[1]).toBeGreaterThan(12);
    const [c0, c1] = layoutFigure(figureFor('dumbbellCurl')).frames;
    expect(c0!.joints.handB[1] - c1!.joints.handB[1]).toBeGreaterThan(20);
    const [r0, r1] = layoutFigure(figureFor('lateralRaise')).frames;
    expect(r0!.joints.handB[1] - r1!.joints.handB[1]).toBeGreaterThan(15);
  });

  it('그림 크기(viewBox)는 유한한 숫자이고 모든 점을 담는다', () => {
    for (const id of EXERCISE_IDS) {
      const l = layoutFigure(figureFor(id));
      const [x, y, w, h] = l.viewBox;
      for (const v of l.viewBox) expect(Number.isFinite(v), id).toBe(true);
      expect(w).toBeGreaterThan(0);
      for (const f of l.frames) {
        for (const p of Object.values(f.joints)) {
          expect(p[0] + f.dx, id).toBeGreaterThanOrEqual(x);
          expect(p[0] + f.dx, id).toBeLessThanOrEqual(x + w);
          expect(p[1], id).toBeGreaterThanOrEqual(y);
          expect(p[1], id).toBeLessThanOrEqual(y + h);
        }
      }
    }
  });
});

describe('ExerciseFigure', () => {
  it('운동 이름을 담은 그림 이름으로 그린다', () => {
    render(<ExerciseFigure exercise="squat" label="맨몸 스쿼트" />);
    const img = screen.getByRole('img', { name: '맨몸 스쿼트 동작 그림' });
    expect(img.tagName.toLowerCase()).toBe('svg');
    expect(img.getAttribute('data-exercise')).toBe('squat');
    expect(img.getAttribute('viewBox')).toMatch(/^-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+$/);
  });

  it('바벨 스쿼트는 원판을, 맨몸 스쿼트는 원판을 그리지 않는다', () => {
    const { container, rerender } = render(<ExerciseFigure exercise="squat" equipment="barbell" label="바벨 스쿼트" />);
    expect(container.querySelector('.fig-plate')).not.toBeNull();
    rerender(<ExerciseFigure exercise="squat" equipment="bodyweight" label="맨몸 스쿼트" />);
    expect(container.querySelector('.fig-plate')).toBeNull();
  });

  it('위에서 본 그림(덤벨 플라이)에만 "위에서 본 모습" 글이 있다', () => {
    const r = render(<ExerciseFigure exercise="dumbbellFly" label="덤벨 플라이" />);
    expect(screen.getByText('위에서 본 모습')).toBeInTheDocument();
    r.unmount();
    render(<ExerciseFigure exercise="squat" label="맨몸 스쿼트" />);
    expect(screen.queryByText('위에서 본 모습')).toBeNull();
  });

  it('그림이 없는 운동 id(옛 기록)는 아무것도 그리지 않는다', () => {
    const { container } = render(<ExerciseFigure exercise={'oldExercise' as ExerciseId} label="옛 운동" />);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('두 장면 사이에 진행 화살표가 있다', () => {
    const { container } = render(<ExerciseFigure exercise="pushup" label="푸시업" />);
    expect(container.querySelectorAll('.fig-frame')).toHaveLength(2);
    expect(container.querySelector('.fig-arrow')).not.toBeNull();
  });
});
