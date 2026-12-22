import { useMemo } from 'react';
import type { Equipment, ExerciseId } from '@wom/core';
import { figureFor, hasFigure } from '../figures/exerciseFigures';
import { layoutFigure, type Shape } from '../figures/geometry';

export type ExerciseFigureProps = {
  exercise: ExerciseId;
  equipment?: Equipment;
  /** 그림 이름에 쓰는 운동 이름(도구 붙은 이름) */
  label: string;
  className?: string;
  /** 이름이 바로 옆에 글로 있는 자리(운동 고르기 목록): 화면 읽기에서 그림을 건너뛴다 */
  decorative?: boolean;
};

const n = (v: number) => Math.round(v * 10) / 10;

function ShapeEl({ s }: { s: Shape }) {
  switch (s.t) {
    case 'line':
      return <line className={s.cls} x1={n(s.a[0])} y1={n(s.a[1])} x2={n(s.b[0])} y2={n(s.b[1])} />;
    case 'circle':
      return <circle className={s.cls} cx={n(s.c[0])} cy={n(s.c[1])} r={s.r} />;
    case 'rect':
      return (
        <rect
          className={s.cls}
          x={n(s.x)}
          y={n(s.y)}
          width={n(s.w)}
          height={n(s.h)}
          rx={1.5}
          transform={s.rot ? `rotate(${n(s.rot[0])} ${n(s.rot[1][0])} ${n(s.rot[1][1])})` : undefined}
        />
      );
  }
}

/**
 * 운동 동작 그림: 시작 → 끝 장면을 나란히(버티는 운동은 한 장면). 직접 그린 벡터 그림이라 라이선스가 따로 없다.
 * 그림이 없는 운동 id(옛 기록)면 아무것도 그리지 않는다.
 */
export function ExerciseFigure({ exercise, equipment, label, className, decorative = false }: ExerciseFigureProps) {
  const drawn = useMemo(() => {
    if (!hasFigure(exercise)) return null;
    const fig = figureFor(exercise, equipment);
    return { layout: layoutFigure(fig), top: fig.view === 'top' };
  }, [exercise, equipment]);
  if (!drawn) return null;
  const { layout, top } = drawn;
  const [x, y, w, h] = layout.viewBox;
  return (
    <svg
      className={`exercise-figure${className ? ` ${className}` : ''}`}
      viewBox={`${x} ${y} ${w} ${h}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : `${label} 동작 그림`}
      aria-hidden={decorative ? true : undefined}
      data-exercise={exercise}
    >
      {layout.ground !== null &&
        layout.groundSpans.map(([a, b], i) => <line key={`g${i}`} className="fig-ground" x1={n(a)} y1={layout.ground!} x2={n(b)} y2={layout.ground!} />)}
      {layout.frames.map((f, i) => (
        <g key={i} className="fig-frame" transform={`translate(${n(f.dx)} 0)`}>
          {f.shapes.map((s, k) => (
            <ShapeEl key={k} s={s} />
          ))}
        </g>
      ))}
      {/* 위에서 본 그림(덤벨 플라이)은 옆모습과 헷갈리지 않게 글로 알린다 */}
      {top && (
        <text className="fig-caption" x={x + 2} y={y + 8}>
          위에서 본 모습
        </text>
      )}
      {layout.arrows.map(([ax, ay], i) => (
        <polyline key={`a${i}`} className="fig-arrow" points={`${n(ax - 3)},${n(ay - 6)} ${n(ax + 3)},${n(ay)} ${n(ax - 3)},${n(ay + 6)}`} />
      ))}
    </svg>
  );
}
