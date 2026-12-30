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

/**
 * 반복 운동 사진 두 장의 이름표: [반복을 시작하는 자세(start), 방향이 바뀌는 자세(end)].
 * "시작·끝"이라고 하면 벤치프레스·푸시업·스쿼트처럼 내려갔다 오는 운동에서 뒤바뀐 느낌이 나서 동작대로 부른다(2026-12-30).
 * 사진을 다시 만들면 이름표가 사진과 맞는지 함께 본다.
 */
export const FRAME_LABELS: Record<Exclude<ExerciseId, 'plank' | 'deadHang' | 'sidePlank'>, readonly [string, string]> = {
  squat: ['선 자세', '앉은 자세'],
  bulgarianSplitSquat: ['선 자세', '내려간 자세'],
  lunge: ['선 자세', '내려간 자세'],
  calfRaise: ['뒤꿈치를 내린 자세', '뒤꿈치를 든 자세'],
  deadlift: ['바를 잡은 자세', '일어선 자세'],
  romanianDeadlift: ['선 자세', '숙인 자세'],
  gluteBridge: ['누운 자세', '엉덩이를 든 자세'],
  hipThrust: ['엉덩이를 내린 자세', '엉덩이를 든 자세'],
  nordicCurl: ['무릎 꿇은 자세', '앞으로 내려간 자세'],
  dumbbellBench: ['팔을 편 자세', '가슴까지 내린 자세'],
  inclineDumbbellPress: ['팔을 편 자세', '가슴까지 내린 자세'],
  dumbbellFly: ['팔을 모은 자세', '팔을 벌린 자세'],
  pushup: ['팔을 편 자세', '가슴까지 내린 자세'],
  overheadPress: ['어깨에 둔 자세', '밀어 올린 자세'],
  shoulderPress: ['어깨에 둔 자세', '밀어 올린 자세'],
  lateralRaise: ['팔을 내린 자세', '팔을 든 자세'],
  dumbbellCurl: ['팔을 편 자세', '들어 올린 자세'],
  hammerCurl: ['팔을 편 자세', '들어 올린 자세'],
  preacherCurl: ['팔을 편 자세', '들어 올린 자세'],
  overheadTricepsExtension: ['팔을 편 자세', '머리 뒤로 내린 자세'],
  ropePushdown: ['팔을 굽힌 자세', '팔을 편 자세'],
  pullup: ['매달린 자세', '당겨 올린 자세'],
  negative: ['올라간 자세', '내려온 자세'],
  invertedRow: ['매달린 자세', '당긴 자세'],
  latPulldown: ['팔을 편 자세', '당긴 자세'],
  oneArmLatPulldown: ['팔을 편 자세', '당긴 자세'],
  oneArmRow: ['팔을 편 자세', '당긴 자세'],
  tbarRow: ['팔을 편 자세', '당긴 자세'],
  hangingKneeRaise: ['매달린 자세', '무릎을 든 자세'],
};

const file = (name: string) => `/guide/${name}.webp`;

/** 반복 운동 사진 두 장의 이름표(표에 없는 운동은 시작·끝) */
function frameLabels(exercise: ExerciseId): readonly [string, string] {
  return (FRAME_LABELS as Partial<Record<ExerciseId, readonly [string, string]>>)[exercise] ?? ['시작 자세', '끝 자세'];
}

export function guideImagesFor(exercise: ExerciseId, equipment?: Equipment): GuideImages {
  const base = resolveEquipment(exercise, undefined, undefined);
  const eq = equipment && EXTRA_EQUIPMENT[exercise]?.includes(equipment) ? equipment : base;
  const stem = `${exercise}-${eq}`;
  const frames: GuideFrame[] = NO_PHOTO.has(exercise)
    ? []
    : EXERCISES[exercise]?.kind === 'hold'
      ? [{ src: file(`${stem}-hold`), label: '버티는 자세' }]
      : [
          { src: file(`${stem}-start`), label: frameLabels(exercise)[0] },
          { src: file(`${stem}-end`), label: frameLabels(exercise)[1] },
        ];
  const muscles = NO_MUSCLE_MAP.has(exercise)
    ? null
    : { front: file(`${exercise}-${base}-muscles-front`), back: file(`${exercise}-${base}-muscles-back`) };
  return { frames, muscles };
}
