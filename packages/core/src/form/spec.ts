import type { RepTiming } from '../session/model';
import type { KpFrame } from './halpe';
import type { Variant } from '../exercises/variant';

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

/**
 * 도구·방식별 차이. checks는 남길 항목 id, labels는 항목 이름 바꾸기, tiers는 항목 강도 바꾸기.
 * views를 주면 촬영 각도 목록을 그것으로 바꾼 뒤 checks로 거른다. defaultView는 기본 촬영 각도를 바꾼다.
 */
export type SpecDiff = {
  checks?: string[];
  labels?: Record<string, string>;
  tiers?: Record<string, Tier>;
  views?: { view: View; checks: string[] }[];
  defaultView?: View;
};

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
  /**
   * 방식별 차이(byEquipment와 같은 모양). tiers는 항목 강도 바꾸기이고, 바꾼 항목의 source는 'provisional'이 된다
   * (그 방식에서 기준값을 확인한 연구가 없으므로). specFor(exercise, equipment, variant)가 도구 거르기 뒤에 적용한다.
   */
  byVariant?: Partial<Record<Variant, SpecDiff>>;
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
  const diffs: [string, SpecDiff | undefined][] = [
    ...Object.entries(spec.byEquipment ?? {}).map(([k, d]): [string, SpecDiff | undefined] => [`도구 ${k}`, d]),
    ...Object.entries(spec.byVariant ?? {}).map(([k, d]): [string, SpecDiff | undefined] => [`방식 ${k}`, d]),
  ];
  for (const [who, diff] of diffs) {
    for (const id of diff?.checks ?? []) {
      if (!ids.has(id)) problems.push(`${who}의 checks가 없는 항목을 가리킴: ${id}`);
    }
    for (const id of Object.keys(diff?.labels ?? {})) {
      if (!ids.has(id)) problems.push(`${who}의 labels가 없는 항목을 가리킴: ${id}`);
    }
    for (const id of Object.keys(diff?.tiers ?? {})) {
      if (!ids.has(id)) problems.push(`${who}의 tiers가 없는 항목을 가리킴: ${id}`);
    }
    for (const v of diff?.views ?? []) {
      for (const id of v.checks) {
        if (!ids.has(id)) problems.push(`${who}의 views(${v.view})가 없는 항목을 가리킴: ${id}`);
      }
    }
    if (diff?.defaultView && !(diff.views ?? spec.views).some((v) => v.view === diff.defaultView)) {
      problems.push(`${who}의 defaultView가 views에 없음: ${diff.defaultView}`);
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

/** 차이 하나를 적용한 새 객체. tier를 바꾼 항목은 source를 'provisional'로 둔다. */
function applyDiff(spec: ExerciseSpec, diff: SpecDiff): ExerciseSpec {
  const keep = diff.checks ? new Set(diff.checks) : null;
  const labels = diff.labels ?? {};
  const tiers = diff.tiers ?? {};
  return {
    ...spec,
    checks: spec.checks
      .filter((c) => !keep || keep.has(c.id))
      .map((c) => {
        let out = c;
        if (c.id in labels) out = { ...out, label: labels[c.id]! } as CheckSpec;
        if (c.id in tiers) out = { ...out, tier: tiers[c.id]!, source: 'provisional' } as CheckSpec;
        return out;
      }),
    views: (diff.views ?? spec.views).map((v) => ({ ...v, checks: keep ? v.checks.filter((id) => keep.has(id)) : [...v.checks] })),
    defaultView: diff.defaultView ?? spec.defaultView,
  };
}

/**
 * 도구를 주고 그 도구에 byEquipment가 있으면 거르고 이름을 바꾼다. 그 뒤 방식을 주고 byVariant가 있으면 같은 식으로
 * 거르고 이름·강도를 바꾼다. 바뀌는 것이 있으면 새 객체를 내고, 등록된 원본은 안 바꾼다.
 */
export function specFor(exercise: string, equipment?: Equipment, variant?: Variant): ExerciseSpec | null {
  const spec = registry.get(exercise) ?? null;
  if (!spec) return null;
  const eqDiff = equipment ? spec.byEquipment?.[equipment] : undefined;
  const varDiff = variant ? spec.byVariant?.[variant] : undefined;
  let out = spec;
  if (eqDiff) out = applyDiff(out, eqDiff);
  if (varDiff) out = applyDiff(out, varDiff);
  return out;
}

export function listSpecs(): ExerciseSpec[] {
  return [...registry.values()];
}

/** 테스트 전용. index.ts에는 내보내지 않는다. */
export function __resetSpecsForTest(): void {
  registry.clear();
}
