import type { AppSettings } from './types';

/** 화면에 보여 줄 때 쓰는 설정: 없는 칸에 기본값을 채운 것. 저장할 때는 쓰지 않는다(저장 형식은 AppSettings 그대로) */
export type ResolvedSettings = {
  videoEnabled: boolean;
  guideSeen: number;
  /** 동의했나(동의 여부를 묻지 않았거나 거절이면 false) */
  consentAgreed: boolean;
  /** 영상 저장 안내를 이미 보여 줬나. 없으면 아직 안 보여 준 것 */
  firstRunPrompted: boolean;
  /** 카메라 배치 안내를 다시 보지 않기로 한 운동. 없으면 빈 목록 */
  placementHidden: NonNullable<AppSettings['placementHidden']>;
  /** 운동 중 관절선을 보일지. 없으면 켜짐 */
  poseOverlay: boolean;
};

/** 읽는 쪽에 흩어져 있던 기본값을 한 곳에 모은 순수 함수. 화면 표시 전용이다 */
export function resolveSettings(raw: AppSettings): ResolvedSettings {
  return {
    videoEnabled: raw.videoEnabled,
    guideSeen: raw.guideSeen,
    consentAgreed: raw.consent?.agreed ?? false,
    firstRunPrompted: raw.firstRunPrompted ?? false,
    placementHidden: raw.placementHidden ?? [],
    poseOverlay: raw.poseOverlay !== false,
  };
}
