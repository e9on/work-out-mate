import type { ReactNode } from 'react';

/** 참고 한 줄(ⓘ 아이콘 + 글). guide면 판정 화면의 참고·조언 모양(글을 form-guide-text로 감싼다) */
export function NoteLine({ guide = false, children }: { guide?: boolean; children: ReactNode }) {
  if (guide) {
    return (
      <p className="form-note form-guide">
        <span className="form-icon form-icon-info" aria-hidden="true">ⓘ</span>
        <span className="form-guide-text">{children}</span>
      </p>
    );
  }
  return (
    <p className="form-note">
      <span className="form-icon form-icon-info" aria-hidden="true">ⓘ</span> {children}
    </p>
  );
}

/** 맞음/틀림 단추 한 쌍. 이미 한 판정(agree)을 aria-pressed로 보인다. className은 두 단추에 같이 붙는다 */
export function VerdictButtons({ className, agree, onVote }: { className: string; agree: boolean | undefined; onVote: (agree: boolean) => void }) {
  return (
    <>
      <button type="button" className={className} aria-pressed={agree === true} onClick={() => onVote(true)}>
        맞음
      </button>
      <button type="button" className={className} aria-pressed={agree === false} onClick={() => onVote(false)}>
        틀림
      </button>
    </>
  );
}

export type FindingRowProps = {
  /** 판정 화면의 줄이면 true(가운데 칸에 form-judge-main을 더한다) */
  judge?: boolean;
  /** 몇 번째 반복인지(다시 보기 단추 이름) */
  index: number;
  /** 있으면 ▶ 다시 보기 단추를 그린다 */
  onPlay?: () => void;
  agree: boolean | undefined;
  onVote: (agree: boolean) => void;
  children: ReactNode;
};

/** 지적 한 줄: ⚠ + 글, 다시 보기, 맞음/틀림 */
export function FindingRow({ judge = false, index, onPlay, agree, onVote, children }: FindingRowProps) {
  return (
    <div className="form-finding">
      <span className={judge ? 'form-finding-main form-judge-main' : 'form-finding-main'}>
        <span className="form-icon form-icon-warn" aria-hidden="true">⚠</span>
        <span className="form-finding-text">{children}</span>
      </span>
      {/* 영상이 정리됐어도 재생 화면이 클립 재생이나 삭제 안내를 맡는다 */}
      {onPlay && (
        <button type="button" className="btn btn-ghost btn-sm form-play" aria-label={`${index}번째 다시 보기`} onClick={onPlay}>
          ▶
        </button>
      )}
      <VerdictButtons className="btn btn-ghost btn-sm form-vote" agree={agree} onVote={onVote} />
    </div>
  );
}
