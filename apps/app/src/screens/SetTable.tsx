import type { EndReason, SetLog } from '@wom/core';
import { EXERCISE_NAMES } from '../domain/validate';

const END_REASON: Record<EndReason, string> = {
  target: '목표 달성',
  idle: '멈춤',
  manual: '그만하기',
  button: '세트 끝',
  released: '손 놓음',
};

/** 실제/목표 숫자. 횟수 세트는 "8/10회", 초 세트는 "22초/30초" */
function progress(l: SetLog): { text: string; met: boolean } {
  if (l.target.kind === 'reps') return { text: `${l.count}/${l.target.reps}회`, met: l.count >= l.target.reps };
  const held = Math.round(l.heldMs / 1000);
  return { text: `${held}초/${l.target.seconds}초`, met: held >= l.target.seconds };
}

/** 세트 기록 줄 목록(기록 상세·완료 화면 공용): "{운동} N세트", 실제/목표(달성이면 ✓), 쉰 시간·종료 사유는 보조 글자 */
export function SetTable({ sets }: { sets: SetLog[] }) {
  return (
    <ul className="set-list" aria-label="세트 기록">
      {sets.map((l, i) => {
        const { text, met } = progress(l);
        const sub = [l.restTakenMs === null ? null : `쉰 시간 ${Math.round(l.restTakenMs / 1000)}초`, END_REASON[l.endReason]].filter(Boolean).join(' · ');
        return (
          <li key={i} className="list-item set-row">
            <span className="set-row-name">
              {`${EXERCISE_NAMES[l.exercise]} ${l.setIndex + 1}세트`}
              <span className="label set-row-sub">{sub}</span>
            </span>
            <span className="num set-row-actual">
              {text}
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
