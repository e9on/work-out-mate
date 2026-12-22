// 운동 카탈로그 항목: dumbbellFly
import { CALIBRATE, COMMON, IDLE_END_MS, L_FLY, R_FLY, lyingReady, meanVisible } from '../signals';
import { DUMBBELL_FLY_SPEC } from '../../form/specs/dumbbellFly';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const DUMBBELL_FLY = defineExercise({
  id: 'dumbbellFly',
  label: '덤벨 플라이',
  plainName: '덤벨 플라이',
  category: 'chest',
  equipment: ['dumbbell'],
  coachV2: true,
  guide: {
    setup: [
      { text: '머리와 어깨, 엉덩이를 벤치에 대고 누워 덤벨을 가슴 위로 곧게 든 채 시작하시길 바랍니다.', checks: [], refs: ['solstad2020', 'bergquist2018'] },
      { text: '팔꿈치는 살짝만 굽힌 채로 시작하시길 바랍니다.', checks: [], refs: ['bergquist2018', 'solstad2020'] },
    ],
    movement: [
      { text: '팔꿈치 각도를 처음 그대로 둔 채 팔을 양옆으로 둥글게 벌려 내리시길 바랍니다.', checks: ['elbowKeep'], refs: ['solstad2020', 'bergquist2018'] },
      { text: '위팔이 바닥과 나란해질 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['bergquist2018', 'androulakiskorakakis2023'] },
      { text: '가장 아래 구간에서 가슴 근육이 가장 많이 쓰이므로 그 구간을 튕기지 말고 천천히 지나시길 바랍니다.', checks: ['bounce'], refs: ['solstad2020', 'bergquist2018'] },
    ],
    mistakes: [
      { text: '팔꿈치를 점점 굽혀 벤치프레스처럼 밀어 올리지 않으시길 바랍니다.', checks: ['elbowKeep'], refs: ['solstad2020'] },
      { text: '맨 위에서는 가슴에 걸리는 힘이 크게 줄어드므로 그곳에서 오래 쉬지 않으시길 바랍니다.', checks: [], refs: ['solstad2020'] },
    ],
  },
  muscles: {
    primary: [
      { name: '가슴', refs: ['solstad2020', 'bergquist2018'] },
      { name: '어깨 앞쪽', refs: ['solstad2020', 'campos2020'] },
    ],
    synergist: [{ name: '팔 앞쪽', refs: ['solstad2020'] }],
  },
  spec: DUMBBELL_FLY_SPEC,
  coach: {
    vocab: ['플라이', '앉'],
    evidence: {
      byCheck: {
        elbowKeep: { text: '팔꿈치를 살짝 굽힌 각도로 고정하고 동작 내내 일정하게 두는 것이 기준입니다', source: 'Solstad 2020' },
        depth: { text: '위팔이 바닥과 평행해질 때까지 내려 아래 구간을 통제하는 것이 기준입니다', source: 'Bergquist 2018' },
        bounce: { text: '부하는 아래 구간에 몰리므로 아래에서 튕기지 않고 통제하는 것이 중요합니다', source: 'Solstad 2020, Bergquist 2018' },
      },
    },
    itemActions: {
      bounce: { action: '맨 아래에서 튕기지 않고 팔을 모으', terms: ['튕기'] },
      elbowKeep: { action: '팔꿈치 각도를 고정하', terms: ['팔꿈치 각도'] },
    },
    weightRanges: { dumbbell: { min: 8, max: 32, step: 4 } }, // T4 수정 1회차: 한 손 4~16kg
  },
  camera: { lying: true, benchMap: true },
  tracker: {
    id: 'dumbbellFly', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => meanVisible(f, L_FLY, R_FLY), ready: lyingReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 플라이: 반대쪽 어깨-어깨-팔꿈치 각도. 위에서 모은 ~90° → 벌린 ~165°
    adaptive: { restSide: 'low', depth: 45, rebound: 25, startDrop: 10, defaultBaseline: 90, minBaseline: 120, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
