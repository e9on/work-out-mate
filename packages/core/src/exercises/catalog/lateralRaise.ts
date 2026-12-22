// 운동 카탈로그 항목: lateralRaise
import { CALIBRATE, COMMON, IDLE_END_MS, L_RAISE, R_RAISE, meanVisible, uprightReady } from '../signals';
import { LATERAL_RAISE_SPEC } from '../../form/specs/lateralRaise';
import { EVIDENCE } from '../../coach/evidenceText';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const LATERAL_RAISE = defineExercise({
  id: 'lateralRaise',
  label: '사이드 레터럴 레이즈',
  plainName: '사이드 레터럴 레이즈',
  category: 'shoulders',
  equipment: ['dumbbell'],
  coachV2: true,
  guide: {
    setup: [
      { text: '엄지가 앞을 향하게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['coratella2020'] },
      { text: '팔꿈치는 거의 펴고 손목은 아래팔과 일직선으로 두는 것이 기준입니다.', checks: ['elbowBent'], refs: ['coratella2020', 'larsen2025_2'] },
      { text: '허리 반동이 섞이지 않도록 상체를 곧게 세운 채 하는 것이 기준입니다.', checks: [], refs: ['coratella2020'] },
    ],
    movement: [
      { text: '팔을 몸 옆으로 들어 위팔이 바닥과 수평이 될 때까지 올리시길 바랍니다.', checks: ['height'], refs: ['larsen2025_2', 'coratella2020'] },
      { text: '팔은 몸의 옆면을 따라 드는 것이 기준입니다.', checks: [], refs: ['larsen2025_2'] },
      { text: '들 때 어깨가 아프면 팔을 조금 앞쪽으로 비스듬히 들어도 됩니다.', checks: [], refs: ['larsen2025_2'] },
      { text: '맨 아래에서 잠깐 멈췄다가 다시 들어 올리는 것이 기준입니다.', checks: [], refs: ['larsen2025_2'] },
    ],
    mistakes: [
      { text: '엄지를 아래로 돌려 들면 날개뼈가 위로 들리며 어깨 윗부분 근육(승모근)이 더 많이 쓰입니다.', checks: ['shrug'], refs: ['coratella2020'] },
      { text: '팔꿈치를 크게 굽혀 들면 어깨 옆 근육이 덜 쓰이고 승모근이 더 많이 쓰입니다.', checks: ['elbowBent'], refs: ['coratella2020'] },
      { text: '팔을 몸 앞으로 들면 어깨 옆 근육보다 어깨 앞 근육과 가슴 윗부분이 주로 쓰입니다.', checks: [], refs: ['coratella2020'] },
    ],
  },
  muscles: {
    primary: [{ name: '어깨 옆쪽', refs: ['larsen2025_2', 'coratella2020', 'campos2020'] }],
    synergist: [
      { name: '어깨 뒤쪽', refs: ['coratella2020', 'campos2020'] },
      { name: '어깨 앞쪽', refs: ['coratella2020', 'campos2020'] },
    ],
  },
  spec: LATERAL_RAISE_SPEC,
  coach: {
    vocab: ['레터럴', '레이즈', '앉'],
    evidence: {
      byCheck: {
        height: { text: '팔을 옆으로 수평까지 올리는 방법으로 어깨 옆 근육 두께가 늘었습니다', source: 'Larsen 2025' },
        elbowBent: { text: '팔꿈치를 편 채 드는 것이 기준이며, 많이 굽히면 어깨 옆 근육이 덜 쓰였습니다', source: 'Larsen 2025, Coratella 2020' },
        shrug: { text: EVIDENCE.shrug, source: 'Coratella 2020(EVIDENCE.shrug)' },
      },
    },
    itemActions: {
      height: { action: '팔을 어깨 높이까지 올리', terms: ['어깨 높이'] },
      elbowBent: { action: '팔꿈치를 편 채 들어 올리', terms: ['팔꿈치를 편'] },
      shrug: { action: '어깨를 으쓱하지 않고 들어 올리', terms: ['으쓱'] },
    },
    weightRanges: { dumbbell: { min: 4, max: 20, step: 2 } }, // T4 수정 1회차: 한 손 2~10kg
  },
  tracker: {
    id: 'lateralRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => meanVisible(f, L_RAISE, R_RAISE), ready: uprightReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 레터럴 레이즈: 엉덩이-어깨-팔꿈치 각도. 내린 ~15° → 든 ~90°
    adaptive: { restSide: 'low', depth: 40, rebound: 25, startDrop: 10, defaultBaseline: 15, minBaseline: 40, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
