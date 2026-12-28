import { describe, expect, it } from 'vitest';
import { HALPE_FROM_MP, toHalpe26 } from '../src/form/mpToHalpe';

const lm = (i: number) => ({ x: i / 100, y: (i + 1) / 100, z: 0, visibility: 0.5 + i / 100 });
const all33 = Array.from({ length: 33 }, (_, i) => lm(i));

describe('MediaPipe 33점 → Halpe26', () => {
  it('26칸이고, 몸 17점은 COCO 순서의 MediaPipe 점과 같다', () => {
    expect(HALPE_FROM_MP).toHaveLength(26);
    // 코, 눈, 귀, 어깨, 팔꿈치, 손목, 엉덩이, 무릎, 발목
    expect(HALPE_FROM_MP.slice(0, 17)).toEqual([0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]);
    // 엄지발가락 = foot_index, 뒤꿈치 = heel
    expect([HALPE_FROM_MP[20], HALPE_FROM_MP[21], HALPE_FROM_MP[24], HALPE_FROM_MP[25]]).toEqual([31, 32, 29, 30]);
  });

  it('정규화 좌표를 픽셀로 바꾸고 visibility를 점수로 쓴다', () => {
    const kps = toHalpe26(all33, 1000, 2000)!;
    expect(kps).toHaveLength(26);
    expect(kps[13]).toEqual({ x: 250, y: 520, score: 0.75 }); // 왼쪽 무릎 = MediaPipe 25
    expect(kps[24]).toEqual({ x: 290, y: 600, score: 0.79 }); // 왼쪽 뒤꿈치 = MediaPipe 29
  });

  it('MediaPipe에 없는 점(머리·목·골반 중점·새끼발가락)은 점수 0으로 비운다', () => {
    const kps = toHalpe26(all33, 1000, 2000)!;
    for (const i of [17, 18, 19, 22, 23]) expect(kps[i]).toEqual({ x: 0, y: 0, score: 0 });
  });

  it('33점이 아니면(사람 없음) null', () => {
    expect(toHalpe26([], 1000, 2000)).toBeNull();
    expect(toHalpe26(all33.slice(0, 20), 1000, 2000)).toBeNull();
  });
});
