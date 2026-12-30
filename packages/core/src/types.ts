/** 관절 한 점. image는 정규화 좌표, world는 미터 좌표. */
export type Landmark = { x: number; y: number; z: number; visibility: number };

/**
 * t는 ms, image/world는 각각 33개 랜드마크.
 * aspect는 image 좌표를 낸 화면의 가로/세로 비율이다. 없으면 DEFAULT_IMAGE_ASPECT로 본다(사진 위 2D 각도에 쓴다).
 */
export type PoseFrame = { t: number; image: Landmark[]; world: Landmark[]; aspect?: number };

/** aspect가 없는 프레임의 화면 비율: 폰 세로로 찍는 640×480 카메라(가로 480, 세로 640) */
export const DEFAULT_IMAGE_ASPECT = 3 / 4;

export const LM = {
  NOSE: 0,
  L_SHOULDER: 11,
  R_SHOULDER: 12,
  L_ELBOW: 13,
  R_ELBOW: 14,
  L_WRIST: 15,
  R_WRIST: 16,
  L_HIP: 23,
  R_HIP: 24,
  L_KNEE: 25,
  R_KNEE: 26,
  L_ANKLE: 27,
  R_ANKLE: 28,
  // 발 점(카프 레이즈 발목 각도): 뒤꿈치·발끝(엄지발가락 쪽)
  L_HEEL: 29,
  R_HEEL: 30,
  L_FOOT_INDEX: 31,
  R_FOOT_INDEX: 32,
} as const;
