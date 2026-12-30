import type { ExerciseId, FindingKind, FormFinding, KpFrame, RepItem, SetJudgement, SetNote, SquatRepMetrics, View } from '@wom/core';
import type { TraceFrame } from './devTrace';

export type SetKey = string; // `${sessionId}/${exerciseIndex}/${setIndex}`
export const setKey = (sessionId: string, exerciseIndex: number, setIndex: number): SetKey =>
  `${sessionId}/${exerciseIndex}/${setIndex}`;

/**
 * 개발판에서만: 세트 기록이 없는 영상(준비 자세를 못 잡고 넘어간 세트 등)의 key 앞에 붙인다.
 * `${sessionId}/`로 시작하지 않아 결과 화면·코치 기다리기·세션별 지우기에 잡히지 않고, 분석 대기열은 건너뛴다
 */
export const DEV_ONLY_KEY_PREFIX = 'dev:';
export const isDevOnlyKey = (key: string): boolean => key.startsWith(DEV_ONLY_KEY_PREFIX);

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
  /** 개발판에서만: 이 세트를 기다리는 동안부터 엔진에 들어온 모든 프레임(devTrace.ts, 상한 있음). 꺼져 있으면 필드가 없다 */
  devFrames?: TraceFrame[];
  /** 개발판에서만: 세트 start 이벤트의 시각(epoch ms). 다시 돌릴 때 여기부터 센다. 시작하지 않은 세트는 없다 */
  devStartT?: number;
  /** 개발판에서만: 트래커를 새로 만든 시각들(epoch ms). 다시 돌릴 때 이 시각 뒤 프레임부터 새 트래커에 넣는다 */
  devResets?: number[];
  /**
   * 개발판에서만: 이 영상에 맞는 세트 기록이 없다(준비 자세를 못 잡았거나, 시작 뒤 반복 없이 준비로 돌아간 채 넘어감).
   * key가 DEV_ONLY_KEY_PREFIX로 시작하고 분석하지 않는다
   */
  devNoSet?: true;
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
  /** 지금은 늘 'template'. 'llm'은 LLM으로 말하던 때(1.7.x까지) 저장된 옛 말이다(규칙 판이 바뀌어 문장 틀로 다시 만든다) */
  source: 'llm' | 'template';
  reasons: string[]; // 비어 있거나 'factsError'(입력을 못 만듦). 옛 말에는 LLM 때의 사유가 남아 있을 수 있다
  model: string | null; // 옛 llm 말이면 파일 이름, 아니면 null
  createdAt: number;
  /** LLM 때 다시 시도한 횟수(옛 말에만 있다, 지금은 쓰지 않는다) */
  retries?: number;
};
export const DEFAULT_SETTINGS: AppSettings = { videoEnabled: false, consent: null, guideSeen: 0 };
