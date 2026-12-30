import type { PoseFrame } from '../types';

/** 지수이동평균. null 입력은 null을 내고 내부 값은 유지한다. */
export class Ema {
  private value: number | null = null;

  constructor(private readonly alpha: number) {}

  next(v: number | null): number | null {
    if (v === null) return null;
    this.value = this.value === null ? v : this.alpha * v + (1 - this.alpha) * this.value;
    return this.value;
  }

  reset(): void {
    this.value = null;
  }
}

/**
 * 튐 자르기: 최근 window장(지금 장 포함)의 중앙값에서 maxJump보다 멀리 벗어난 값만 중앙값으로 바꾼다.
 * 평소 값은 그대로 두어 반복의 끝점·시각을 옮기지 않고, 관절점이 1~(window/2)장 튄 값만 버린다.
 * 가림(null)은 null을 그대로 내고 창에도 넣지 않는다. 창이 덜 찼으면 있는 값들로 본다.
 */
export class SpikeFilter {
  private readonly buf: number[] = [];

  constructor(
    private readonly window: number,
    private readonly maxJump: number,
  ) {}

  next(v: number | null): number | null {
    if (v === null) return null;
    this.buf.push(v);
    if (this.buf.length > this.window) this.buf.shift();
    const sorted = [...this.buf].sort((x, y) => x - y);
    const mid = sorted.length >> 1;
    const median = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    return Math.abs(v - median) > this.maxJump ? median : v;
  }
}

/** 반복 세기 신호 거르기: 튄 장면을 자른 뒤 EMA로 부드럽게 한다. */
export class SignalFilter {
  private readonly spike: SpikeFilter;
  private readonly ema: Ema;

  constructor(window: number, maxJump: number, alpha: number) {
    this.spike = new SpikeFilter(window, maxJump);
    this.ema = new Ema(alpha);
  }

  next(v: number | null): number | null {
    return this.ema.next(this.spike.next(v));
  }
}

/** idx의 모든 랜드마크 visibility가 min 이상이면 true. */
export function visibleEnough(frame: PoseFrame, idx: readonly number[], min = 0.5): boolean {
  return idx.every((i) => (frame.image[i]?.visibility ?? 0) >= min);
}
