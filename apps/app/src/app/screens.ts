import type { ExerciseId, Routine } from '@wom/core';
import type { SetKey } from '../form/types';
import type { Tab } from '../screens/TabBar';

// 라우터 라이브러리 없이 상태 하나로 화면을 고른다.
export type Screen =
  | { kind: 'home' }
  | { kind: 'edit'; routine?: Routine }
  /** 아래 탭 "자세": 운동 종류 목록 */
  | { kind: 'form' }
  /** 자세 탭에서 고른 운동의 자세 안내 */
  | { kind: 'formDetail'; exercise: ExerciseId }
  /** 아래 탭 "코치": 대화 화면 */
  | { kind: 'coach' }
  | { kind: 'history' }
  | { kind: 'settings' }
  | { kind: 'detail'; sessionId: string }
  | { kind: 'player'; sessionId: string; setKey: SetKey; index: number }
  | { kind: 'workout'; routine: Routine }
  /** 설정 → 오픈소스 라이선스 */
  | { kind: 'notices' }
  /** 개발용 LLM 확인 화면(LLM_PROBE_ENABLED일 때만) */
  | { kind: 'llmProbe' };

/** 아래 탭 바가 붙는 화면의 탭. null이면 탭 바를 붙이지 않는다. */
export const SCREEN_TABS: Record<Screen['kind'], Tab | null> = {
  home: 'home',
  form: 'form',
  formDetail: 'form',
  coach: 'coach',
  history: 'history',
  settings: 'settings',
  edit: null,
  detail: null,
  player: null,
  workout: null,
  notices: null,
  llmProbe: null,
};

type Back = Screen | 'exit' | 'stay';

/**
 * 폰 뒤로 가기·화면 안 "뒤로" 버튼이 가는 곳: 화면마다 바로 위 화면으로.
 * 'exit'는 처리하지 않고 앱 기본 동작(뒤로 보냄)에 맡긴다. 'stay'는 처리만 하고 화면은 그대로 둔다.
 * 운동 중에는 WorkoutFlow·Workout이 위에서 먼저 받고, 넘어오면 아무것도 하지 않는다(운동이 끊기지 않게).
 */
const BACK: { [K in Screen['kind']]: (s: Extract<Screen, { kind: K }>) => Back } = {
  home: () => 'exit',
  form: () => ({ kind: 'home' }),
  formDetail: () => ({ kind: 'form' }),
  coach: () => ({ kind: 'home' }),
  edit: () => ({ kind: 'home' }),
  history: () => ({ kind: 'home' }),
  settings: () => ({ kind: 'home' }),
  detail: () => ({ kind: 'history' }),
  player: (s) => ({ kind: 'detail', sessionId: s.sessionId }),
  workout: () => 'stay',
  notices: () => ({ kind: 'settings' }),
  llmProbe: () => ({ kind: 'settings' }),
};

export function backOf(s: Screen): Back {
  return (BACK[s.kind] as (s: Screen) => Back)(s);
}
