import { SQUAT_RULES, computeSquatRepMetrics, repMsOf } from '../squatRules';
import type { ExerciseSpec } from '../spec';

/**
 * 스쿼트 설정. 맨몸과 바벨은 같은 설정이다(무게 유무로 구분).
 * 값은 기존 computeSquatRepMetrics 결과를 그대로 옮기고, 기준값은 SQUAT_RULES를 쓴다.
 * 무릎 모임(kneeIn)은 측면 고정으로 껐으므로 항목에 넣지 않는다.
 */
export const SQUAT_SPEC: ExerciseSpec = {
  id: 'squat',
  label: '스쿼트',
  equipment: 'barbell',
  unilateral: false,
  views: [{ view: 'side', checks: ['depth', 'heel', 'descent', 'trunkTibia'] }],
  defaultView: 'side',
  signal: { joints: ['hip', 'knee', 'ankle'], restSide: 'high' },
  checks: [
    {
      id: 'depth',
      label: '덜 앉음',
      tier: 'judge',
      source: 'calibrated',
      kind: 'custom',
      op: 'gt',
      threshold: SQUAT_RULES.shallowKneeDeg3d,
      aggregate: 'perRep',
    },
    {
      id: 'heel',
      label: '뒤꿈치 들림',
      tier: 'judge',
      source: 'calibrated',
      kind: 'custom',
      op: 'gte',
      threshold: SQUAT_RULES.heelRise,
      aggregate: 'perRep',
    },
    {
      // id는 코치 학습과 옛 기록에 맞춰 'descent'로 둔다. 값은 반복 시간(내림+올림)이다(2026-12-23)
      id: 'descent',
      label: '빠른 반복',
      tier: 'guide',
      source: 'paper',
      kind: 'custom',
      op: 'lt',
      threshold: SQUAT_RULES.fastRepMs,
      aggregate: 'setMean',
    },
    {
      id: 'trunkTibia',
      label: '스쿼트 유형',
      tier: 'info',
      source: 'paper',
      kind: 'custom',
      op: null,
      threshold: null,
      aggregate: 'setMedian',
    },
  ],
  computeCustom(frames, reps) {
    const ms = computeSquatRepMetrics(frames, reps);
    return {
      // 2D로 skipped인 반복도 3D 최저점이 있으면 값을 낸다(기존 shallow 메모와 같다)
      depth: ms.map((m) => m.depth3d ?? null),
      heel: ms.map((m) => (m.skipped ? null : m.heelRise)),
      descent: ms.map((m) => repMsOf(m)[0] ?? null),
      trunkTibia: ms.map((m) => (m.skipped ? null : (m.trunkTibiaDeg ?? null))),
    };
  },
};
