import { buildCoachFacts, renderTemplate, type CoachFacts, type WorkoutSession } from '@wom/core';
import type { CoachNote, SetAnalysis } from '../../form/types';
import type { MediaStore } from '../../ports/mediaStore';
import type { Storage } from '../../ports/storage';
import { COACH_RULES_VERSION } from '../coachModel';
import { findLastSummary, summarizeExercise } from '../summarize';
import { blockKey, warn, type Block, type QueueState } from './state';

/**
 * 저장된 말이 지금 입력과 맞는지 가르는 열쇠. core의 factsKey는 학습 데이터 중복을 막으려고
 * 운동·오늘·지난번 기록만 보므로, 규칙이 바뀌어 결론·근거·좋아진 점이 달라져도 같게 나온다.
 * 앱은 말 전체가 입력을 따르므로 날짜만 빼고 facts 전체를 본다.
 * 문장 틀 규칙 판 번호도 넣는다. 문장 틀을 고치면 facts가 같아도 말을 다시 만든다. ver는 시험용.
 * (LLM을 쓰던 때는 모델 파일 이름도 넣었다. 그런 옛 열쇠는 판 번호가 달라 다시 만든다)
 */
export function noteKey(f: CoachFacts, ver: { rules?: number } = {}): string {
  const noDate = (r: Record<string, string> | null) => {
    if (!r) return null;
    const { 날짜: _d, ...rest } = r;
    return rest;
  };
  return JSON.stringify({
    ...f,
    오늘: noDate(f.오늘),
    지난번: noDate(f.지난번),
    규칙판: ver.rules ?? COACH_RULES_VERSION,
  });
}

/** 블록의 입력. 세트가 없는 블록이면 null */
export type CoachInput = { facts: CoachFacts } | null;

type SpeakerDeps = {
  storage: Storage;
  store: MediaStore;
  now: () => number;
  /** 블록 말을 저장했을 때 세션 id로 알린다 */
  notify: (sessionId: string) => void;
};

export type Speaker = {
  factsOf(session: WorkoutSession, exerciseIndex: number): Promise<CoachInput>;
  processOne(b: Block): Promise<void>;
};

/** 블록마다 코치 말을 문장 틀로 만들어 저장한다 */
export function createSpeaker(state: QueueState, deps: SpeakerDeps): Speaker {
  const { storage, store, now, notify } = deps;

  /** 블록의 입력. 세트가 없는 블록이면 null */
  const factsOf = async (session: WorkoutSession, exerciseIndex: number): Promise<CoachInput> => {
    if (!session.sets.some((s) => s.exerciseIndex === exerciseIndex)) return null;
    const cache = new Map<string, SetAnalysis[]>();
    cache.set(session.id, await store.listAnalyses(session.id));
    const today = summarizeExercise(session, exerciseIndex, cache.get(session.id)!);
    const sessions = await storage.listSessions();
    // findLastSummary는 분석을 동기로 읽는다. 처음 부를 때 모자란 세션 분석을 모아 읽은 뒤 다시 부른다
    let last = null;
    for (let tries = 0; tries < 2; tries++) {
      const missing: string[] = [];
      last = findLastSummary(
        sessions,
        session,
        today.exercise,
        (id) => {
          const a = cache.get(id);
          if (a) return a;
          missing.push(id);
          return [];
        },
        exerciseIndex,
      );
      if (missing.length === 0) break;
      for (const id of missing) cache.set(id, await store.listAnalyses(id));
    }
    return { facts: buildCoachFacts(today, last) };
  };

  const save = async (b: Block, facts: CoachFacts, text: string, source: CoachNote['source'], reasons: string[]): Promise<void> => {
    if (state.disposed) return;
    const note: CoachNote = {
      key: blockKey(b),
      sessionId: b.sessionId,
      exerciseIndex: b.exerciseIndex,
      factsKey: noteKey(facts),
      text,
      source,
      reasons,
      model: null,
      createdAt: now(),
    };
    await store.putCoachNote(note);
    notify(b.sessionId);
  };

  const processOne = async (b: Block): Promise<void> => {
    const session = await storage.getSession(b.sessionId);
    if (!session) return;
    let input: CoachInput;
    try {
      input = await factsOf(session, b.exerciseIndex);
    } catch (e) {
      warn('코치 입력 만들기 실패', e);
      // 화면이 "살펴보는 중"에 머물지 않게 빈 말을 남긴다(화면은 text가 빈 블록을 그리지 않는다)
      if (state.disposed) return;
      await store.putCoachNote({
        key: blockKey(b),
        sessionId: b.sessionId,
        exerciseIndex: b.exerciseIndex,
        factsKey: '',
        text: '',
        source: 'template',
        reasons: ['factsError'],
        model: null,
        createdAt: now(),
      });
      notify(b.sessionId);
      return;
    }
    if (!input) return;
    return save(b, input.facts, renderTemplate(input.facts), 'template', []);
  };

  return { factsOf, processOne };
}
