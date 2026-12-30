import type { ExerciseId } from '../exercises/runner';
import type { Equipment } from '../form/spec';
import type { Variant } from '../exercises/variant';

/** 세트 목표: 횟수 또는 버틸 초 */
export type Target = { kind: 'reps'; reps: number } | { kind: 'seconds'; seconds: number };

/**
 * 세트가 끝난 이유.
 * target 목표 도달 / idle 마지막 반복 뒤 반복 없음 / manual 그만하기·건너뛰기 / button 세트 끝 버튼 /
 * released 매달리기에서 손을 놓음.
 * 시작 뒤 첫 반복이 없으면 세트를 끝내지 않고 준비 자세 대기로 돌아가므로(backToReady) 종료 사유가 아니다.
 */
export type EndReason = 'target' | 'idle' | 'manual' | 'button' | 'released';

/** 목표 전에 끝난 세트를 사용자가 고른 것: failure 실패 지점 도달 / stopped 그냥 그만둠 */
export type ShortEnd = 'failure' | 'stopped';

/**
 * 반복 하나의 시각. index는 1부터(세트 안 반복 번호), bottomT는 RepEvent.valleyT(실제 최저점 시각. 2026-11-25 전 기록은 반환선을 지난 시각 turnT). 시계는 쓰는 곳(SetResult·SetLog)을 따른다.
 * bottomSignal은 반복 카운터 신호 최저점(RepEvent.valley)이고, 스쿼트는 MediaPipe world 3D 무릎 각도다. 옛 기록엔 없을 수 있다.
 */
export type RepTiming = { index: number; startT: number; bottomT: number; endT: number; bottomSignal?: number };

/** 한쪽 운동의 하위 세트 쪽 */
export type SetSide = 'left' | 'right';

/** 번갈아 방식에서 팔 하나의 반복 시각. index는 그 팔이 속한 짝 번호(1부터, 짝의 두 팔이 같은 값) */
export type ArmRepTiming = RepTiming & { side: SetSide };

/** 세트 기록. 시각(startT·endT)은 프레임 시계(PoseFrame.t)와 같은 ms 단위다. */
export type SetResult = {
  exercise: ExerciseId;
  target: Target;
  /** 실제 횟수(버티기 운동은 0) */
  count: number;
  /** 버틴 ms(반복 운동은 0) */
  heldMs: number;
  /** negative 운동의 반복별 내려온 ms(RepEvent.outMs). 다른 운동은 빈 배열 */
  negativeDescentMs: number[];
  /** start 이벤트 시각 */
  startT: number;
  /** finished 시각 */
  endT: number;
  endReason: EndReason;
  /** 실패 질문 대상 세트(asksShortEnd)에 사용자가 남긴 것. 고르지 않았으면 없다 */
  shortEnd?: ShortEnd;
  /** 반복별 시각(버티기 운동은 빈 배열). 되돌려진 반복은 빠져 count === reps.length. 옛 기록엔 없을 수 있다 */
  reps?: RepTiming[];
  /**
   * 번갈아 방식 세트에만 있다. 짝이 된 팔 반복만 시각순으로 담아 길이는 count × 2다
   * (같은 팔을 연달아 해 세지 않은 반복과 짝 없이 끝난 마지막 팔 반복은 없다). 되돌려진 반복은 reps와 같이 빠진다
   */
  armReps?: ArmRepTiming[];
  /**
   * 이 세트에서 든 무게(kg). 0 이하는 저장하지 않는다(undefined, normalizeWeightKg로 걸러 넣는다).
   * 옛 기록과 맨몸 운동에는 없다. 입력 UI는 나중 계획에서 만든다.
   */
  weightKg?: number;
  /** 이 세트의 도구. 옛 기록에는 없다(resolveEquipment로 해석한다) */
  equipment?: Equipment;
  /** 이 세트의 방식. 옛 기록에는 없다(resolveVariant로 해석한다) */
  variant?: Variant;
  /** 한쪽 운동(isUnilateral)의 하위 세트 쪽. 다른 운동과 옛 기록에는 없다 */
  side?: SetSide;
};

/**
 * 실패 지점에 도달했는지(shortEnd)를 물을 세트인가: 반복을 1회 이상 한 반복 목표 세트(목표를 채운 세트도 묻는다, 2026-12-30).
 * 버티기는 묻지 않는다.
 */
