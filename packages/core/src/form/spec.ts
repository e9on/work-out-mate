import type { RepTiming } from '../session/model';
import type { KpFrame } from './halpe';

/**
 * 쪽 없는 관절 이름. 엔진이 카메라에 가까운 쪽 번호로 바꾼다.
 * oppShoulder는 그 쪽의 반대편 어깨다(덤벨 플라이 팔 벌림 = 반대쪽 어깨–어깨–팔꿈치).
 */
export type Joint =
  | 'nose'
  | 'ear'
  | 'shoulder'
  | 'oppShoulder'
  | 'elbow'
  | 'wrist'
  | 'hip'
  | 'knee'
  | 'ankle'
  | 'bigToe'
  | 'heel';
export type View = 'side' | 'front' | 'back' | 'head' | 'feet' | 'diag45';
export type Equipment = 'bodyweight' | 'dumbbell' | 'barbell' | 'cable';
export type Tier = 'judge' | 'guide' | 'info';
export type ThresholdSource = 'paper' | 'calibrated' | 'provisional';
export type RefKind = 'floorStanding' | 'floorProne' | 'bar' | 'bench';
export type Segment = 'forearm' | 'upperArm' | 'shin' | 'thigh';
/** 값이 이 조건이면 걸린다. */
export type Op = 'lt' | 'lte' | 'gt' | 'gte';

type CheckBase = { id: string; label: string; tier: Tier; source: ThresholdSource };

export type CheckSpec = CheckBase &
  (
    | { kind: 'angle'; joints: [Joint, Joint, Joint]; at: 'bottom' | 'top'; op: Op; threshold: number }
    | { kind: 'contact'; point: Joint; ref: RefKind; scale: Segment; at: 'bottom' | 'top'; op: Op; threshold: number }
    | {
        kind: 'tempo';
        joints: [Joint, Joint, Joint];
        phase: 'descent' | 'ascent';
        startDropDeg: number;
        op: Op;
        thresholdMs: number;
        aggregate: 'perRep' | 'setMean';
      }
    /** 값은 마지막 3회 평균 올림 시간 ÷ 처음 2회 평균. */
    | { kind: 'fatigue'; minReps: number; op: Op; threshold: number }
    /** 값은 computeCustom이 낸다. op가 null이면 info 전용. */
    | {
        kind: 'custom';
        op: Op | null;
        threshold: number | null;
        aggregate: 'perRep' | 'setMean' | 'setMedian';
      }
  );

export type ExerciseSpec = {
  id: string;
  label: string;
  equipment: Equipment;
  unilateral: boolean;
  views: { view: View; checks: string[] }[];
  defaultView: View;
  /** 없으면 reps. hold는 버티기(세트 전체를 가짜 반복 1개로 본다). */
  kind?: 'reps' | 'hold';
  /**
   * 오프라인 반복 나누기·시각 다듬기에 쓰는 각도 신호. restSide는 쉬는 자세에서 각도가 큰지(high) 작은지(low).
   * 보통은 joints 세 점(가까운 쪽)의 2D 각도다. trace가 있으면 joints 대신 그 함수가 낸 시간순 값(도)을 쓴다
   * (세 점 각도로 나타낼 수 없는 신호용, 예: 덤벨 플라이 위팔 높이각). 없으면 지금까지와 같다.
   */
  signal?: {
    joints: [Joint, Joint, Joint];
    restSide: 'high' | 'low';
    trace?: (frames: KpFrame[]) => { t: number; deg: number }[];
  };
  checks: CheckSpec[];
  /**
   * 도구별 차이. checks는 그 도구에서 남길 항목 id(views의 checks도 같이 걸러진다), labels는 항목 이름 바꾸기.
   * specFor(exercise, equipment)가 적용한다. 없는 도구는 그대로.
   */
  byEquipment?: Partial<Record<Equipment, { checks?: string[]; labels?: Record<string, string> }>>;
  /** 배열 길이는 reps.length, 키는 custom 항목 id. */
  computeCustom?: (frames: KpFrame[], reps: RepTiming[]) => Record<string, (number | null)[]>;
};

/** 설정의 문제 목록(한국어). 문제가 없으면 빈 배열. */
export function validateSpec(spec: ExerciseSpec): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const c of spec.checks) {
    if (ids.has(c.id)) problems.push(`항목 id 중복: ${c.id}`);
    ids.add(c.id);
    if (c.kind === 'custom' && c.tier !== 'info' && c.op === null) {
      problems.push(`판정 항목에 비교 조건(op)이 없음: ${c.id}`);
    }
  }
  for (const v of spec.views) {
    for (const id of v.checks) {
      if (!ids.has(id)) problems.push(`촬영 각도 ${v.view}가 없는 항목을 가리킴: ${id}`);
    }
  }
  for (const [eq, diff] of Object.entries(spec.byEquipment ?? {})) {
    for (const id of diff?.checks ?? []) {
      if (!ids.has(id)) problems.push(`도구 ${eq}의 checks가 없는 항목을 가리킴: ${id}`);
    }
    for (const id of Object.keys(diff?.labels ?? {})) {
      if (!ids.has(id)) problems.push(`도구 ${eq}의 labels가 없는 항목을 가리킴: ${id}`);
    }
  }
  if (!spec.views.some((v) => v.view === spec.defaultView)) {
    problems.push(`defaultView가 views에 없음: ${spec.defaultView}`);
  }
  return problems;
}

const registry = new Map<string, ExerciseSpec>();

export function registerSpec(spec: ExerciseSpec): void {
  if (registry.has(spec.id)) throw new Error(`이미 등록된 운동 설정: ${spec.id}`);
  registry.set(spec.id, spec);
}

/** 도구를 주고 그 도구에 byEquipment가 있으면 거르고 이름을 바꾼 새 객체를 낸다. 등록된 원본은 안 바꾼다. */
export function specFor(exercise: string, equipment?: Equipment): ExerciseSpec | null {
  const spec = registry.get(exercise) ?? null;
  const diff = spec && equipment ? spec.byEquipment?.[equipment] : undefined;
  if (!spec || !diff) return spec;
  const keep = diff.checks ? new Set(diff.checks) : null;
  const labels = diff.labels ?? {};
  return {
    ...spec,
    checks: spec.checks
      .filter((c) => !keep || keep.has(c.id))
      .map((c) => (c.id in labels ? ({ ...c, label: labels[c.id]! } as CheckSpec) : c)),
    views: spec.views.map((v) => ({ ...v, checks: keep ? v.checks.filter((id) => keep.has(id)) : [...v.checks] })),
  };
}

export function listSpecs(): ExerciseSpec[] {
  return [...registry.values()];
}

/** 테스트 전용. index.ts에는 내보내지 않는다. */
export function __resetSpecsForTest(): void {
  registry.clear();
}
