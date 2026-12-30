import { metRepsTarget, type EndReason, type SetLog, type ShortEnd } from '@wom/core';
import { setTitle } from '../domain/format';

const END_REASON: Record<EndReason, string> = {
  target: '목표 달성',
  idle: '멈춤',
  manual: '그만하기',
  button: '세트 끝',
  released: '손 놓음',
};

/** 실패 질문에 사용자가 남긴 것. 있으면 끝난 이유 대신 보인다(목표를 채운 세트의 'stopped'는 여유가 있었다는 뜻) */
const SHORT_END: Record<ShortEnd, string> = { failure: '실패 지점', stopped: '그냥 그만둠' };
const MET_END: Record<ShortEnd, string> = { failure: '실패 지점', stopped: '여유 있음' };

/** 실제/목표 숫자. 횟수 세트는 "8/10회", 초 세트는 "22초/30초" */
function progress(l: SetLog): { text: string; met: boolean } {
  if (l.target.kind === 'reps') return { text: `${l.count}/${l.target.reps}회`, met: l.count >= l.target.reps };
  const held = Math.round(l.heldMs / 1000);
  return { text: `${held}초/${l.target.seconds}초`, met: held >= l.target.seconds };
}

/** 숫자 덩어리만 숫자 글꼴(.num)로 감싼다. 글꼴에 한글이 없어 "초"·"회"는 본문 글꼴로 둔다. */
function digitsAsNum(text: string) {
  return text.split(/(\d+)/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="num">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** 세트 기록 줄 목록(기록 상세·완료 화면 공용): "{운동} N세트", 실제/목표(달성이면 ✓), 무게·쉰 시간·종료 사유는 보조 글자 */
export function SetTable({ sets }: { sets: SetLog[] }) {
  return (
    <ul className="set-list" aria-label="세트 기록">
      {sets.map((l, i) => {
        const { text, met } = progress(l);
        const sub = [
          l.weightKg === undefined ? null : `${l.weightKg}kg`,
          l.restTakenMs === null ? null : `쉰 시간 ${Math.round(l.restTakenMs / 1000)}초`,
          l.shortEnd ? (metRepsTarget(l) ? MET_END : SHORT_END)[l.shortEnd] : END_REASON[l.endReason],
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <li key={i} className="list-item set-row">
            <span className="set-row-name">
              {setTitle(l, l.setIndex)}
              <span className="label set-row-sub">{sub}</span>
            </span>
            <span className="set-row-actual">
              {digitsAsNum(text)}
              {met && (
                <>
                  {' '}
                  <span className="set-row-ok" role="img" aria-label="목표 달성">
                    ✓
                  </span>
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
