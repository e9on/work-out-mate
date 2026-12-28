import { nearSide } from '../geometry';
import type { ExerciseSpec, Joint } from '../spec';
import { bothSidesAngleAt } from './common';
import { FATIGUE_CHECK } from './checks';

const ELBOW: [Joint, Joint, Joint] = ['shoulder', 'elbow', 'wrist'];
const KNEE: [Joint, Joint, Joint] = ['hip', 'knee', 'ankle'];
const BODY: [Joint, Joint, Joint] = ['shoulder', 'hip', 'ankle'];
const BODY_TO_KNEE: [Joint, Joint, Joint] = ['shoulder', 'hip', 'knee'];
/**
 * 바닥 창 무릎 각도가 이보다 작으면 무릎을 댄 푸시업으로 보고 몸 일직선을 어깨–엉덩이–무릎으로 잰다.
 * 무릎을 대면 정강이가 바닥에 닿거나 들려 발목이 몸 직선 위에 없기 때문이다.
 * 2026-12-17 무릎 푸시업(Heavy): 무릎 대고 한 반복은 70~82°, 일반 푸시업 자세는 160° 넘음. 그 사이 130으로 잡음(임시)
 */
const KNEELING_MAX_DEG = 130;

/**
 * 푸시업 설정(맨몸, 측면 하나). 쉬는 자세는 팔을 편 위쪽이라 top = 위, bottom = 가장 내려간 곳이다.
 * 값은 종합 보고서의 문턱값을 쓰고, 보고서에 수치가 없는 것은 provisional이다.
 */
export const PUSHUP_SPEC: ExerciseSpec = {
  id: 'pushup',
  label: '푸시업',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: ['depth', 'chestFloor', 'lockout', 'bodyLine', 'descent', 'knees', 'fatigue'] }],
  defaultView: 'side',
  signal: { joints: ELBOW, restSide: 'high' },
  checks: [
    { id: 'depth', label: '덜 내려감', tier: 'judge', source: 'paper', kind: 'angle', joints: ELBOW, at: 'bottom', op: 'gt', threshold: 100 },
    {
      id: 'chestFloor',
      label: '가슴과 바닥 거리',
      tier: 'guide',
      source: 'provisional',
      kind: 'contact',
      point: 'shoulder',
      ref: 'floorProne',
      scale: 'upperArm',
      at: 'bottom',
      op: 'gt',
      // 데이터셋 검토(2026-12-04): 0.8은 좋은 자세 영상의 55%를 걸어 1.0으로 완화
      // 운동 뒤 분석을 MediaPipe Heavy로 바꾼 뒤(2026-12-28): Heavy 값이 RTMPose보다 0.1~0.17 크게 나와
      // 눈으로 문제 없는 무릎 푸시업 20회 중 6회를 걸었다(최대 1.12). 1.15로 올려 헛경보를 없앤다(문제 있는 예가 없어 임시)
      threshold: 1.15,
    },
    // 데이터셋 검토(2026-12-04): 160은 좋은 자세 영상의 30%를 걸어 150으로 완화
    { id: 'lockout', label: '덜 폄', tier: 'guide', source: 'provisional', kind: 'angle', joints: ELBOW, at: 'top', op: 'lt', threshold: 150 },
    // 각도 기준(2026-12-04 전환): |180 − 어깨–엉덩이–발목 각도|(도). 15는 기존 몸통 15% 기준을 대략 옮긴 출발점이며 데이터셋으로 다시 맞춘다
    // 데이터셋 검토(Ruling 5): 15 → 12로 나쁜 자세 검출 44→60%, 좋은 자세 오경보 5→7%(임시)
    { id: 'bodyLine', label: '몸 일직선', tier: 'guide', source: 'provisional', kind: 'custom', op: 'gt', threshold: 12, aggregate: 'perRep' },
    {
      id: 'descent',
      label: '빠른 내림',
      tier: 'guide',
      source: 'provisional',
      kind: 'tempo',
      joints: ELBOW,
      phase: 'descent',
      startDropDeg: 15,
      op: 'lt',
      // 데이터셋 검토(2026-12-04): 1000ms는 좋은 자세 영상의 75%를 걸고 tempo가 15° 벗어난 뒤부터 재서 짧게 나오므로 500으로 완화
      thresholdMs: 500,
      aggregate: 'perRep',
    },
    { id: 'knees', label: '무릎 대고 함', tier: 'info', source: 'provisional', kind: 'custom', op: null, threshold: null, aggregate: 'setMedian' },
    FATIGUE_CHECK,
  ],
  // 인클라인 푸시업(손을 높은 곳에 짚음): 바닥 기준 항목(chestFloor, knees)을 빼고, depth는 인클라인에서 확인한
  // 연구가 없고 받침대가 손을 가릴 수 있어 안내로 낮춘다(기준값은 같음, source는 provisional이 된다)
  byVariant: {
    incline: { checks: ['depth', 'lockout', 'bodyLine', 'descent', 'fatigue'], tiers: { depth: 'guide' } },
  },
  computeCustom(frames, reps) {
    // 쪽은 엔진이 항목 관절로 정하는 것과 같은 기준으로 맞춘다
    const side = nearSide(frames, ['shoulder', 'elbow', 'wrist', 'hip', 'ankle']);
    const kneeSide = nearSide(frames, KNEE);
    return {
      // 바닥 창 어깨–엉덩이–발목 각도(가까운 쪽)가 180도에서 벗어난 정도(도). 처짐·솟음 모두 양수.
      // 무릎을 댔으면(무릎 각도 < KNEELING_MAX_DEG) 어깨–엉덩이–무릎으로 잰다. 무릎이 안 보이면 지금처럼 발목으로 잰다
      bodyLine: reps.map((r) => {
        const k = bothSidesAngleAt(frames, KNEE, r.bottomT);
        const knee = kneeSide === 0 ? k.left : k.right;
        const kneeling = knee !== null && knee < KNEELING_MAX_DEG;
        const b = bothSidesAngleAt(frames, kneeling ? BODY_TO_KNEE : BODY, r.bottomT);
        const a = side === 0 ? b.left : b.right;
        return a === null ? null : Math.abs(180 - a);
      }),
      // 바닥 창 무릎 각도(가까운 쪽 엉덩이–무릎–발목)
      knees: reps.map((r) => {
        const b = bothSidesAngleAt(frames, KNEE, r.bottomT);
        return kneeSide === 0 ? b.left : b.right;
      }),
    };
  },
};
