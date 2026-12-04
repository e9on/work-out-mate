import type { ExerciseId } from '@wom/core';
import type { MediaStore } from '../ports/mediaStore';
import type { Storage } from '../ports/storage';
import type { SetAnalysis, SetKey } from './types';

/**
 * 기록 화면(FormFindings·RepPlayer·SessionDetail)용 저장소 감싸개.
 * 화면이 아직 스쿼트 결과만 그릴 줄 알아서, 스쿼트 외 운동의 분석·영상 목록은 화면에 보이지 않게 거른다.
 * 녹화·분석 대기열·내보내기·보관 정리는 원래 저장소를 그대로 쓰고, 쓰기·삭제 메서드는 모두 통과시킨다.
 * 스쿼트 외 운동 화면이 생기면 이 감싸개를 쓰지 않으면 된다.
 *
 * 스쿼트 판단: 세션 기록의 세트 운동이 먼저(분석 전 영상도 가릴 수 있다), 없으면 분석의 judgement.exercise.
 * 둘 다 없는 옛 분석은 스쿼트로 본다.
 */
export function screenMediaStore(store: MediaStore, storage: Storage): MediaStore {
  /** 한 번의 호출 안에서만 쓰는 세션 읽기 캐시를 만든다(호출 사이에는 두지 않는다) */
  const resolver = () => {
    const sessions = new Map<string, ReturnType<Storage['getSession']>>();
    const exerciseOfKey = async (key: SetKey): Promise<ExerciseId | undefined> => {
      const [sessionId = '', exerciseIndex, setIndex] = key.split('/');
      let p = sessions.get(sessionId);
      if (!p) {
        // 읽기에 실패하면 null로 두어 스쿼트로 간주한다(세션 기록이 없던 옛 기록을 숨기지 않으려는 안전한 쪽)
        p = storage.getSession(sessionId).catch(() => null);
        sessions.set(sessionId, p);
      }
      const session = await p;
      return session?.sets.find((s) => String(s.exerciseIndex) === exerciseIndex && String(s.setIndex) === setIndex)?.exercise;
    };
    const isSquatAnalysis = async (a: SetAnalysis): Promise<boolean> => {
      const ex = (await exerciseOfKey(a.key)) ?? a.judgement?.exercise;
      return ex === undefined || ex === 'squat';
    };
    return { exerciseOfKey, isSquatAnalysis };
  };
  return {
    // 거르는 메서드 외에는 모두 원래 저장소로 통과시킨다(this 바인딩 문제 방지로 하나씩 위임)
    putVideo: (v) => store.putVideo(v),
    getVideo: (k) => store.getVideo(k),
    deleteVideo: (k) => store.deleteVideo(k),
    putClip: (c) => store.putClip(c),
    getClip: (k) => store.getClip(k),
    listClips: (k) => store.listClips(k),
    deleteClipsOfSet: (k) => store.deleteClipsOfSet(k),
    putAnalysis: (a) => store.putAnalysis(a),
    putLabel: (l) => store.putLabel(l),
    listLabels: (sid) => store.listLabels(sid),
    putCaptureMeta: (m) => store.putCaptureMeta(m),
    getCaptureMeta: (sid) => store.getCaptureMeta(sid),
    getSettings: () => store.getSettings(),
    putSettings: (s) => store.putSettings(s),
    usageBytes: () => store.usageBytes(),
    async getAnalysis(key) {
      const a = await store.getAnalysis(key);
      return a && (await resolver().isSquatAnalysis(a)) ? a : null;
    },
    async listAnalyses(sessionId) {
      const all = await store.listAnalyses(sessionId);
      const { isSquatAnalysis } = resolver();
      const keep = await Promise.all(all.map(isSquatAnalysis));
      return all.filter((_, i) => keep[i]);
    },
    // FormFindings가 영상 수로 "분석 중 (n/m)"을 세므로, 숨긴 세트의 영상 키도 함께 뺀다
    async listVideoKeys() {
      const keys = await store.listVideoKeys();
      const { exerciseOfKey, isSquatAnalysis } = resolver();
      const keep: boolean[] = [];
      for (const k of keys) {
        const ex = await exerciseOfKey(k);
        if (ex !== undefined) {
          keep.push(ex === 'squat');
          continue;
        }
        const a = (await store.getAnalysis(k)) ?? null;
        keep.push(a === null || (await isSquatAnalysis(a)));
      }
      return keys.filter((_, i) => keep[i]);
    },
  };
}
