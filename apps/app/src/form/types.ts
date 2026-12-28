import type { ExerciseId, FindingKind, FormFinding, KpFrame, RepItem, SetJudgement, SetNote, SquatRepMetrics, View } from '@wom/core';

export type SetKey = string; // `${sessionId}/${exerciseIndex}/${setIndex}`
export const setKey = (sessionId: string, exerciseIndex: number, setIndex: number): SetKey =>
  `${sessionId}/${exerciseIndex}/${setIndex}`;

/** 세트 키에서 뒤의 두 숫자(운동 순번, 세트 순번) */
export function parseSetKey(key: SetKey): [exerciseIndex: number, setIndex: number] {
  const p = key.split('/');
  return [Number(p[p.length - 2]), Number(p[p.length - 1])];
}

/** 세트 키에서 세션 id */
export const sessionIdOfKey = (key: SetKey): string => key.split('/')[0] ?? key;

export type Box = [number, number, number, number]; // 정규화 0~1 (x1,y1,x2,y2)

/** 분석에 쓴 관절 모델. 1.6.0부터 MediaPipe Heavy(옛 분석에는 RTMPose가 남아 있다) */
export type FormModelId = 'rtmpose-m-halpe26' | 'mediapipe-heavy-halpe26';
export const FORM_MODEL: FormModelId = 'mediapipe-heavy-halpe26';

export type SetVideo = {
  key: SetKey;
  sessionId: string;
  routineId: string;
  exerciseIndex: number;
  setIndex: number;
  startedAt: number; // 첫 프레임 epoch ms
  mimeType: string;
  blob: Blob;
  boxes: { t: number; box: Box }[];
};

export type VideoClip = {
  key: string; // `${SetKey}#${index}`
  setKey: SetKey;
  index: number;
  startedAt: number;
  mimeType: string;
  blob: Blob;
};

export type SetAnalysis = {
  key: SetKey;
  sessionId: string;
  status: 'done' | 'failed';
  reason: null | 'noVideo' | 'noPerson' | 'error';
  metrics: SquatRepMetrics[];
  findings: FormFinding[];
  notes: SetNote[];
  uncertain: number[];
  frames: KpFrame[];
  model: FormModelId;
  analyzedAt: number;
  /** 분석한 영상의 첫 프레임 epoch ms. 영상이 정리된 뒤에도 m:ss를 보이려고 남긴다(옛 분석에는 없음) */
  videoStartedAt?: number;
  /** reason이 'error'일 때 지금까지 시도한 횟수(옛 분석에는 없음 = 1회) */
  attempts?: number;
  /** 공통 판정 엔진의 반복별 항목 값(옛 분석에는 없음) */
  items?: RepItem[];
  /** 공통 판정 엔진의 세트 판정(옛 분석에는 없음) */
  judgement?: SetJudgement;
  /** 판정에 쓴 촬영 각도(옛 분석에는 없음) */
  view?: View;
};

export type RepLabel = {
  key: string; // `${SetKey}#${index}`
  sessionId: string;
  setKey: SetKey;
  index: number;
  /** kind: 스쿼트는 FindingKind, 다른 운동은 판정 항목 id(specFor(운동).checks[].id) */
  verdicts: { kind: string; agree: boolean }[];
  /** 직접 고른 오류: 스쿼트는 depth·kneeIn·heel 등 고정 이름, 다른 운동은 항목 id. 'other'는 기타(메모) */
  manual: string[];
  normal: boolean;
  note: string;
  updatedAt: number;
};

export type CaptureMeta = { sessionId: string; videoEnabled: boolean; consentAgreed: boolean; consentVersion: string | null };

export type AppSettings = {
  videoEnabled: boolean;
  consent: { agreed: boolean; version: string; at: number } | null;
  guideSeen: number;
  /** 처음 켤 때 영상 저장 안내를 이미 보여 줬는지. 옛 설정에는 없다(없으면 아직 안 보여 준 것으로 본다) */
  firstRunPrompted?: boolean;
  /** 카메라 배치 안내를 다시 보지 않기로 한 운동. 없으면 빈 목록으로 본다 */
  placementHidden?: ExerciseId[];
  /** 운동 중 관절선을 보일지. 없으면 켜진 것으로 본다 */
  poseOverlay?: boolean;
  /** 코치 기능을 처음 켠 시각. 없으면 아직 안 켠 것이다 */
  coachSince?: number;
};

/** 운동 블록 하나에 대해 코치 대기열이 만든 코치 말 */
export type CoachNote = {
  key: string; // `${sessionId}/${exerciseIndex}`
  sessionId: string;
  exerciseIndex: number;
  factsKey: string;
  text: string;
  source: 'llm' | 'template';
  reasons: string[]; // 템플릿으로 바꾼 사유(검사 사유, 'noModel', 'loadFailed', 'loadTimeout', 'timeout', 'error', 'checkError')
  model: string | null; // llm이면 파일 이름, 아니면 null
  createdAt: number;
  /** 다시 시도할 수 있는 템플릿(COACH_NOTE_RETRIES의 사유)을 다음 실행에서 다시 시도한 횟수. 없으면 0 */
  retries?: number;
};
export const DEFAULT_SETTINGS: AppSettings = { videoEnabled: false, consent: null, guideSeen: 0 };
