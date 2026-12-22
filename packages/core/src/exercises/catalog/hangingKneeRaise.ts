// 운동 카탈로그 항목: hangingKneeRaise
import { COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, sideHangHolding } from '../signals';
import { HANGING_KNEE_RAISE_SPEC } from '../../form/specs/hangingKneeRaise';
import { defineExercise, type ExerciseDef } from './types';

// 행잉 니 레이즈: 턱걸이처럼 시작 자세(매달림)를 잡으면 시작하는 고정 임계값 방식. 측면이라 한쪽 팔만 보고 매달림을 판단한다
export const HANGING_KNEE_RAISE = defineExercise({
  id: 'hangingKneeRaise',
  label: '행잉 니 레이즈',
  plainName: '행잉 니 레이즈',
  category: 'core',
  equipment: ['bodyweight'],
  safety: { note: '허리가 아프면 멈춰야 합니다. 무릎을 굽혀도 허리 부담은 줄지 않습니다.' },
  guide: {
    setup: [
      { text: '팔을 끝까지 편 채 철봉에 매달린 자세에서 시작하는 것이 기준입니다.', checks: [], refs: ['lockie2022'] },
    ],
    movement: [
      { text: '한 번 올린 뒤에는 몸과 팔을 다 편 매달림 자세로 돌아왔다가 다음 반복을 하는 것이 기준입니다.', checks: [], refs: ['lockie2022'] },
    ],
    mistakes: [
      { text: '내려올 때 몸이 시작 자세보다 뒤로 흔들려 넘어가지 않게 하시길 바랍니다.', checks: ['swing'], refs: ['lockie2022'] },
      { text: '다리를 철봉에 걸쳐 쉬지 않으시길 바랍니다.', checks: [], refs: ['lockie2022'] },
    ],
  },
  muscles: { primary: [], synergist: [] },
  muscleGap:
    '매달려 무릎을 드는 운동의 근육을 잰 논문을 찾지 못했다. 가진 논문은 체력 시험 기록만 봤고, 근육 이야기는 다른 논문을 옮긴 서론 문장뿐이다. 후보 논문(배 운동 근전도, 2006)은 원문에 접근할 권한이 없어 읽지 못했다.',
  spec: HANGING_KNEE_RAISE_SPEC,
  coach: {
    // 철봉에 매달려 한다(턱걸이·매달리기 말 '매달'·'철봉'을 같이 쓴다). '레이즈'는 레터럴·카프 레이즈와 같이 쓴다
    vocab: ['행잉', '레이즈', '매달', '철봉'],
    evidence: {
      byCheck: {
        raiseHeight: { text: '무릎을 엉덩이 높이까지 올리는 것이 기준이며, 무릎을 굽혀 올려도 다리를 편 채 올릴 때보다 허리 부담이 줄지 않았습니다', source: '높이: 판정 기준 문서(임시 값). 허리 부담: McGill 1998' },
        swing: { text: '몸을 흔들어 반동으로 올리면 복근이 할 일을 반동이 대신하므로, 몸을 흔들지 않고 올리는 것이 기준입니다', source: '원리 문장(근거 논문 없음): 판정 기준 문서의 몸 흔들림 설명' },
      },
    },
    itemActions: {
      raiseHeight: { action: '무릎을 엉덩이 높이까지 올리', terms: ['엉덩이 높이'] },
      swing: { action: '몸이 흔들리지 않게 하', terms: ['흔들'] },
    },
  },
  camera: { bar: true, barShowsView: true },
  tracker: {
    id: 'hangingKneeRaise', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), startPose: sideHangHolding,
    // 임시, 촬영으로 맞춤: 행잉 니 레이즈(엉덩이 각, 편 매달림 ~175° → 무릎 든 ~80~100°)
    rep: { restSide: 'high', enter: 150, turn: 120, exit: 160, ...COMMON },
  } as const satisfies ExerciseDef,
});
