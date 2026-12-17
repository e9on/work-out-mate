/**
 * 매달리기: HoldTimer는 일시정지를 모르므로, resume 뒤 holding 프레임이 와서 lastTrueT가 일시정지 구간을
 * 건너 밀리면 그만큼 heldMs가 부풀어 오른다. 그 경우에만 일시정지 시간을 뺀다.
 * SetRunner 안에서만 쓴다(index로 내보내지 않는다).
 */
export class HoldPauseCompensator {
  /** 아직 heldMs에 반영됐는지 모르는 일시정지 시간 */
  private pendingPauseMs = 0;
  /** 그때(resume 시점)의 HoldTimer 값 */
  private rawAtResume = 0;
  /** 실제로 HoldTimer 값에 들어가 있어 빼야 하는 일시정지 시간 합 */
  private pausedHoldMs = 0;

  /** 매달리기 active 중 resume: 일시정지 d(ms)를 보류해 둔다. rawHeldMs: 그 시점 HoldTimer 값 */
  onResume(rawHeldMs: number, d: number): void {
    if (this.pendingPauseMs === 0) this.rawAtResume = rawHeldMs;
    this.pendingPauseMs += d;
  }

  /** 매달리기 active 프레임: HoldTimer 값이 일시정지 구간을 건너 늘었으면 보류한 시간을 확정한다 */
  onFrame(rawHeldMs: number): void {
    if (this.pendingPauseMs > 0 && rawHeldMs > this.rawAtResume) {
      // resume 뒤 holding 프레임으로 HoldTimer 값이 일시정지 구간을 건너 늘었다(증가분 >= 일시정지 시간).
      this.pausedHoldMs += this.pendingPauseMs;
      this.pendingPauseMs = 0;
    }
  }

  /** 일시정지를 뺀 매달린 시간 */
  net(rawHeldMs: number): number {
    return Math.max(0, rawHeldMs - this.pausedHoldMs);
  }

  /** 세트 시작(begin)마다 처음으로 */
  reset(): void {
    this.pendingPauseMs = 0;
    this.rawAtResume = 0;
    this.pausedHoldMs = 0;
  }
}
