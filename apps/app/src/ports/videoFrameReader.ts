/** 숨은 영상에서 원하는 시각의 프레임 이미지를 뽑는다. */
export interface VideoFrameReader {
  open(blob: Blob): Promise<{
    durationMs: number;
    width: number;
    height: number;
    frameAt(ms: number): Promise<CanvasImageSource>;
    close(): void;
  }>;
}
