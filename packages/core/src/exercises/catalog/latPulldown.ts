// 운동 카탈로그 항목: latPulldown
import { COMMON, IDLE_END_MS, MIN_VISIBILITY, armImageAngle, sideReachHolding } from '../signals';
import { visibleEnough } from '../../pose/signal';
import { DEFAULT_IMAGE_ASPECT, LM, type PoseFrame } from '../../types';
import { LAT_PULLDOWN_SPEC } from '../../form/specs/latPulldown';
import { defineExercise, type ExerciseDef } from './types';

/**
 * 일어선 것으로 보는 문턱: 엉덩이가 무릎보다 위로 올라간 높이(사진 위 세로)가 몸통 길이(어깨→엉덩이)의 이 비율(%)을 넘음.
 * 2026-12-30 랫풀다운 두 세트(옆에서 촬영): 앉아서 당기는 동안 -18~+20%(허벅지가 거의 가로),
 * 손잡이를 잡은 채 일어선 동안 34~83%(세트 끝에 일어나며 팔이 굽는 순간 56~71%). 문턱을 둘 사이 45%로 둔다.
 */
export const STANDING_HIP_RISE_PCT = 45;

const L_SEAT = [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE] as const;
const R_SEAT = [LM.R_SHOULDER, LM.R_HIP, LM.R_KNEE] as const;

/** 앉은 기구에서 일어섰는지. 어깨·엉덩이·무릎이 더 잘 보이는 쪽을 보고, 그쪽이 안 보이면 null(모름). */
export function standingUp(f: PoseFrame): boolean | null {
  const vis = (t: readonly number[]) => t.reduce((s, i) => s + (f.image[i]?.visibility ?? 0), 0);
  const side = vis(R_SEAT) > vis(L_SEAT) ? R_SEAT : L_SEAT;
  if (!visibleEnough(f, side, MIN_VISIBILITY)) return null;
  const [s, h, k] = [f.image[side[0]]!, f.image[side[1]]!, f.image[side[2]]!];
  const ax = f.aspect ?? DEFAULT_IMAGE_ASPECT;
  const torso = Math.hypot((s.x - h.x) * ax, s.y - h.y);
  if (!(torso > 0)) return null;
  return ((k.y - h.y) / torso) * 100 > STANDING_HIP_RISE_PCT;
}

/**
 * 랫풀다운 반복 신호: 사진 위 2D 팔꿈치 각도. 일어선 동안은 null(세지 않음).
 * 2026-12-30 촬영에서 세트를 마치고 손잡이를 잡은 채 일어서면 어깨가 손잡이 쪽으로 올라가 팔꿈치가 굽어(2D 44~53°)
 * 당긴 것처럼 보여 두 세트 모두 1회를 더 셌다. 진짜 반복은 어깨·엉덩이가 그대로이고 손목이 내려오지만,
 * 일어설 때는 손목이 그대로이고 엉덩이가 무릎 위로 크게 올라간다.
 * 엉덩이·무릎이 안 보이면(패드에 가려짐 등) 예전처럼 팔 각도만 본다.
 */
export function seatedArmImageAngle(f: PoseFrame): number | null {
  return standingUp(f) === true ? null : armImageAngle(f);
}

// 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
export const LAT_PULLDOWN = defineExercise({
  id: 'latPulldown',
  label: '랫풀다운',
  plainName: '랫풀다운',
  category: 'back',
  equipment: ['cable'],
  coachV2: true,
  guide: {
    setup: [
      { text: '허벅지를 패드 밑에 고정해 엉덩이가 의자에서 뜨지 않게 하시길 바랍니다.', checks: [], refs: ['padovan2024'] },
      { text: '손 간격과 잡는 방향은 손목과 어깨가 편한 것으로 고르시길 바랍니다.', checks: [], refs: ['buonsenso2025', 'difonza2026'] },
    ],
    movement: [
      { text: '바를 머리 앞으로 지나 가슴 가운데까지 당기시길 바랍니다.', checks: ['behindNeck'], refs: ['padovan2024', 'difonza2026'] },
      { text: '올라갈 때는 팔꿈치가 다 펴질 때까지 바를 끝까지 올리시길 바랍니다.', checks: ['topExtension'], refs: ['padovan2024', 'wolf2025'] },
      { text: '몸통은 살짝만 뒤로 기울이고, 당기는 동안 그 기울기가 커지지 않게 하는 것이 기준입니다.', checks: ['torsoSwing'], refs: ['padovan2024'] },
      { text: '당기기와 놓기는 각각 약 2초에 걸쳐 하는 것이 기준입니다.', checks: [], refs: ['padovan2024', 'buonsenso2025'] },
    ],
    mistakes: [
      { text: '바를 목 뒤로 당기면 들 수 있는 무게가 줄고 당길 때 등 넓은 근육이 덜 쓰였습니다.', checks: ['behindNeck'], refs: ['padovan2024'] },
      { text: '어깨가 충분히 돌아가지 않는데 목 뒤로 당기면 목을 앞으로 숙이게 되므로 피하시길 바랍니다.', checks: ['behindNeck'], refs: ['padovan2024', 'difonza2026'] },
      { text: '몸통을 크게 뒤로 젖혀 당기면 등 넓은 근육은 더 쓰이지 않고 어깨 뒤쪽 근육이 더 쓰였습니다.', checks: [], refs: ['buonsenso2025'] },
    ],
  },
  muscles: {
    primary: [{ name: '등 넓은 근육', refs: ['buonsenso2025', 'lehman2004'] }],
    synergist: [
      { name: '등 가운데', refs: ['lehman2004'] },
      { name: '팔 앞쪽', refs: ['lehman2004', 'gentil2015'] },
    ],
  },
  spec: LAT_PULLDOWN_SPEC,
  coach: {
    vocab: ['랫풀다운', '앉'],
    evidence: {
      byCheck: {
        topExtension: { text: '위에서 팔꿈치를 다 펴 근육이 늘어난 자세를 지나는 것이 중요합니다', source: 'Wolf 2025' },
        behindNeck: { text: '바를 목 뒤로 당기면 들 수 있는 무게가 줄고 등 근육도 덜 쓰였으므로 가슴 쪽으로 당깁니다', source: 'Padovan 2024' },
      },
    },
    itemActions: {
      torsoSwing: { action: '몸통 반동 없이 당기', terms: ['반동'] },
      topExtension: { action: '위에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
      behindNeck: { action: '바를 가슴 쪽으로 당기', terms: ['가슴 쪽'] },
    },
    weightRanges: { cable: { min: 20, max: 90, step: 5 } },
  },
  tracker: {
    id: 'latPulldown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    // 시작 자세: 팔을 위로 뻗어 바를 잡음. 앉은 기구에 엉덩이가 가려져 몸통 판정(uprightReady)으로는 시작하지 못했다(2026-12-22)
    // 옆에서 찍으니 사진 위 2D 각도로 센다. world 각도로는 다 뻗은 팔도 138~148°라 시작 자세(150°)를 한 번도 못 잡았다(2026-12-30).
    // 2026-12-30 촬영 2D: 위로 뻗은 팔 163~178°, 가슴까지 당김 23~48°
    // 일어선 동안은 세지 않는다(seatedArmImageAngle 설명 참고)
    signal: seatedArmImageAngle, startPose: sideReachHolding,
    rep: { restSide: 'high', enter: 140, turn: 90, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
