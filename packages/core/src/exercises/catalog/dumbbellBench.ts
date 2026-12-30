// 운동 카탈로그 항목: dumbbellBench
import { CALIBRATE, COMMON, IDLE_END_MS, lyingReady, pressLift } from '../signals';
import { DUMBBELL_BENCH_SPEC } from '../../form/specs/dumbbellBench';
import { FATIGUE_ADVICE } from './shared';
import { defineExercise, type ExerciseDef } from './types';

export const DUMBBELL_BENCH = defineExercise({
  id: 'dumbbellBench',
  label: '덤벨 벤치프레스',
  plainName: '벤치프레스',
  category: 'chest',
  labelByEquipment: { barbell: '바벨 벤치프레스' },
  equipment: ['dumbbell', 'barbell'],
  safety: { note: '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.', onlyEquipment: 'barbell' },
  coachV2: true,
  guide: {
    setup: [
      { text: '머리와 어깨, 엉덩이를 벤치에 붙이고 두 발은 바닥에 평평하게 두시길 바랍니다.', checks: [], refs: ['bartolomei2024', 'solstad2020', 'chaves2020'] },
      { text: '날개뼈를 뒤로 모으고 등을 살짝 아치 지은 채 시작하시길 바랍니다.', checks: [], refs: ['noteboom2024'] },
    ],
    movement: [
      { text: '덤벨이나 바가 가슴 높이에 올 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['chaves2020', 'bartolomei2024', 'androulakiskorakakis2023'] },
      { text: '내릴 때는 2초쯤 걸려 천천히 내리시길 바랍니다.', checks: ['descent'], refs: ['bartolomei2024', 'chaves2020', 'androulakiskorakakis2023'] },
      { text: '맨 위에서는 팔꿈치를 끝까지 펴 무게가 어깨 바로 위에 오게 하시길 바랍니다.', checks: ['lockout'], refs: ['luczak2013', 'chaves2020'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022', 'chaves2020'], only: { equipment: ['dumbbell'] } },
    ],
    mistakes: [
      { text: '가슴 높이에서 덤벨을 튕겨 올리지 않으시길 바랍니다.', checks: ['bounce'], refs: ['solstad2020', 'androulakiskorakakis2023'], only: { equipment: ['dumbbell'] } },
      { text: '바를 어깨너비의 1.5배보다 넓게 잡으면 어깨 관절에 걸리는 힘이 커지므로 너무 넓게 잡지 않으시길 바랍니다.', checks: [], refs: ['noteboom2024'], only: { equipment: ['barbell'] } },
    ],
  },
  muscles: {
    primary: [
      { name: '가슴', refs: ['saeterbakken2021', 'kikuchi2017'] },
      { name: '어깨 앞쪽', refs: ['saeterbakken2021'] },
      { name: '팔 뒤쪽', refs: ['saeterbakken2021', 'kikuchi2017'] },
    ],
    synergist: [{ name: '어깨 옆쪽', refs: ['saeterbakken2021'] }],
  },
  advice: {
    byCheck: {
      depth: '팔꿈치가 직각보다 더 굽을 때까지 덤벨을 내리시길 바랍니다.',
      bounce: '내린 자리에서 반동 없이 밀어 올리시길 바랍니다.',
      descent: '1초 이상 걸려 덤벨을 천천히 내리시길 바랍니다.',
      lockout: '밀어 올릴 때 팔을 끝까지 펴시길 바랍니다.',
      symmetry: '양팔 높이를 맞춰 같은 속도로 움직이시길 바랍니다.',
      fatigue: FATIGUE_ADVICE,
    },
    byEquipment: {
      barbell: {
        depth: '팔꿈치가 직각보다 더 굽을 때까지 바를 내리시길 바랍니다.',
        descent: '1초 이상 걸려 바를 천천히 내리시길 바랍니다.',
      },
    },
  },
  spec: DUMBBELL_BENCH_SPEC,
  coach: {
    vocab: ['벤치프레스', '앉'],
    evidence: {
      byCheck: {
        depth: { text: '근육 크기를 잰 연구는 모두 무게를 가슴 깊이까지 내려 가슴 근육이 늘어난 자세를 지났습니다', source: 'Ogasawara 2012, Chaves 2020' },
        bounce: { text: '내림을 통제하고 아래에서 튕기지 않는 방식이 권장됩니다', source: 'Androulakis Korakakis 2023' },
        descent: { text: '내림을 통제하고 아래에서 튕기지 않는 방식이 권장됩니다', source: 'Androulakis Korakakis 2023' },
      },
    },
    itemActions: {
      bounce: { action: '맨 아래에서 튕기지 않고 밀어 올리', terms: ['튕기'] },
    },
    weightRanges: {
      dumbbell: { min: 12, max: 80, step: 4 },
      barbell: { min: 30, max: 120, step: 2.5 },
    },
  },
  // 12/17 바벨 벤치: 폰이 바 끝 쪽 낮은 곳에 있으면 원판이 가까운 팔을 가려 관절을 놓쳤다(원판은 팔보다 카메라 쪽에 있다)
  camera: { lying: true, benchMap: true, extraCheck: '원판이나 덤벨이 가까운 팔을 가리지 않게 휴대폰을 벤치보다 높이 두어 조금 내려다보게 하시길 바랍니다.' },
  tracker: {
    id: 'dumbbellBench', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    // 신호는 팔 뻗음(pressLift, 다 편 팔 약 100). 2026-12-17·12-30 촬영: 맨 위 98~100(비스듬한 12/17 3-1은 70~77), 바닥 -90~+13(3-1은 45~50).
    // minReturn: 맨 위 가까이 돌아와야 1회로 센다(밀어 올린 맨 위에서 셈). 바닥에서 조금 올렸다 다시 내린 것은 세지 않는다.
    // pauseAfterMs 3000: 바닥에서 손목이 1.5초쯤 안 보여도(덤벨에 가림) 그 반복을 버리지 않는다.
    // 영상으로 센 7세트 중 6세트가 같다. 12/17 3-1(비스듬히 찍은 바벨, 폭 25)만 10회를 8회로 센다.
    signal: pressLift, ready: lyingReady,
    adaptive: { restSide: 'high', depth: 30, rebound: 20, startDrop: 8, minReturn: 15, defaultBaseline: 95, minBaseline: 60, ...CALIBRATE, ...COMMON, pauseAfterMs: 3000 },
  } as const satisfies ExerciseDef,
});
