import { useCallback, useEffect, useState } from 'react';
import type { Storage } from '../ports/storage';
import type { MediaStore } from '../ports/mediaStore';
import type { FormPoseModel } from '../ports/formPose';
import { createAnalysisQueue, type AnalysisQueue } from '../form/analysisQueue';
import { createVideoFrameReader } from '../platform/videoFrameReader';
import { createIdbMediaStore } from '../storage/idbMediaStore';
import { createIdbStorage } from '../storage/idbStorage';
import { createCoachQueue, type CoachQueue } from '../coach/coachQueue';
import { COACH_MODEL_PATH } from '../coach/coachModel';
import { createLlmEngine } from '../platform/llm';

/** 분석 모델(MediaPipe Heavy)은 크니 첫 화면 번들에 넣지 않고, 분석이 처음 필요할 때 불러온다 */
const loadFormModel = async (): Promise<FormPoseModel> => (await import('../platform/mediapipeHeavy')).createHeavyModel();

export type AppServices = {
  storage: Storage;
  mediaStore: MediaStore;
  analysisQueue: AnalysisQueue;
  coachQueue: CoachQueue;
  coachModelExists: () => Promise<boolean>;
};

/** 저장소·영상 저장소·분석 대기열·코치 대기열을 한 번 만들고(시험에서는 넘겨 받은 것을 쓴다), 앱을 켤 때 못 끝낸 일을 이어서 한다. */
export function useAppServices(injected: Partial<Pick<AppServices, 'storage' | 'mediaStore' | 'analysisQueue' | 'coachQueue'>>): AppServices {
  const [storage] = useState<Storage>(() => injected.storage ?? createIdbStorage());
  const [mediaStore] = useState<MediaStore>(() => injected.mediaStore ?? createIdbMediaStore());
  // 기록 화면용: 스쿼트 외 운동의 분석을 가린다(화면이 아직 스쿼트만 그릴 줄 안다). 녹화·분석·내보내기·정리는 mediaStore를 그대로 쓴다
  const [analysisQueue] = useState<AnalysisQueue>(
    () => injected.analysisQueue ?? createAnalysisQueue({ store: mediaStore, storage, model: loadFormModel, reader: createVideoFrameReader(), now: () => Date.now() }),
  );
  // 앱을 켤 때 분석이 안 끝난 세트 영상을 이어서 분석한다
  useEffect(() => {
    analysisQueue.resumePending().catch((e) => console.warn('분석 이어서 하기 실패', e));
  }, [analysisQueue]);
  // 코치 대기열: 분석이 끝난 뒤 운동별 코치 말을 만든다(웹·시험처럼 엔진이 없으면 정해진 문장으로 저장된다)
  const [coachQueue] = useState<CoachQueue>(
    () => injected.coachQueue ?? createCoachQueue({ storage, store: mediaStore, analysis: analysisQueue, engine: () => createLlmEngine(), now: () => Date.now() }),
  );
  useEffect(() => {
    coachQueue.resumePending().catch((e) => console.warn('코치 말 이어서 만들기 실패', e));
  }, [coachQueue]);
  const coachModelExists = useCallback(async () => {
    try {
      return await createLlmEngine().fileExists(COACH_MODEL_PATH);
    } catch {
      return false;
    }
  }, []);
  return { storage, mediaStore, analysisQueue, coachQueue, coachModelExists };
}
