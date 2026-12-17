import { EXERCISES, resolveEquipment, type Equipment, type ExerciseId } from '@wom/core';

/**
 * "올바른 자세 보기" 사진(public/guide/). 생성형 AI로 만든 사진을 webp로 줄였다(원본과 검토 기록은 D:/work-out-mate-data/guide-images/).
 * - 자세: `<운동>-<도구>-start|end.webp`, 버티기는 `-hold.webp`
 * - 근육 지도: `<운동>-<기본 도구>-muscles-front|back.webp` (근육 근거가 없는 매달리기·행잉 니 레이즈는 없음)
 */
export type GuideFrame = { src: string; label: string };
export type GuideImages = { frames: GuideFrame[]; muscles: { front: string; back: string } | null };

/** 기본 도구 말고 따로 사진이 있는 도구 */
export const EXTRA_EQUIPMENT: Partial<Record<ExerciseId, readonly Equipment[]>> = {
  squat: ['barbell', 'dumbbell'],
  dumbbellBench: ['barbell'],
  lunge: ['dumbbell', 'barbell'],
  dumbbellCurl: ['barbell'],
  romanianDeadlift: ['dumbbell'],
  bulgarianSplitSquat: ['dumbbell', 'barbell'],
  hipThrust: ['dumbbell'],
  calfRaise: ['dumbbell'],
};

/** 근육 지도가 없는 운동(근육 근거 없음) */
export const NO_MUSCLE_MAP: ReadonlySet<ExerciseId> = new Set<ExerciseId>(['deadHang', 'hangingKneeRaise']);

const file = (name: string) => `/guide/${name}.webp`;

export function guideImagesFor(exercise: ExerciseId, equipment?: Equipment): GuideImages {
  const base = resolveEquipment(exercise, undefined, undefined);
  const eq = equipment && EXTRA_EQUIPMENT[exercise]?.includes(equipment) ? equipment : base;
  const stem = `${exercise}-${eq}`;
  const frames: GuideFrame[] =
    EXERCISES[exercise]?.kind === 'hold'
      ? [{ src: file(`${stem}-hold`), label: '버티는 자세' }]
      : [
          { src: file(`${stem}-start`), label: '시작 자세' },
          { src: file(`${stem}-end`), label: '끝 자세' },
        ];
  const muscles = NO_MUSCLE_MAP.has(exercise)
    ? null
    : { front: file(`${exercise}-${base}-muscles-front`), back: file(`${exercise}-${base}-muscles-back`) };
  return { frames, muscles };
}
