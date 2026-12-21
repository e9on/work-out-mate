import type { Kp2 } from '@wom/core';
import type { Box } from '../form/types';

export interface FormPoseModel {
  /**
   * 이미지에서 관절점을 구한다. image는 첫 await 전에(부른 그 자리에서) 다 읽어야 한다.
   * 분석 대기열은 estimate를 부른 직후 같은 영상 요소를 다음 프레임으로 되감기 때문이다
   */
  estimate(image: CanvasImageSource, width: number, height: number, box: Box): Promise<Kp2[]>;
  dispose(): void;
  readonly backend: 'webgpu' | 'wasm';
}
