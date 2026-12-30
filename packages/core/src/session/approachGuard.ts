import { DEFAULT_IMAGE_ASPECT, LM, type PoseFrame } from '../types';

/** 반복 때 몸 크기가 앞 반복들의 이 배수를 넘으면 카메라로 다가오는 중으로 본다(12/30: 다가옴 1.39·1.67배, 보통 반복 0.89~1.08배) */
export const APPROACH_RATIO = 1.25;
/**
 * 그리고 발목이 앞 반복들보다 몸 길이의 이 비율 넘게 사진 아래로 내려와야 한다(걸어오면 발이 카메라 쪽으로 온다).
 * 12/30: 다가옴 +0.199·+0.076(몸 길이 약 0.3~0.5), 보통 반복 최대 +0.067. 스쿼트를 덜 일어선 채 확정하면 몸만 작아지고 발목은 그대로라 걸리지 않는다.
 */
export const APPROACH_ANKLE_DROP = 0.1;
/** "지금" 몸 크기를 이 시간(ms) 동안의 중앙값으로 본다 */
const NOW_MS = 300;
/** 몸 크기 기준은 앞에서 센 반복이 이만큼 있어야 쓴다 */
const MIN_BASE_REPS = 2;
const MIN_VIS = 0.5;

type Body = { scale: number; ankleY: number };

/** 사진 위 어깨 가운데~발목 가운데 거리(가로는 화면 비율로 맞춘다). 어깨나 발목이 안 보이면 null */
export function bodyScale(f: PoseFrame): number | null {
  return bodyOf(f)?.scale ?? null;
}

function bodyOf(f: PoseFrame): Body | null {
  const im = f.image;
  const ls = im[LM.L_SHOULDER], rs = im[LM.R_SHOULDER], la = im[LM.L_ANKLE], ra = im[LM.R_ANKLE];
  if (!ls || !rs || !la || !ra) return null;
  if (Math.min(ls.visibility, rs.visibility, la.visibility, ra.visibility) < MIN_VIS) return null;
  const k = f.aspect ?? DEFAULT_IMAGE_ASPECT;
  const dx = ((ls.x + rs.x) / 2 - (la.x + ra.x) / 2) * k;
  const dy = (ls.y + rs.y) / 2 - (la.y + ra.y) / 2;
  const d = Math.hypot(dx, dy);
  return Number.isFinite(d) && d > 0 ? { scale: d, ankleY: (la.y + ra.y) / 2 } : null;
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * 세트를 마치고 폰으로 걸어오는 동작을 반복으로 세지 않게 거른다.
 * 프레임마다 몸 크기·발목 높이를 받아 두고, 반복이 확정될 때 지금 값이 앞에서 받아들인 반복들의 중앙값보다
 * 몸은 APPROACH_RATIO배를 넘게 크고 발목은 몸 길이의 APPROACH_ANKLE_DROP 넘게 내려왔으면 그 반복을 버린다.
 * 발목이 안 보이는 운동(누운 자세 등)은 거르지 않는다.
 */
export class ApproachGuard {
  private recent: Array<[number, Body]> = [];
  private repBodies: Body[] = [];

  reset(): void {
    this.recent = [];
    this.repBodies = [];
  }

  onFrame(f: PoseFrame): void {
    const b = bodyOf(f);
    if (b !== null) this.recent.push([f.t, b]);
    while (this.recent.length > 0 && f.t - this.recent[0]![0] > NOW_MS) this.recent.shift();
  }

  /** 방금 확정된 반복을 받아들일지. 받아들이면 그때 몸 크기·발목 높이를 기준에 더한다 */
  acceptRep(): boolean {
    if (this.recent.length === 0) return true;
    const now: Body = { scale: median(this.recent.map(([, b]) => b.scale)), ankleY: median(this.recent.map(([, b]) => b.ankleY)) };
    if (this.repBodies.length >= MIN_BASE_REPS) {
      const scale = median(this.repBodies.map((b) => b.scale));
      const ankleY = median(this.repBodies.map((b) => b.ankleY));
      if (now.scale > APPROACH_RATIO * scale && now.ankleY - ankleY > APPROACH_ANKLE_DROP * scale) return false;
    }
    this.repBodies.push(now);
    return true;
  }
}
