import type { RepEvent } from './repEngine';
import type { SetSide } from '../session/model';

export type ArmRep = { side: SetSide; ev: RepEvent };
export type ArmPair = { pair: RepEvent; first: ArmRep; second: ArmRep };

/**
 * 번갈아 컬의 짝짓기 규칙. 팔 반복이 확정되는 순서대로 push하면, 앞 팔과 다른 팔 반복이 올 때 1회(짝)로 낸다.
 * 같은 팔을 연달아 하면 뒤의 반복은 세지 않고 처음 팔 반복을 짝 기다림으로 둔다(순서를 지켜야 1회).
 * 짝의 시각: startT는 첫 팔, 그 밖(turnT·endT·valley·valleyT·outMs·backMs)은 둘째 팔. index는 짝 번호(1부터).
 */
export class AlternatingPairer {
  private waiting: ArmRep | null = null;
  private n = 0;

  push(side: SetSide, ev: RepEvent): ArmPair | null {
    if (!this.waiting) {
      this.waiting = { side, ev };
      return null;
    }
    if (this.waiting.side === side) return null;
    const first = this.waiting;
    this.waiting = null;
    this.n += 1;
    return { pair: { ...ev, index: this.n, startT: first.ev.startT }, first, second: { side, ev } };
  }

  /** 짝을 기다리던 팔 반복만 버린다(짝 번호는 그대로) */
  discardWaiting(): void {
    this.waiting = null;
  }

  reset(): void {
    this.waiting = null;
    this.n = 0;
  }
}
