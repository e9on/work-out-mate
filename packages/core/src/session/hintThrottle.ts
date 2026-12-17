import type { Diagnosis } from '../exercises/runner';

/**
 * 진단 hint를 낼지 정한다: 같은 진단이 hintAfterMs 이어져야 하고, 같은 진단은 hintRepeatMs 간격으로만 다시 낸다.
 * SetRunner 안에서만 쓴다(index로 내보내지 않는다).
 */
export class HintThrottle {
  /** 진단별 마지막 hint 시각 */
  private readonly hintAt = new Map<Diagnosis, number>();
  /** 지금 이어지고 있는 ok가 아닌 진단과 그 진단이 시작된 시각(hint 지속 시간 판정) */
  private diagSince: { d: Diagnosis; t: number } | null = null;
  /** waitingReady에 들어간 시각(notReady 유예 기준). 세트 처음은 첫 push·tick 시각 */
  private readyEnteredAt: number | null = null;

  constructor(
    private readonly hintRepeatMs: number,
    private readonly hintAfterMs: number,
    private readonly notReadyGraceMs: number,
  ) {}

  /** 지금 이어지는 진단 기록을 비운다(hint 지속 시간을 처음부터 잰다) */
  clearDiag(): void {
    this.diagSince = null;
  }

  /** waitingReady에 들어갔다(notReady 유예 기준 시각을 t로) */
  enterReady(t: number): void {
    this.readyEnteredAt = t;
  }

  /** 아직 기준 시각이 없으면 t로 둔다(세트 처음 첫 push·tick) */
  enterReadyIfUnset(t: number): void {
    this.readyEnteredAt ??= t;
  }

  /** 이 진단으로 hint를 내야 하면 true(낸 시각을 기록한다). waitingReady: 지금 단계가 waitingReady인가 */
  hint(t: number, d: Diagnosis, waitingReady: boolean): d is Exclude<Diagnosis, 'ok'> {
    if (d === 'ok') {
      this.diagSince = null;
      return false;
    }
    // 같은 진단이 hintAfterMs 이어져야 낸다(한 프레임짜리 깜빡임으로 음성이 끊기지 않게). 진단이 바뀌면 다시 잰다.
    if (this.diagSince?.d !== d) this.diagSince = { d, t };
    let since = this.diagSince.t;
    // waitingReady에 막 들어온 사람(쉬는 시간이 끝나 아직 서 있는 등)에게는 notReady를 바로 말하지 않는다.
    if (d === 'notReady' && waitingReady && this.readyEnteredAt !== null) {
      since = Math.max(since, this.readyEnteredAt + this.notReadyGraceMs);
    }
    if (t - since < this.hintAfterMs) return false;
    const last = this.hintAt.get(d);
    // 기본값 보정 안내는 세트당 한 번(운동 중 반복되면 방해). 나머지는 hintRepeatMs 간격으로 다시 낸다.
    if (last !== undefined && (d === 'calibratedByDefault' || t - last < this.hintRepeatMs)) return false;
    this.hintAt.set(d, t);
    return true;
  }
}
