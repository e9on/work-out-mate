import type { PoseFrame } from '../../types';
import type { RepConfig } from '../../counter/repCounter';
import type { AdaptiveConfig } from '../../counter/adaptiveRepCounter';
import type { HoldConfig } from '../../counter/holdTimer';
import type { Variant } from '../variant';

// 이 파일의 타입은 ExerciseId를 쓰지 않는다. ExerciseId가 카탈로그(CATALOG)에서 만들어지기 때문이다(순환 타입).

/** 시작 방식: 'calibrate' 준비 자세 보정 / 'pose' 시작 자세를 잡으면 시작 / 'visible' 몸이 보이면 바로 시작 */
export type StartMode = 'calibrate' | 'pose' | 'visible';

type ExerciseCommon = {
  start: StartMode;
  /** 시작한 뒤 이 시간(ms) 동안 아무 진행이 없으면 세션을 끝낸다 */
  idleEndMs: number;
  /** start === 'pose'일 때 시작 자세인지. 판단할 관절이 안 보이면 null */
  startPose?(f: PoseFrame): boolean | null;
};

/** 버티기 운동 id. 반복 운동 정의는 id가 이 셋이 아니다. */
type HoldExerciseId = 'deadHang' | 'plank' | 'sidePlank';

type RepExerciseBase = ExerciseCommon & {
  /** 운동 id(버티기 셋 말고). ExerciseId 대신 string이다(순환 타입을 피함) */
  id: string;
  kind: 'reps';
  signal(f: PoseFrame): number | null;
};
/** 고정 임계값 카운터(RepCounter)를 쓰는 운동 */
export type FixedRepExerciseDef = RepExerciseBase & { mode: 'fixed'; rep: RepConfig };
/** 준비 자세 기준 카운터(AdaptiveRepCounter)를 쓰는 운동 */
export type AdaptiveRepExerciseDef = RepExerciseBase & {
  mode: 'adaptive';
  adaptive: AdaptiveConfig;
  /** 이 프레임이 준비 자세인지(보정 중에만 쓴다). 판단할 관절이 안 보이면 null */
  ready(f: PoseFrame): boolean | null;
};
/** `mode`가 'adaptive'면 준비 자세 기준, 'fixed'면 `rep` 고정 임계값. */
export type RepExerciseDef = FixedRepExerciseDef | AdaptiveRepExerciseDef;
export type HoldExerciseDef = ExerciseCommon & {
  id: HoldExerciseId;
  kind: 'hold';
  holding(f: PoseFrame): boolean | null;
  hold: HoldConfig;
};
export type ExerciseDef = RepExerciseDef | HoldExerciseDef;

/** 방식별 반복 세기 정의 덮어쓰기(exerciseDefFor가 tracker 위에 얹는다) */
export type VariantTracker = { ready?: AdaptiveRepExerciseDef['ready'] };

/** 운동 카탈로그 항목 하나. 뒤 작업이 칸을 더한다. */
export interface ExerciseEntry {
  readonly id: string;
  /** 반복 세기 정의(EXERCISES[id] 값 그대로) */
  readonly tracker: ExerciseDef;
  /** 방식별 반복 세기 덮어쓰기. 없는 방식은 tracker 그대로 */
  readonly variantTrackers?: Partial<Record<Variant, VariantTracker>>;
}

/** ExerciseEntry에 없는 칸(오타 등)을 never로 막는다 */
type NoExtraKeys<E> = Record<Exclude<keyof E, keyof ExerciseEntry>, never>;

/**
 * 운동 항목을 만든다. 값을 그대로 돌려주되 리터럴 타입(id, kind 등)을 지킨다.
 * ExerciseEntry에 없는 칸은 타입 오류다. tracker 안의 칸 검사는 각 파일의 `satisfies ExerciseDef`가 맡는다.
 */
export function defineExercise<const E extends ExerciseEntry & NoExtraKeys<E>>(e: E): E {
  return e;
}