export function asksShortEnd(r: SetResult): boolean {
  return r.target.kind === 'reps' && r.count > 0;
}

/** 반복 목표를 채운 세트인가(실패 질문의 문구를 고를 때 쓴다) */
export function metRepsTarget(r: SetResult): boolean {
  return r.target.kind === 'reps' && r.count >= r.target.reps;
}

/** 무게 입력을 저장할 값으로 바꾼다. 0 이하·NaN·무한대·null·undefined는 undefined(저장 안 함). */
export function normalizeWeightKg(v: number | null | undefined): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
}

/**
 * 루틴 안의 운동 하나: 세트 수, 세트 목표, 이 운동 세트 앞의 쉬는 시간(초).
 * weightKg는 이 운동 세트마다 기록할 기본 무게(kg). 맨몸·옛 루틴은 없다(0 이하는 저장하지 않는다).
 */
export type RoutineExercise = {
  exercise: ExerciseId;
  sets: number;
  target: Target;
  restSec: number;
  weightKg?: number;
  /** 세트별 무게(kg). 길이는 sets. 0은 그 세트 무게 없음. 없으면 모든 세트가 weightKg */
  setWeightsKg?: number[];
  equipment?: Equipment;
  /** 운동 방식. 없거나 알 수 없는 값이면 기본 방식(resolveVariant) */
  variant?: Variant;
};

/** 루틴 운동의 setIndex번째(0부터) 세트 무게. 목록에 그 칸이 있으면 그 값(0은 없음), 없으면 weightKg */
export function routineSetWeightKg(re: RoutineExercise, setIndex: number): number | undefined {
  const list = re.setWeightsKg;
  if (list && setIndex >= 0 && setIndex < list.length) return normalizeWeightKg(list[setIndex]);
  return normalizeWeightKg(re.weightKg);
}

/** 무게 ± 버튼이 한 번에 움직이는 kg */
export const STEP_KG = 5;

/** 무게를 STEP_KG만큼 올리거나(1) 내리고(-1) 0~500으로 자른다(반올림 없음) */
export function stepWeightKg(kg: number, delta: 1 | -1): number {
  return Math.min(500, Math.max(0, kg + delta * STEP_KG));
}

export type Routine = {
  id: string;
  name: string;
  /** 오늘의 루틴 추천 순서(작을수록 앞) */
  order: number;
  exercises: RoutineExercise[];
  createdAt: number;
  updatedAt: number;
};

/**
 * 세션에 담기는 세트 기록.
 * startT·endT는 RoutineRunner의 toEpoch로 바꾼 절대 시각이다(SetResult의 프레임 시계가 아니다).
 * exerciseIndex는 루틴 안 운동 위치(같은 운동이 두 번 나와도 구분), setIndex는 그 운동 안 세트 번호.
 * 한쪽 운동은 루틴 세트 n(1부터)을 하위 세트 2개로 펼쳐 setIndex 2n−2(left)·2n−1(right)로 센다(side도 남긴다).
 * restTakenMs = 이전 기록 세트의 endT부터 이 세트 startT까지(차이값이라 시계와 상관없음, 첫 기록 세트는 null).
 */
export type SetLog = SetResult & { exerciseIndex: number; setIndex: number; restTakenMs: number | null };

/**
 * 루틴 한 번 진행한 기록. startT/endT(각 SetLog)/startedAt/endedAt은 모두 toEpoch로 바꾼 절대 시각이다.
 * completed는 모든 운동의 모든 세트가 그만하기(manual) 아닌 사유로(세트 끝 버튼 button은 정상 종료) 끝나고 건너뛰기·그만하기가 없었을 때만 true.
 */
export type WorkoutSession = {
  id: string;
  routineId: string;
  routineName: string;
  startedAt: number;
  endedAt: number;
  completed: boolean;
  sets: SetLog[];
};

/** 세트 결과(또는 그 위에 칸을 더한 기록)의 깊은 복사. 안쪽 목록·객체를 따로 복사해 밖에서 고쳐도 원본이 안 바뀐다 */
export function cloneSetResult<T extends SetResult>(r: T): T {
  return {
    ...r,
    target: { ...r.target },
    negativeDescentMs: [...r.negativeDescentMs],
    ...(r.reps ? { reps: r.reps.map((x) => ({ ...x })) } : {}),
    ...(r.armReps ? { armReps: r.armReps.map((x) => ({ ...x })) } : {}),
  };
}
