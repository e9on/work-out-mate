/** backToReady 뒤 준비 자세가 이만큼 연속으로 흐트러져야 흐트러짐으로 본다(visibility 한 프레임 깜빡임 무시) */
const BREAK_MS = 400;

/**
 * backToReady 뒤 준비 자세가 한 번 흐트러지기를 기다리는 중(10.1(c))인지 다룬다. 기다리는 동안은 프레임을
 * 트래커에 넣지 않고 시작 판정도 hint도 하지 않는다. 흐트러짐이 BREAK_MS 이어지면 내리고, 그 프레임부터 보통처럼 처리한다.
 * SetRunner 안에서만 쓴다(index로 내보내지 않는다).
 */
export class BreakGate {
  private needBreak = false;
  /** 지금 이어지는 흐트러짐의 첫 프레임 시각 */
  private breakSince: number | null = null;

  get waiting(): boolean {
    return this.needBreak;
  }

  /** 기다리기 시작(toWaitingReady) */
  arm(): void {
    this.needBreak = true;
    this.breakSince = null;
  }

  /** 기다리지 않는다(사용자가 직접 "다시 시작"을 눌렀을 때) */
  release(): void {
    this.needBreak = false;
    this.breakSince = null;
  }

  /** 기다리는 중의 프레임 하나. 'wait'면 이 프레임은 여기서 끝, 'pass'면 기다림이 풀려 보통처럼 처리한다 */
  onFrame(isBreak: boolean, t: number): 'wait' | 'pass' {
    if (!isBreak) {
      this.breakSince = null; // 흐트러지지 않은 프레임이 하나라도 오면 처음부터 다시 잰다
      return 'wait';
    }
    this.breakSince ??= t;
    if (t - this.breakSince < BREAK_MS) return 'wait';
    this.release();
    return 'pass';
  }
}
