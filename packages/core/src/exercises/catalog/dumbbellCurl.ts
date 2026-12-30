// 운동 카탈로그 항목: dumbbellCurl
import { CALIBRATE, COMMON, IDLE_END_MS, MIN_VISIBILITY, imageAngleOf, uprightReady } from '../signals';
import { LM, type PoseFrame } from '../../types';
import { visibleEnough } from '../../pose/signal';
import { DUMBBELL_CURL_SPEC } from '../../form/specs/curl';
import { EVIDENCE } from '../../coach/evidenceText';
import { defineExercise, type ExerciseDef } from './types';

const L_CURL_ARM = [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST] as const;
const R_CURL_ARM = [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST] as const;

/**
 * 컬 반복 신호: 보이는 두 팔 중 더 굽힌 팔의 사진 위 2D 팔꿈치 각도.
 * 2026-12-30 정면 촬영(일반 방식으로 골라 놓고 양팔을 번갈아 6회)에서 두 팔 visibility가 둘 다 0.98 안팎이라
 * '더 잘 보이는 팔'(armAngle)이 프레임마다 좌우를 오가며 왼팔 반복 둘을 놓쳤다. 더 굽힌 팔을 쓰면 번갈아 해도 팔마다 잡히고,
 * 양팔을 같이 들 때·한 팔만 들 때도 움직이는 팔을 본다.
 * world 각도는 정면에서 아래팔이 카메라 쪽으로 오는 깊이를 좁게 읽어 내린 팔 ~145°·든 팔 ~92°였고(한쪽 팔이 내려가기 전에
 * 다른 팔이 올라가 두 팔 최솟값이 복귀선을 못 넘음), 2D는 내린 팔 160~179°·든 팔 20~60°로 영상과 맞아 2D를 쓴다.
 */
export function moreBentArmImageAngle(f: PoseFrame): number | null {
  const l = visibleEnough(f, L_CURL_ARM, MIN_VISIBILITY) ? imageAngleOf(f, L_CURL_ARM) : null;
  const r = visibleEnough(f, R_CURL_ARM, MIN_VISIBILITY) ? imageAngleOf(f, R_CURL_ARM) : null;
  return l === null ? r : r === null ? l : Math.min(l, r);
}

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const DUMBBELL_CURL = defineExercise({
  id: 'dumbbellCurl',
  label: '덤벨 컬',
  plainName: '컬',
  category: 'arms',
  labelByEquipment: { barbell: '바벨 컬' },
  equipment: ['dumbbell', 'barbell'],
  unilateralWith: ['dumbbell'],
  coachV2: true,
  variants: [{ id: 'standard' }, { id: 'alternating', label: '얼터네이트 덤벨 컬' }],
  guide: {
    setup: [
      { text: '발을 어깨너비나 엉덩이 너비로 벌리고 무릎을 살짝 굽혀 서는 것이 기준입니다.', checks: [], refs: ['augustin2025'] },
      { text: '팔을 몸통 옆에 내리고 손바닥이 앞을 향하게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['augustin2025'], only: { equipment: ['dumbbell'], variant: ['standard'] } },
      { text: '바벨은 손바닥이 앞을 향하게 쥐고 그 손 방향을 끝까지 유지하는 것이 기준입니다.', checks: [], refs: ['marcolin2018'], only: { equipment: ['barbell'] } },
      { text: '번갈아 할 때는 엄지가 앞을 향한 채 시작해 팔꿈치가 직각 근처를 지날 때 손바닥이 위를 향하게 돌리는 방식이 연구에서 쓰였습니다.', checks: [], refs: ['marcolin2018'], only: { equipment: ['dumbbell'], variant: ['alternating'] } },
    ],
    movement: [
      { text: '팔꿈치가 펴진 쪽 구간까지 내려야 팔꿈치 쪽 위팔 근육이 더 컸으므로 아래에서 팔꿈치를 거의 끝까지 펴시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023', 'augustin2025'] },
      { text: '위에서는 팔꿈치를 끝까지 굽히는 것이 기준입니다.', checks: ['topFlexion'], refs: ['augustin2025'] },
      { text: '위팔은 몸통 옆에 둔 채 팔꿈치만 움직이는 것이 기준입니다.', checks: ['upperArmDrift'], refs: ['coratella2023', 'augustin2025'], only: { variant: ['standard'] } },
      { text: '내릴 때는 약 2초에 걸쳐 천천히 내리는 것이 기준입니다.', checks: ['descent'], refs: ['augustin2025', 'coratella2023', 'wolf2025'] },
    ],
    mistakes: [
      { text: '반동을 쓰면 힘이 팔 대신 다른 부위로 나뉘어 실릴 수 있으므로 몸통을 뒤로 젖히거나 무릎을 펴며 들어 올리지 않으시길 바랍니다.', checks: ['torsoSwing'], refs: ['augustin2025', 'coratella2023', 'marcolin2018'] },
      { text: '어깨를 으쓱하거나 목을 젖히는 것은 바른 자세 기준에서 벗어나므로 하지 않으시길 바랍니다.', checks: [], refs: ['augustin2025', 'coratella2023'] },
      { text: '팔꿈치를 굽힌 쪽 절반만 반복하면 펴진 쪽 구간을 반복할 때보다 근육이 덜 컸으므로 위쪽에서만 짧게 반복하지 않으시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023'] },
    ],
  },
  muscles: {
    primary: [{ name: '팔 앞쪽', refs: ['parpa2025', 'augustin2025'] }],
    synergist: [{ name: '아래팔', refs: ['uysal2026', 'coratella2023'] }],
  },
  unilateralVoice: { limb: '팔' },
  spec: DUMBBELL_CURL_SPEC,
  coach: {
    vocab: ['덤벨 컬', '앉'],
    evidence: {
      byCheck: {
        bottomExtension: { text: EVIDENCE.curl_rom, source: 'Sato 2021, Pedrosa 2023' },
        // C2: "차이를 만들지 않았습니다"로 끝나면 "위팔을 고정하라"는 결론을 깎으므로 기본 자세를 뒤에 잇는다(반동은 공통 문장 COMMON_BY_CHECK).
        upperArmDrift: { text: '위팔 각도는 이두 두께 성장에 차이를 만들지 않았지만, 위팔을 고정하고 팔꿈치만 움직이는 것을 기본 자세로 합니다', source: 'Attarieh 2025, Larsen 2026(뒤 절은 판정 기준 문서의 기본 자세)' },
      },
    },
    weightRanges: {
      dumbbell: { min: 8, max: 32, step: 4 }, // T4 수정 1회차: 한 손 4~16kg(얼터네이트도 같다)
      barbell: { min: 10, max: 50, step: 2.5 },
    },
  },
  tracker: {
    id: 'dumbbellCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: moreBentArmImageAngle, ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 컬: 팔꿈치 ~170° → ~50°
    adaptive: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
