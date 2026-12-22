import type { PoseFrame } from '../../types';
import type { RepConfig } from '../../counter/repCounter';
import type { AdaptiveConfig } from '../../counter/adaptiveRepCounter';
import type { HoldConfig } from '../../counter/holdTimer';
import type { Variant } from '../variant';
import type { Equipment, ExerciseSpec } from '../../form/spec';
import type { ExerciseGuide, ExerciseMuscles } from '../../guide/types';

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

/** 무게 범위(kg). optional = 무게를 드는 확률(없으면 늘 듦). coach/train/synth.ts WEIGHT_RANGES 값 */
export type WeightRange = { min: number; max: number; step: number; optional?: number };

/** 근거 한 문장과 그 출처(출처는 코치 말에 쓰지 않는다) */
export type EvidenceLine = { readonly text: string; readonly source: string };

/** 운동 부위 분류. 순서가 고르기 화면의 버튼 순서다 */
export const BODY_PARTS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'] as const;
export type BodyPart = (typeof BODY_PARTS)[number];
export const BODY_PART_LABELS: Readonly<Record<BodyPart, string>> = {
  chest: '가슴', back: '등', shoulders: '어깨', arms: '팔', legs: '하체', core: '코어',
};

/** 운동 카탈로그 항목 하나. 뒤 작업이 칸을 더한다. */
export interface ExerciseEntry {
  readonly id: string;
  /** 반복 세기 정의(EXERCISES[id] 값 그대로) */
  readonly tracker: ExerciseDef;
  /** 방식별 반복 세기 덮어쓰기. 없는 방식은 tracker 그대로 */
  readonly variantTrackers?: Partial<Record<Variant, VariantTracker>>;
  /** 기본 도구의 학습 이름 */
  readonly label: string;
  /** 앱 운동 목록의 도구 없는 기본 이름(앱 EXERCISE_NAMES, spike 목록). label과 다를 수 있다 */
  readonly plainName: string;
  /** 루틴 편집에서 운동을 고를 때 나누는 부위(주로 쓰는 근육 기준) */
  readonly category: BodyPart;
  /** 기본이 아닌 도구의 학습 이름 */
  readonly labelByEquipment?: Partial<Record<Equipment, string>>;
  /** 쓸 수 있는 도구. 첫째가 기본 도구(옛 기록·도구를 모를 때) */
  readonly equipment: readonly Equipment[];
  /** 옛 기록 해석(도구가 없을 때): 무게가 있으면 withWeight, 없으면 withoutWeight. 스쿼트만 */
  readonly legacyEquipment?: { readonly withWeight: Equipment; readonly withoutWeight: Equipment };
  /** 한쪽씩 할 수 있는 도구(실제 판단은 isUnilateral) */
  readonly unilateralWith?: readonly Equipment[];
  /** 덤벨 하나를 드는 운동(무게 칸 이름이 다르다) */
  readonly singleDumbbell?: true;
  /** 안전 안내. onlyEquipment가 있으면 그 도구일 때만 */
  readonly safety?: { readonly note: string; readonly onlyEquipment?: Equipment };
  /** 지금 LLM 코치가 배우지 않은 운동: 다시 학습하기 전까지 코치 말은 템플릿만 쓴다 */
  readonly coachUntrained?: true;
  /** 계획 2(lora_v2) 학습 범위 운동 */
  readonly coachV2?: true;
  /** 방식 목록. 첫째가 기본 방식. label은 기본이 아닌 방식의 이름 */
  readonly variants?: readonly { readonly id: Variant; readonly label?: string }[];
  /** "올바른 자세 보기" 문장(FORM_GUIDES[id]) */
  readonly guide: ExerciseGuide;
  /** 주로 쓰는 근육·함께 쓰는 근육(EXERCISE_MUSCLES[id]) */
  readonly muscles: ExerciseMuscles;
  /** 근육을 적지 못한 까닭(MUSCLE_GAPS[id], 개발자용) */
  readonly muscleGap?: string;
  /** 한쪽씩 하는 운동의 방향 안내 문장(없으면 기본 문장) */
  readonly unilateralGuideSentence?: string;
  /**
   * 앱 음성의 한쪽 운동 방향 안내(phrases.ts sideFacing·limbOf). 화면 설명 문장(unilateralGuideSentence)과는 따로다.
   * limb: 카메라를 향할 몸 부위. sentence가 있으면 기본 문장 `${side} 팔이/다리가 카메라를 향하게 서시길 바랍니다` 대신 쓴다
   */
  readonly unilateralVoice?: { readonly limb: '다리' | '팔'; readonly sentence?: (side: string) => string };
  /** 앱 기록 상세의 항목 조언(앱 CHECK_ADVICE·EQUIPMENT_ADVICE). byEquipment는 기본이 아닌 도구에서 덮는 문장 */
  readonly advice?: {
    readonly byCheck?: Readonly<Record<string, string>>;
    readonly byEquipment?: Partial<Record<Equipment, Readonly<Record<string, string>>>>;
  };
  /** 판정 스펙(form/specs/<파일>의 *_SPEC) */
  readonly spec: ExerciseSpec;
  /** 코치(LLM 학습 데이터·결론 문단)가 쓰는 운동별 표. 순서가 학습 데이터에 나오므로 옛 표 순서 그대로 둔다 */
  readonly coach: {
    /** 코치 학습 이름(COACH_EXERCISE_NAMES). label과 다를 때만(스쿼트 '스쿼트') */
    readonly name?: string;
    /** 그 운동에만 쓰는 말(EXERCISE_VOCAB[id], 순서 그대로 vocab.json에 나온다) */
    readonly vocab: readonly string[];
    readonly evidence: {
      /** 판정 항목 id → 근거(EVIDENCE_BY_CHECK·_SOURCES). 첫 항목이 그 운동의 1순위 근거라 키 순서 그대로 */
      readonly byCheck: Readonly<Record<string, EvidenceLine>>;
      /** 판정 항목이 없는 운동의 근거(EVIDENCE_NO_CHECK·_SOURCES, calfRaise) */
      readonly noCheck?: EvidenceLine;
      /** 기본이 아닌 방식의 근거(EVIDENCE_BY_VARIANT·_SOURCES) */
      readonly byVariant?: Partial<Record<Variant, { readonly note?: string; readonly checks?: Readonly<Record<string, string>>; readonly source?: string }>>;
      /** 기본이 아닌 도구로 바뀌는 근거(EVIDENCE_BY_CHECK_EQUIPMENT) */
      readonly byEquipment?: Partial<Record<Equipment, Readonly<Record<string, string>>>>;
      /** 결론 문단 길이 채움 근거(template.ts EXTRA_EVIDENCE) */
      readonly extra?: readonly string[];
    };
    /** 항목 id → 할 일 구절과 핵심어(ITEM_ACTIONS의 '<운동 id>.<항목 id>' 키). 없는 항목은 items.ts의 공통 키를 쓴다 */
    readonly itemActions?: Readonly<Record<string, { readonly action: string; readonly terms: readonly string[] }>>;
    /** 항목 id → 코치 입력 항목 이름(COACH_NAMES의 '<운동 id>.<항목 id>' 키). 없으면 items.ts의 label 키를 쓴다 */
    readonly itemNames?: Readonly<Record<string, string>>;
    /** 도구별 무게 범위(WEIGHT_RANGES[id]) */
    readonly weightRanges?: Partial<Record<Equipment, WeightRange>>;
    /** 세트 첫 반복 수 범위와 최소 반복 수(synth REPS[id]). 없으면 [6, 15, 5] */
    readonly reps?: readonly [number, number, number];
    /** 안전 안내와 상관없이 "실패 가까이까지 반복"을 권하지 않는다(nordicCurl) */
    readonly skipFailureAdvice?: true;
  };
  /** 촬영 안내. 코치 촬영 권고(buildFacts cameraAdvice)와 앱 자리 잡기 화면(Placement) 칸이 함께 있다. 문구 칸은 서로 다르다 */
  readonly camera?: {
    /** 철봉 운동(buildFacts BAR_EXERCISES, 앱 Placement BAR_EXERCISES) */
    readonly bar?: true;
    /** 코치: 측면 보기에서 폰을 낮게 두는 문구(buildFacts LOW_CAMERA, '몸 바로 옆 ' 뒤에 붙는다) */
    readonly lowCoach?: string;
    /** 앱: 철봉 운동이지만 찍는 방향 줄을 더한다(Placement barChecks, 행잉 니 레이즈) */
    readonly barShowsView?: true;
    /** 앱: 폰을 허리 높이 대신 낮게 두는 문구(Placement LOW_CAMERA, `${from} … 두시길 바랍니다`) */
    readonly lowApp?: string;
    /** 앱: 배치 그림에서 누운 몸(PlacementMap LYING) */
    readonly lying?: true;
    /** 앱: 배치 그림에 벤치를 그린다(Placement BENCH_MAP) */
    readonly benchMap?: true;
    /** 앱: 자리 잡기 확인 항목 끝에 더하는 준비 안내(Placement EXTRA_CHECKS) */
    readonly extraCheck?: string;
    /** 앱: 준비 대기 중 상태 문구('준비 자세를 잡으시길 바랍니다' 대신, Workout) */
    readonly readyPhrase?: string;
  };
}

