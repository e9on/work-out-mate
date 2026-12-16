import { registerBuiltinSpecs, specFor, type Equipment, type ExerciseId, type Routine, type RoutineEvent, type SetEvent, type Variant, type View } from '@wom/core';
import { koCount, koSeconds } from './koNumbers';
import { equipmentOf, exerciseName, isUnilateralItem, targetText, variantOf } from './format';

type Ctx = { routine: Routine };

/** 다리로 하는 한쪽 운동(쪽 안내에서 다리가 카메라를 향한다) */
const LEG_UNILATERAL: ReadonlySet<ExerciseId> = new Set<ExerciseId>(['lunge', 'bulgarianSplitSquat']);

/** 쪽 전환 안내에서 카메라를 향하게 할 몸 부위와 조사(런지·불가리안은 다리가, 그 밖의 한쪽 운동은 팔이. 사이드 플랭크는 sideFacing이 따로 말한다) */
export const limbOf = (id: ExerciseId | undefined): string => (id && LEG_UNILATERAL.has(id) ? '다리가' : '팔이');
/**
 * 한쪽 운동의 한 쪽 하위 세트 앞에 붙이는 카메라 방향 안내.
 * 원암 로우는 잘 보이는 쪽 팔로 반복을 세므로 당기는 팔이 카메라 쪽에 오게 한다. 프리처 컬은 앉아서 하므로 서라고 하지 않는다.
 */
export function sideFacing(id: ExerciseId | undefined, side: '왼쪽' | '오른쪽'): string {
  if (id === 'sidePlank') return `${side} 팔꿈치로 받치고 가슴이 카메라를 향하게 하시길 바랍니다`;
  if (id === 'oneArmRow') return `${side} 팔로 당기시길 바랍니다. 당기는 팔이 카메라를 향하게 서시길 바랍니다`;
  // 프리처 컬은 받침대에 앉아서 하고, 받침대가 일하는 팔을 가리지 않게 그 팔 쪽 옆에서 찍는다
  if (id === 'preacherCurl') return `${side} 팔로 하시길 바랍니다. 받침대 반대쪽, 일하는 팔 쪽 옆에서 찍으시길 바랍니다`;
  return `${side} ${limbOf(id)} 카메라를 향하게 서시길 바랍니다`;
}
/** 한쪽 운동의 첫(왼쪽) 하위 세트 앞에 붙이는 카메라 방향 안내 */
export const leftFacing = (id: ExerciseId): string => sideFacing(id, '왼쪽');

/** 번갈아 방식의 촬영·시작 안내(양팔을 정면에서 본다). 쪽 전환 안내는 없다 */
export const ALTERNATING_FACING = '정면에서 양팔이 다 보이게 서시길 바랍니다. 한 팔씩 번갈아 들어 올리시길 바랍니다';

/** 준비 자세가 아닐 때 찍는 방향 안내. 운동 설정의 기본 보기를 따르고, 설정이 없으면 옆 */
const VIEW_PHRASE: Partial<Record<View, string>> = { front: '정면에서', feet: '발 쪽에서', side: '옆에서' };

/**
 * 이 운동·도구·방식으로 찍을 수 있는 보기(기본 보기가 먼저). 도구로 판정 항목이 모두 빠진 보기는 뺀다
 * (바벨 벤치프레스는 발 쪽 보기의 항목이 없어 옆만 남는다). 설정이 없으면 빈 배열.
 */
export function shootViews(id: ExerciseId, equipment?: Equipment, variant?: Variant): View[] {
  registerBuiltinSpecs(); // 멱등. 기본 보기를 알려면 운동 설정이 등록돼 있어야 한다
  const spec = specFor(id, equipment, variant);
  if (!spec) return [];
  const usable = spec.views.filter((v) => v.checks.length > 0).map((v) => v.view);
  return usable.includes(spec.defaultView) ? [spec.defaultView, ...usable.filter((v) => v !== spec.defaultView)] : usable;
}

export function shootFrom(id: ExerciseId | undefined, equipment?: Equipment, variant?: Variant): string {
  if (!id) return VIEW_PHRASE.side!;
  const view = shootViews(id, equipment, variant)[0];
  return (view && VIEW_PHRASE[view]) ?? VIEW_PHRASE.side!;
}

function setPhrase(e: SetEvent, exerciseIndex: number, ctx: Ctx): string | null {
  switch (e.type) {
    case 'countdown':
      return koSeconds(e.n);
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
        case 'notReady': {
          const ex = ctx.routine.exercises[exerciseIndex];
          return `${shootFrom(ex?.exercise, ex && equipmentOf(ex), ex && variantOf(ex))} 찍으시길 바랍니다`;
        }
        case 'notVisible':
          return '몸이 화면에 다 보이게 하시길 바랍니다';
        case 'calibratedByDefault':
          return '준비 자세를 잡지 못해 기본값으로 셉니다';
        default: {
          const _never: never = e.diagnosis;
          return _never;
        }
      }
    case 'backToReady':
      return '준비가 되면 다시 자세를 잡으시길 바랍니다';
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
      if (variantOf(ex) === 'alternating') return `${head}. ${ALTERNATING_FACING}`;
      return isUnilateralItem(ex) ? `${head}. ${leftFacing(e.exercise)}` : head;
    }
    case 'restStart':
      return `쉬는 시간 ${e.seconds}초`;
    case 'restTick':
      if (e.remaining === 30) return '30초 남았습니다';
      if (e.remaining >= 1 && e.remaining <= 5) return koSeconds(e.remaining);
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
      return `반대쪽으로 바꾸시길 바랍니다. ${sideFacing(ctx.routine.exercises[e.exerciseIndex]?.exercise, '오른쪽')}`;
    case 'routineEnd':
      return e.session.completed ? '루틴 완료, 수고했습니다' : '운동을 마쳤습니다';
    default: {
      const _never: never = e;
      return _never;
    }
  }
}
