import type { KpFrame } from '../../src/form/halpe';

/** 팔꿈치 각도가 deg인 프레임(양쪽 팔 모두, 나머지 점은 한곳에 모음) */
export function elbowFrame(t: number, deg: number): KpFrame {
  const kps = Array.from({ length: 26 }, () => ({ x: 50, y: 50, score: 1 }));
  const r = (deg * Math.PI) / 180;
  for (const [s, e, w] of [[5, 7, 9], [6, 8, 10]] as const) {
    kps[e] = { x: 100, y: 100, score: 1 };
    kps[s] = { x: 100, y: 0, score: 1 };
    kps[w] = { x: 100 + 100 * Math.sin(r), y: 100 - 100 * Math.cos(r), score: 1 };
  }
  return { t, kps };
}

/** 각도 함수 f(ms)로 0~durMs를 33ms 간격으로 만든 프레임 */
export function framesOf(durMs: number, f: (t: number) => number, t0 = 0): KpFrame[] {
  const out: KpFrame[] = [];
  for (let t = 0; t <= durMs; t += 33) out.push(elbowFrame(t0 + t, f(t)));
  return out;
}