/** T에 없는 칸(오타 등)을 never로 막는다 */
type Exact<E, T> = Record<Exclude<keyof E, keyof T>, never>;

type CoachBlock = ExerciseEntry['coach'];
type CameraBlock = NonNullable<ExerciseEntry['camera']>;

/** coach 안 칸과 coach.evidence 안 칸의 오타를 막는다 */
type NoExtraCoachKeys<C> = Exact<C, CoachBlock> & (C extends { readonly evidence: infer V } ? { readonly evidence: Exact<V, CoachBlock['evidence']> } : unknown);

/** ExerciseEntry에 없는 칸(오타 등)을 never로 막는다. 맨 위 칸과 coach, coach.evidence, camera 안 칸을 본다 */
type NoExtraKeys<E> = Exact<E, ExerciseEntry> &
  (E extends { readonly coach: infer C } ? { readonly coach: NoExtraCoachKeys<C> } : unknown) &
  (E extends { readonly camera: infer K } ? { readonly camera: Exact<NonNullable<K>, CameraBlock> } : unknown);

/**
 * 운동 항목을 만든다. 값을 그대로 돌려주되 리터럴 타입(id, kind 등)을 지킨다.
 * ExerciseEntry에 없는 칸(맨 위, coach, coach.evidence, camera 안)은 타입 오류다. tracker 안의 칸 검사는 각 파일의 `satisfies ExerciseDef`가 맡는다.
 */
export function defineExercise<const E extends ExerciseEntry>(e: E & NoExtraKeys<E>): E {
  return e;
}
