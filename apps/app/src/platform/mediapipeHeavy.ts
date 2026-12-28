import type { Kp2 } from '@wom/core';
import { emptyHalpe26, toHalpe26 } from '../form/mpToHalpe';
import type { FormPoseModel } from '../ports/formPose';
import { blockTelemetry, createLandmarker } from './mediapipePose';

/** 운동 뒤 자세 분석용 MediaPipe Pose Landmarker Heavy(Apache-2.0). 자산은 public/mediapipe/(scripts/copy-wasm.mjs) */
export const HEAVY_MODEL_PATH = '/mediapipe/pose_landmarker_heavy.task';

/** 분석 대기열이 읽는 간격(analysisQueue FPS 15)에 맞춘 시각 간격. VIDEO 모드는 시각이 계속 늘어나야 한다 */
const STEP_MS = 1000 / 15;

/**
 * MediaPipe Heavy로 관절을 구해 Halpe26 자리로 옮긴다. 사람 상자(box)는 쓰지 않는다(MediaPipe가 직접 찾는다).
 * VIDEO 모드라 앞 프레임을 따라가며 찾는다. 시각은 부를 때마다 STEP_MS씩 늘린다(세트가 바뀌어도 계속 늘어나기만 하면 된다).
 */
export async function createHeavyModel(opts: { modelPath?: string } = {}): Promise<FormPoseModel> {
  blockTelemetry();
  const { landmarker, delegate } = await createLandmarker(opts.modelPath ?? HEAVY_MODEL_PATH);
  let ts = 0;
  return {
    backend: delegate === 'GPU' ? 'gpu' : 'cpu',
    async estimate(image, width, height): Promise<Kp2[]> {
      ts += STEP_MS;
      // detectForVideo는 동기라 첫 await 전에 이미지를 다 읽는다(ports/formPose 약속)
      const r = landmarker.detectForVideo(image as Parameters<typeof landmarker.detectForVideo>[0], ts);
      return toHalpe26(r.landmarks[0] ?? [], width, height) ?? emptyHalpe26();
    },
    dispose() {
      landmarker.close();
    },
  };
}
