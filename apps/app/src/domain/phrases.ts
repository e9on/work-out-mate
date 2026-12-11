import { registerBuiltinSpecs, specFor, type ExerciseId, type Routine, type RoutineEvent, type SetEvent, type View } from '@wom/core';
import { koCount } from './koNumbers';
import { exerciseName, isUnilateralItem, targetText } from './format';

type Ctx = { routine: Routine };

/** 쪽 전환 안내에서 카메라를 향하게 할 몸 부위와 조사(런지는 다리가, 그 밖의 한쪽 운동은 팔이) */
export const limbOf = (id: ExerciseId | undefined): string => (id === 'lunge' ? '다리가' : '팔이');
/** 한쪽 운동의 첫(왼쪽) 하위 세트 앞에 붙이는 카메라 방향 안내 */
export const leftFacing = (id: ExerciseId): string => `왼쪽 ${limbOf(id)} 카메라를 향하게 서십시오`;

/** 준비 자세가 아닐 때 찍는 방향 안내. 운동 설정의 기본 보기를 따르고, 설정이 없으면 옆 */
const VIEW_PHRASE: Partial<Record<View, string>> = { front: '정면에서', feet: '발 쪽에서', side: '옆에서' };
export function shootFrom(id: ExerciseId | undefined): string {
  if (!id) return VIEW_PHRASE.side!;
  registerBuiltinSpecs(); // 멱등. 기본 보기를 알려면 운동 설정이 등록돼 있어야 한다
  const view = specFor(id)?.defaultView;
  return (view && VIEW_PHRASE[view]) ?? VIEW_PHRASE.side!;
}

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
          return `${shootFrom(ctx.routine.exercises[exerciseIndex]?.exercise)} 찍으십시오`;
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
      // 운동 이름과 한쪽 여부는 루틴의 도구를 따른다(바벨 컬은 한쪽씩 하지 않는다)
      const head = `${exerciseName(ex)}, ${ex.sets}세트`;
      return isUnilateralItem(ex) ? `${head}. ${leftFacing(e.exercise)}` : head;
    }
    case 'restStart':
      return `쉬는 시간 ${e.seconds}초`;
    case 'restTick':
      if (e.remaining === 30) return '30초 남았습니다';
      if (e.remaining >= 1 && e.remaining <= 5) return koCount(e.remaining);
      return null;
    case 'nextUp': {
      // 루틴 항목의 운동이 이벤트의 운동과 같을 때만 그 항목의 도구를 쓴다(Rest 화면과 같은 규칙)
      const re = ctx.routine.exercises[e.exerciseIndex];
      const item = re && re.exercise === e.exercise ? re : { exercise: e.exercise };
      const name = exerciseName(item);
      // 한쪽 운동은 setIndex가 하위 세트 번호(왼쪽 짝수, 오른쪽 홀수)라 루틴 세트 번호와 쪽으로 풀어서 말한다
      // 왼쪽 하위 세트면 카메라를 향할 쪽도 안내한다(오른쪽은 switchSide가 안내함)
      if (isUnilateralItem(item)) {
        const left = e.setIndex % 2 === 0;
        const head = `다음은 ${name} ${Math.floor(e.setIndex / 2) + 1}세트 ${left ? '왼쪽' : '오른쪽'}, ${targetText(e.target)}`;
        return left ? `${head}. ${leftFacing(e.exercise)}` : head;
      }
      return `다음은 ${name} ${e.setIndex + 1}세트, ${targetText(e.target)}`;
    }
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
