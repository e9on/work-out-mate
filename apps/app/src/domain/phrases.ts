import { UNILATERAL_EXERCISES, type ExerciseId, type Routine, type RoutineEvent, type SetEvent } from '@wom/core';
import { koCount } from './koNumbers';
import { EXERCISE_NAMES } from './validate';
import { targetText } from './format';

type Ctx = { routine: Routine };

const isUnilateral = (id: ExerciseId): boolean => UNILATERAL_EXERCISES.has(id);
/** 쪽 전환 안내에서 카메라를 향하게 할 몸 부위와 조사(런지는 다리가, 그 밖의 한쪽 운동은 팔이) */
const limbOf = (id: ExerciseId | undefined): string => (id === 'lunge' ? '다리가' : '팔이');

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
      // 한쪽 운동은 setIndex가 하위 세트 번호(왼쪽 짝수, 오른쪽 홀수)라 루틴 세트 번호와 쪽으로 풀어서 말한다
      if (isUnilateral(e.exercise)) {
        return `다음은 ${EXERCISE_NAMES[e.exercise]} ${Math.floor(e.setIndex / 2) + 1}세트 ${e.setIndex % 2 === 0 ? '왼쪽' : '오른쪽'}, ${targetText(e.target)}`;
      }
      return `다음은 ${EXERCISE_NAMES[e.exercise]} ${e.setIndex + 1}세트, ${targetText(e.target)}`;
    case 'restEnd':
      return null;
    case 'switchSide':
      return `반대쪽으로 바꾸십시오. 오른쪽 ${limbOf(ctx.routine.exercises[e.exerciseIndex]?.exercise)} 카메라를 향하게 서십시오`;
    case 'routineEnd':
      return e.session.completed ? '루틴 완료, 수고했습니다' : '운동을 마쳤습니다';
    default: {
      const _never: never = e;
      return _never;
    }
  }
}
