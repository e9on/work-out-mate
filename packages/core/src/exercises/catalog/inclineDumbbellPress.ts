// 운동 카탈로그 항목: inclineDumbbellPress
import { CALIBRATE, COMMON, IDLE_END_MS, L_RAISE, R_RAISE, betterSideAngle, notUprightReady } from '../signals';
import { INCLINE_DUMBBELL_PRESS_SPEC } from '../../form/specs/inclineDumbbellPress';
import { defineExercise, type ExerciseDef } from './types';

// 인버티드 로우는 비스듬히 누워, 인클라인 덤벨 프레스는 기운 벤치에 기대어 하므로 서 있지만 않으면 준비 자세(측면이라 잘 보이는 쪽 팔)
export const INCLINE_DUMBBELL_PRESS = defineExercise({
  id: 'inclineDumbbellPress',
  label: '인클라인 덤벨 프레스',
  plainName: '인클라인 덤벨 프레스',
  category: 'chest',
  equipment: ['dumbbell'],
  guide: {
    setup: [
      { text: '벤치 등받이를 약 45도로 세우시길 바랍니다.', checks: [], refs: ['chaves2020', 'luczak2013'] },
      { text: '두 발은 바닥에 평평하게 두시길 바랍니다.', checks: [], refs: ['chaves2020'] },
    ],
    movement: [
      { text: '덤벨이 가슴 높이에 올 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['chaves2020', 'androulakiskorakakis2023'] },
      { text: '내릴 때는 2초쯤 걸려 천천히 내리시길 바랍니다.', checks: ['descent'], refs: ['chaves2020'] },
      { text: '맨 위에서는 팔꿈치를 끝까지 펴 덤벨을 어깨 바로 위에 두시길 바랍니다.', checks: ['lockout'], refs: ['luczak2013', 'chaves2020'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022', 'chaves2020'] },
    ],
    mistakes: [
      { text: '등받이를 거의 세워 앉으면 가슴보다 어깨 앞쪽 근육이 더 쓰이므로 너무 높이 세우지 않으시길 바랍니다.', checks: [], refs: ['luczak2013'] },
    ],
  },
  muscles: {
    primary: [
      { name: '가슴 위쪽', refs: ['luczak2013', 'chaves2020'] },
      { name: '어깨 앞쪽', refs: ['luczak2013'] },
    ],
    synergist: [
      { name: '가슴 아래쪽', refs: ['luczak2013'] },
      { name: '승모근 윗부분', refs: ['luczak2013'] },
    ],
  },
  camera: { extraCheck: '휴대폰을 벤치에서 멀리 두어 팔을 다 폈을 때 덤벨까지 화면에 들어오게 하시길 바랍니다.' },
  spec: INCLINE_DUMBBELL_PRESS_SPEC,
  coach: {
    // 기운 벤치에 앉아 등을 기댄다. '인클라인'만 두면 인클라인 푸시업 이름과 겹치므로 '인클라인 덤벨'로 둔다
    vocab: ['인클라인 덤벨', '앉'],
    evidence: {
      byCheck: {
        // 근거 연구는 레일에 고정된 기계(스미스 머신)로 했다: 덤벨로 옮긴 것은 판단이라는 단서를 문장에 남긴다
        depth: { text: '레일에 고정된 기계로 한 예비 연구에서 기운 벤치에서 가슴까지 내렸다가 끝까지 미는 훈련이 평평한 벤치보다 위쪽 가슴을 더 두껍게 키웠으며, 덤벨로도 같다고 보는 것은 판단입니다', source: 'Chaves 2020(스미스 머신 인클라인, 운동 안 하던 사람, 덤벨로 옮긴 것은 판단)' },
        lockout: { text: '맨 위에서는 팔꿈치를 끝까지 펴는 것이 기준이며, 연구에서도 팔꿈치를 끝까지 폈습니다', source: 'Chaves 2020(끝까지 폄)' },
      },
    },
    weightRanges: { dumbbell: { min: 12, max: 72, step: 4 } },
  },
  tracker: {
    id: 'inclineDumbbellPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_RAISE, R_RAISE), ready: notUprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤. 값은 덤벨 벤치프레스와 같다.
    // 신호는 몸통 대비 팔 들림 각도(엉덩이-어깨-팔꿈치, 잘 보이는 쪽, 맨 위 약 160°, 바닥 약 50~70°).
    // 처음엔 팔꿈치 각도였으나 실제 세트(2026-12-21)에서 덤벨 옆 손목 점이 튀어 각도가 147°→18°→127°로 바뀌었고,
    // 실제 4회 중 가짜를 세고 진짜를 놓쳤다. 같은 영상을 이 신호로 다시 돌리면 4회를 정확히 센다(손목을 안 쓴다)
    adaptive: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
