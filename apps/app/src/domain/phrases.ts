import type { Routine, RoutineEvent, SetEvent } from '@wom/core';
import { koCount } from './koNumbers';
import { EXERCISE_NAMES } from './validate';
import { targetText } from './format';

type Ctx = { routine: Routine };

function setPhrase(e: SetEvent, exerciseIndex: number, ctx: Ctx): string | null {
  switch (e.type) {
    case 'countdown':
      return koCount(e.n);
    case 'start':
      return '시작';
    case 'rep':
      return koCount(e.count);
    case 'hold':
      return e.seconds > 0 && e.seconds % 10 === 0 ? `${e.seconds}초` : null;
    case 'goalReached': {
      const ex = ctx.routine.exercises[exerciseIndex];
      if (!ex) return null;
      return ex.target.kind === 'reps' ? '목표 달성, 세트 끝' : '목표 달성';
    }
    case 'finished': {
      if (e.reason === 'idle' || e.reason === 'button') {
        return e.result.count > 0 ? `세트를 마칩니다, ${e.result.count}회` : null;
      }
      if (e.reason === 'released') {
        const sec = Math.round(e.result.heldMs / 1000);
        return sec > 0 ? `${sec}초 버텼습니다` : null;
      }
      return null;
    }
    case 'hint':
      switch (e.diagnosis) {
        case 'notReady':
          return '옆에서 찍으십시오';
        case 'notVisible':
          return '몸이 화면에 다 보이게 하십시오';
        case 'calibratedByDefault':
          return '준비 자세를 잡지 못해 기본값으로 셉니다';
        default: {
          const _never: never = e.diagnosis;
          return _never;
        }
      }
    case 'backToReady':
      return '준비가 되면 다시 자세를 잡으십시오';
    default: {
      const _never: never = e;
      return _never;
    }
  }
}

/** 루틴 진행 이벤트를 음성 문구로 바꾼다. 말할 것이 없으면 null */
export function phraseFor(e: RoutineEvent, ctx: Ctx): string | null {
  switch (e.type) {
    case 'set':
      return setPhrase(e.event, e.exerciseIndex, ctx);
    case 'exerciseStart': {
      const ex = ctx.routine.exercises[e.exerciseIndex];
      if (!ex) return null;
      return `${EXERCISE_NAMES[e.exercise]}, ${ex.sets}세트`;
    }
    case 'restStart':
      return `쉬는 시간 ${e.seconds}초`;
    case 'restTick':
      if (e.remaining === 30) return '30초 남았습니다';
      if (e.remaining >= 1 && e.remaining <= 5) return koCount(e.remaining);
      return null;
    case 'nextUp':
      return `다음은 ${EXERCISE_NAMES[e.exercise]} ${e.setIndex + 1}세트, ${targetText(e.target)}`;
    case 'restEnd':
      return null;
    case 'switchSide':
      // 쪽 전환 음성 문구는 화면 작업(Task 5)에서 정한다. 한쪽 운동은 아직 선택 목록에 없다.
      return null;
    case 'routineEnd':
      return e.session.completed ? '루틴 완료, 수고했습니다' : '운동을 마쳤습니다';
    default: {
      const _never: never = e;
      return _never;
    }
  }
}
