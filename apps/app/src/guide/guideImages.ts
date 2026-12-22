import { CATALOG, EXERCISES, MUSCLE_GAPS, equipmentsOf, resolveEquipment, type Equipment, type ExerciseId } from '@wom/core';

/**
 * "올바른 자세 보기" 사진(public/guide/). 생성형 AI로 만든 사진을 webp로 줄였다(원본과 검토 기록은 D:/work-out-mate-data/guide-images/).
 * - 자세: `<운동>-<도구>-start|end.webp`, 버티기는 `-hold.webp`
 * - 근육 지도: `<운동>-<기본 도구>-muscles-front|back.webp` (근육 근거가 없는 매달리기·행잉 니 레이즈는 없음)
 */
export type GuideFrame = { src: string; label: string };
export type GuideImages = { frames: GuideFrame[]; muscles: { front: string; back: string } | null };

/**
 * 기본 도구 말고 따로 사진이 있는 도구: 고를 수 있는 도구에서 사진 기본 도구(resolveEquipment(id, undefined, undefined))를 뺀 것.
 * 스쿼트는 사진 기본 도구가 맨몸이라 바벨·덤벨이 남는다(equipmentsOf 첫째인 바벨이 아니다). 도구가 하나뿐인 운동은 빠진다.
 */
export const EXTRA_EQUIPMENT: Partial<Record<ExerciseId, readonly Equipment[]>> = Object.fromEntries(
  CATALOG.flatMap((e) => {
    const extra = equipmentsOf(e.id).filter((eq) => eq !== resolveEquipment(e.id, undefined, undefined));
    return extra.length > 0 ? [[e.id, extra] as const] : [];
  }),
);

/** 근육 지도가 없는 운동(근육 근거 없음, core MUSCLE_GAPS의 운동) */
export const NO_MUSCLE_MAP: ReadonlySet<ExerciseId> = new Set(Object.keys(MUSCLE_GAPS) as ExerciseId[]);

/**
 * 사진을 아직 만들지 않은 운동. "올바른 자세 보기"와 운동 고르기 썸네일은 사진 대신 막대 그림을 보인다.
 * 지금은 모든 운동에 사진이 있다. 새 운동을 사진 없이 먼저 넣을 때 여기에 적는다.
 */
export const NO_PHOTO: ReadonlySet<ExerciseId> = new Set<ExerciseId>([]);

const file = (name: string) => `/guide/${name}.webp`;

export function guideImagesFor(exercise: ExerciseId, equipment?: Equipment): GuideImages {
  const base = resolveEquipment(exercise, undefined, undefined);
  const eq = equipment && EXTRA_EQUIPMENT[exercise]?.includes(equipment) ? equipment : base;
  const stem = `${exercise}-${eq}`;
  const frames: GuideFrame[] = NO_PHOTO.has(exercise)
    ? []
    : EXERCISES[exercise]?.kind === 'hold'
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
