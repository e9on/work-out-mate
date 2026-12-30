import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMediaRecorder } from '../src/platform/mediaRecorderCapture';

/** stop()을 불러도 onstop은 나중에(flush) 오는 가짜 MediaRecorder */
class FakeRecorder {
  static made: FakeRecorder[] = [];
  static isTypeSupported = (m: string) => m === 'video/webm';
  state: 'inactive' | 'recording' = 'inactive';
  mimeType = 'video/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: ((e: Event) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeRecorder.made.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
  }
  /** 조각을 내보내고 onstop을 부른다 */
  finish(bytes: number) {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
    this.onstop?.(new Event('stop'));
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeRecorder.made = [];
});

describe('createMediaRecorder', () => {
  it('앞 녹화의 onstop보다 다음 녹화가 먼저 시작돼도 앞 영상의 조각·시작 시각이 섞이지 않는다', async () => {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    let clock = 1000;
    const rec = createMediaRecorder(() => ({}) as MediaStream, () => clock)!;
    expect(rec.start()).toBe(true);
    const p1 = rec.stop();
    clock = 2000;
    expect(rec.start()).toBe(true); // onstop 전에 다음 녹화가 시작됨
    FakeRecorder.made[1]!.ondataavailable?.({ data: new Blob([new Uint8Array(7)]) });
    FakeRecorder.made[0]!.finish(3);
    const a = (await p1)!;
    expect(a.startedAt).toBe(1000);
    expect(a.blob.size).toBe(3);
    const p2 = rec.stop();
    FakeRecorder.made[1]!.finish(1);
    const b = (await p2)!;
    expect(b.startedAt).toBe(2000);
    expect(b.blob.size).toBe(8);
  });

  it('녹화 중에 start를 다시 부르면 false', () => {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    const rec = createMediaRecorder(() => ({}) as MediaStream, () => 0)!;
    expect(rec.start()).toBe(true);
    expect(rec.start()).toBe(false);
  });
});
