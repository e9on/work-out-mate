import type { Equipment, ExerciseId } from '@wom/core';
import { guideImagesFor } from '../guide/guideImages';
import { ExerciseFigure } from './ExerciseFigure';

export type ExerciseThumbProps = {
  exercise: ExerciseId;
  equipment?: Equipment;
  /** 운동 이름(막대 그림 이름에 쓴다) */
  label: string;
  className?: string;
};

/**
 * 운동 이름 옆의 작은 사진: "올바른 자세 보기" 생성 사진의 둘째 장(방향이 바뀌는 자세, 버티기는 그 한 장).
 * 이름이 바로 옆에 글로 있으므로 화면 읽기에서는 건너뛴다. 사진이 없는 운동은 막대 그림으로 대신한다.
 */
export function ExerciseThumb({ exercise, equipment, label, className }: ExerciseThumbProps) {
  const frames = guideImagesFor(exercise, equipment).frames;
  const photo = frames[frames.length - 1];
  const cls = `exercise-thumb${className ? ` ${className}` : ''}`;
  if (!photo) {
    return (
      <span className={`${cls} exercise-thumb-figure`} aria-hidden="true">
        <ExerciseFigure exercise={exercise} equipment={equipment} label={label} decorative />
      </span>
    );
  }
  return <img className={cls} src={photo.src} alt="" aria-hidden="true" loading="lazy" decoding="async" />;
}
