import type { Kp2 } from '@wom/core';

/**
 * Halpe26 자리마다 가져올 MediaPipe Pose 33점의 번호. null은 MediaPipe에 없는 점이다
 * (17 머리 꼭대기, 18 목, 19 골반 중점, 22·23 새끼발가락). 판정 규칙은 이 점들을 쓰지 않는다.
 * 0~16은 COCO 순서(코·눈·귀·어깨·팔꿈치·손목·엉덩이·무릎·발목), 20·21 엄지발가락은 foot_index, 24·25 뒤꿈치는 heel.
 */
export const HALPE_FROM_MP: readonly (number | null)[] = [
  0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, null, null, null, 31, 32, null, null, 29, 30,
];

type MpLandmark = { x: number; y: number; visibility?: number };

/** MediaPipe 정규화 좌표(0~1) 33점을 Halpe26 픽셀 좌표로 바꾼다. 점수는 visibility. 33점이 아니면 null */
export function toHalpe26(lms: readonly MpLandmark[], width: number, height: number): Kp2[] | null {
  if (lms.length !== 33) return null;
  return HALPE_FROM_MP.map((m) => {
    if (m === null) return { x: 0, y: 0, score: 0 };
    const p = lms[m]!;
    return { x: p.x * width, y: p.y * height, score: p.visibility ?? 0 };
  });
}

/** 사람을 못 찾았을 때의 26점(모두 점수 0). 판정은 점수가 낮은 점을 없는 것으로 본다 */
export const emptyHalpe26 = (): Kp2[] => HALPE_FROM_MP.map(() => ({ x: 0, y: 0, score: 0 }));
