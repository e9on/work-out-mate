import { describe, expect, it } from 'vitest';
import type { EndReason, Routine, RoutineEvent, SetEvent, SetResult, WorkoutSession } from '@wom/core';
import { koCount, koSeconds } from '../src/domain/koNumbers';
import { leftFacing, limbOf, phraseFor, shootFrom, shootViews, sideFacing } from '../src/domain/phrases';

const routine: Routine = {
  id: 'r1',
  name: '테스트',
  order: 0,
  createdAt: 0,
  updatedAt: 0,
  exercises: [
    { exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 },
    { exercise: 'deadHang', sets: 2, target: { kind: 'seconds', seconds: 30 }, restSec: 60 },
  ],
};
const ctx = { routine };

const setEv = (event: SetEvent, exerciseIndex = 0): RoutineEvent => ({ type: 'set', exerciseIndex, setIndex: 0, event });
const result = (o: Partial<SetResult> = {}): SetResult => ({
  exercise: 'squat',
  target: { kind: 'reps', reps: 10 },
  count: 0,
  heldMs: 0,
  negativeDescentMs: [],
  startT: 0,
  endT: 0,
  endReason: 'idle',
  ...o,
});
const finished = (reason: EndReason, r: Partial<SetResult> = {}, exerciseIndex = 0) =>
  setEv({ type: 'finished', reason, result: result({ endReason: reason, ...r }) }, exerciseIndex);
const session = (completed: boolean) => ({ completed }) as unknown as WorkoutSession;

describe('koCount', () => {
  it('1~10은 고유어, 11 이상은 숫자', () => {
    expect(koCount(1)).toBe('하나');
    expect(koCount(2)).toBe('둘');
    expect(koCount(5)).toBe('다섯');
    expect(koCount(10)).toBe('열');
    expect(koCount(11)).toBe('11');
    expect(koCount(25)).toBe('25');
  });
});

describe('koSeconds', () => {
  it('1~10은 한자어, 11 이상은 숫자', () => {
    expect(koSeconds(1)).toBe('일');
    expect(koSeconds(2)).toBe('이');
    expect(koSeconds(5)).toBe('오');
    expect(koSeconds(9)).toBe('구');
    expect(koSeconds(10)).toBe('십');
    expect(koSeconds(11)).toBe('11');
  });
});

describe('phraseFor', () => {
  it('countdown: 초 세기는 한자어', () => {
    expect(phraseFor(setEv({ type: 'countdown', n: 3 }), ctx)).toBe('삼');
    expect(phraseFor(setEv({ type: 'countdown', n: 2 }), ctx)).toBe('이');
    expect(phraseFor(setEv({ type: 'countdown', n: 1 }), ctx)).toBe('일');
  });
  it('start, rep', () => {
    expect(phraseFor(setEv({ type: 'start' }), ctx)).toBe('시작');
    expect(phraseFor(setEv({ type: 'rep', count: 3 }), ctx)).toBe('셋');
    expect(phraseFor(setEv({ type: 'rep', count: 12 }), ctx)).toBe('12');
  });
  it('hold: 10초 배수만', () => {
    expect(phraseFor(setEv({ type: 'hold', seconds: 10 }, 1), ctx)).toBe('10초');
    expect(phraseFor(setEv({ type: 'hold', seconds: 20 }, 1), ctx)).toBe('20초');
    expect(phraseFor(setEv({ type: 'hold', seconds: 15 }, 1), ctx)).toBeNull();
    expect(phraseFor(setEv({ type: 'hold', seconds: 0 }, 1), ctx)).toBeNull();
  });
  it('goalReached', () => {
    expect(phraseFor(setEv({ type: 'goalReached' }, 0), ctx)).toBe('목표 달성, 세트 끝');
    expect(phraseFor(setEv({ type: 'goalReached' }, 1), ctx)).toBe('목표 달성');
    expect(phraseFor(setEv({ type: 'goalReached' }, 9), ctx)).toBeNull();
  });
  it('finished', () => {
    expect(phraseFor(finished('idle', { count: 8 }), ctx)).toBe('세트를 마칩니다, 8회');
    expect(phraseFor(finished('idle', { count: 0 }), ctx)).toBeNull();
    expect(phraseFor(finished('released', { heldMs: 25000 }, 1), ctx)).toBe('25초 버텼습니다');
    expect(phraseFor(finished('released', { heldMs: 1400 }, 1), ctx)).toBe('1초 버텼습니다');
    expect(phraseFor(finished('released', { heldMs: 400 }, 1), ctx)).toBeNull();
    expect(phraseFor(finished('released', { heldMs: 0 }, 1), ctx)).toBeNull();
    expect(phraseFor(finished('manual', { count: 5 }), ctx)).toBeNull();
    expect(phraseFor(finished('button', { count: 6 }), ctx)).toBe('세트를 마칩니다, 6회');
    expect(phraseFor(finished('button', { count: 0 }), ctx)).toBeNull();
    expect(phraseFor(finished('target', { count: 10 }), ctx)).toBeNull();
  });
  it('rest', () => {
    const next = { exerciseIndex: 0, setIndex: 1, exercise: 'squat' as const, target: { kind: 'reps' as const, reps: 10 } };
    expect(phraseFor({ type: 'restStart', seconds: 60, next }, ctx)).toBe('쉬는 시간 60초');
    expect(phraseFor({ type: 'restTick', remaining: 30 }, ctx)).toBe('30초 남았습니다');
    expect(phraseFor({ type: 'restTick', remaining: 5 }, ctx)).toBe('오');
    expect(phraseFor({ type: 'restTick', remaining: 4 }, ctx)).toBe('사');
    expect(phraseFor({ type: 'restTick', remaining: 3 }, ctx)).toBe('삼');
    expect(phraseFor({ type: 'restTick', remaining: 2 }, ctx)).toBe('이');
    expect(phraseFor({ type: 'restTick', remaining: 1 }, ctx)).toBe('일');
    expect(phraseFor({ type: 'restTick', remaining: 20 }, ctx)).toBeNull();
    expect(phraseFor({ type: 'restTick', remaining: 6 }, ctx)).toBeNull();
    expect(phraseFor({ type: 'restEnd' }, ctx)).toBeNull();
  });
  it('nextUp', () => {
    expect(
      phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'squat', setIndex: 1, target: { kind: 'reps', reps: 12 } }, ctx),
    ).toBe('다음은 맨몸 스쿼트 2세트, 12회');
    expect(
      phraseFor({ type: 'nextUp', exerciseIndex: 1, exercise: 'deadHang', setIndex: 0, target: { kind: 'seconds', seconds: 30 } }, ctx),
    ).toBe('다음은 매달리기 1세트, 30초');
  });
  it('notReady는 운동 설정의 기본 보기에 맞춰 찍는 방향을 말한다', () => {
    const r: Routine = {
      ...routine,
      exercises: [
        { exercise: 'pullup', sets: 1, target: { kind: 'reps', reps: 5 }, restSec: 60 },
        { exercise: 'dumbbellFly', sets: 1, target: { kind: 'reps', reps: 10 }, restSec: 60 },
        { exercise: 'pushup', sets: 1, target: { kind: 'reps', reps: 10 }, restSec: 60 },
      ],
    };
    const hint = (i: number) => phraseFor(setEv({ type: 'hint', diagnosis: 'notReady' }, i), { routine: r });
    expect(hint(0)).toBe('정면에서 찍으시길 바랍니다');
    expect(hint(1)).toBe('발 쪽에서 찍으시길 바랍니다');
    expect(hint(2)).toBe('옆에서 찍으시길 바랍니다');
  });
  it('hint, backToReady', () => {
    expect(phraseFor(setEv({ type: 'hint', diagnosis: 'notReady' }), ctx)).toBe('옆에서 찍으시길 바랍니다');
    expect(phraseFor(setEv({ type: 'hint', diagnosis: 'notVisible' }), ctx)).toBe('몸이 화면에 다 보이게 하시길 바랍니다');
    expect(phraseFor(setEv({ type: 'hint', diagnosis: 'calibratedByDefault' }), ctx)).toBe('준비 자세를 잡지 못해 기본값으로 셉니다');
    expect(phraseFor(setEv({ type: 'backToReady' }), ctx)).toBe('준비가 되면 다시 자세를 잡으시길 바랍니다');
  });
  it('nextUp: 루틴 항목의 운동이 다르면 그 항목의 도구를 쓰지 않는다', () => {
    const r: Routine = { ...routine, exercises: [{ exercise: 'squat', sets: 1, target: { kind: 'reps', reps: 5 }, restSec: 60, equipment: 'dumbbell' }] };
    expect(
      phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'dumbbellCurl', setIndex: 1, target: { kind: 'reps', reps: 10 } }, { routine: r }),
    ).toBe('다음은 덤벨 컬 1세트 오른쪽, 10회');
  });
  it('exerciseStart', () => {
    expect(phraseFor({ type: 'exerciseStart', exerciseIndex: 0, exercise: 'squat' }, ctx)).toBe('맨몸 스쿼트, 3세트');
    expect(phraseFor({ type: 'exerciseStart', exerciseIndex: 7, exercise: 'squat' }, ctx)).toBeNull();
  });
  it('routineEnd', () => {
    expect(phraseFor({ type: 'routineEnd', session: session(true) }, ctx)).toBe('루틴 완료, 수고했습니다');
    expect(phraseFor({ type: 'routineEnd', session: session(false) }, ctx)).toBe('운동을 마쳤습니다');
  });

  describe('한쪽 운동(쪽 전환·하위 세트)', () => {
    const uni: Routine = {
      ...routine,
      exercises: [
        { exercise: 'dumbbellCurl', sets: 2, target: { kind: 'reps', reps: 10 }, restSec: 60 },
        { exercise: 'lunge', sets: 2, target: { kind: 'reps', reps: 8 }, restSec: 60 },
      ],
    };
    const uctx = { routine: uni };
    it('switchSide: 다나까체로 반대쪽 전환을 안내한다(컬은 팔, 런지는 다리)', () => {
      expect(phraseFor({ type: 'switchSide', exerciseIndex: 0, setIndex: 1, side: 'right', seconds: 5 }, uctx)).toBe(
        '반대쪽으로 바꾸시길 바랍니다. 오른쪽 팔이 카메라를 향하게 서시길 바랍니다',
      );
      expect(phraseFor({ type: 'switchSide', exerciseIndex: 1, setIndex: 3, side: 'right', seconds: 5 }, uctx)).toBe(
        '반대쪽으로 바꾸시길 바랍니다. 오른쪽 다리가 카메라를 향하게 서시길 바랍니다',
      );
    });
    it('nextUp: 하위 세트 번호 대신 루틴 세트 번호와 왼쪽·오른쪽을 말하고, 왼쪽이면 카메라 방향을 안내한다', () => {
      const t = { kind: 'reps' as const, reps: 10 };
      expect(phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'dumbbellCurl', setIndex: 0, target: t }, uctx)).toBe(
        '다음은 덤벨 컬 1세트 왼쪽, 10회. 왼쪽 팔이 카메라를 향하게 서시길 바랍니다',
      );
      expect(phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'dumbbellCurl', setIndex: 1, target: t }, uctx)).toBe('다음은 덤벨 컬 1세트 오른쪽, 10회');
      expect(phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'dumbbellCurl', setIndex: 2, target: t }, uctx)).toBe(
        '다음은 덤벨 컬 2세트 왼쪽, 10회. 왼쪽 팔이 카메라를 향하게 서시길 바랍니다',
      );
      expect(phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'dumbbellCurl', setIndex: 3, target: t }, uctx)).toBe('다음은 덤벨 컬 2세트 오른쪽, 10회');
      expect(phraseFor({ type: 'nextUp', exerciseIndex: 1, exercise: 'lunge', setIndex: 2, target: { kind: 'reps', reps: 8 } }, uctx)).toBe(
        '다음은 런지 2세트 왼쪽, 8회. 왼쪽 다리가 카메라를 향하게 서시길 바랍니다',
      );
    });
    it('exerciseStart: 한쪽 운동은 왼쪽 팔·다리를 카메라 쪽으로 안내한다', () => {
      expect(phraseFor({ type: 'exerciseStart', exerciseIndex: 0, exercise: 'dumbbellCurl' }, uctx)).toBe(
        '덤벨 컬, 2세트. 왼쪽 팔이 카메라를 향하게 서시길 바랍니다',
      );
      expect(phraseFor({ type: 'exerciseStart', exerciseIndex: 1, exercise: 'lunge' }, uctx)).toBe(
        '런지, 2세트. 왼쪽 다리가 카메라를 향하게 서시길 바랍니다',
      );
    });
    it('번갈아 컬은 정면 안내를 하고 쪽 말이 없다', () => {
      const alt: Routine = {
        ...routine,
        exercises: [{ exercise: 'dumbbellCurl', variant: 'alternating', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60 }],
      };
      const actx = { routine: alt };
      expect(phraseFor({ type: 'exerciseStart', exerciseIndex: 0, exercise: 'dumbbellCurl' }, actx)).toBe(
        '얼터네이트 덤벨 컬, 3세트. 정면에서 양팔이 다 보이게 서시길 바랍니다. 한 팔씩 번갈아 들어 올리시길 바랍니다',
      );
      const t = { kind: 'reps' as const, reps: 10 };
      expect(phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'dumbbellCurl', setIndex: 1, target: t }, actx)).toBe(
        '다음은 얼터네이트 덤벨 컬 2세트, 10회',
      );
    });
    it('양쪽 운동의 nextUp은 그대로다', () => {
      expect(
        phraseFor({ type: 'nextUp', exerciseIndex: 0, exercise: 'squat', setIndex: 1, target: { kind: 'reps', reps: 12 } }, ctx),
      ).toBe('다음은 맨몸 스쿼트 2세트, 12회');
    });
  });
});

describe('새 운동의 쪽 안내와 촬영 방향', () => {
  it('불가리안은 limbOf가 다리가', () => {
    expect(limbOf('bulgarianSplitSquat')).toBe('다리가');
    expect(limbOf('lunge')).toBe('다리가');
    expect(limbOf('oneArmRow')).toBe('팔이');
    expect(leftFacing('bulgarianSplitSquat')).toBe('왼쪽 다리가 카메라를 향하게 서시길 바랍니다');
  });
  it('원암 로우는 당기는 팔이 카메라 쪽에 오게 안내한다', () => {
    expect(leftFacing('oneArmRow')).toBe('왼쪽 팔로 당기시길 바랍니다. 당기는 팔이 카메라를 향하게 서시길 바랍니다');
    expect(sideFacing('oneArmRow', '오른쪽')).toBe('오른쪽 팔로 당기시길 바랍니다. 당기는 팔이 카메라를 향하게 서시길 바랍니다');
    const rctx = { routine: { id: 'r', name: '등', order: 0, createdAt: 0, updatedAt: 0, exercises: [
      { exercise: 'oneArmRow' as const, sets: 2, target: { kind: 'reps' as const, reps: 10 }, restSec: 60 },
    ] } };
    expect(phraseFor({ type: 'switchSide', exerciseIndex: 0, setIndex: 1, side: 'right', seconds: 5 }, rctx)).toBe(
      '반대쪽으로 바꾸시길 바랍니다. 오른쪽 팔로 당기시길 바랍니다. 당기는 팔이 카메라를 향하게 서시길 바랍니다',
    );
  });
  it('바벨 벤치프레스는 옆에서만 찍는다(발 쪽 촬영을 고르지 않는다)', () => {
    expect(shootViews('dumbbellBench', 'barbell')).toEqual(['side']);
    expect(shootViews('dumbbellBench', 'dumbbell')).toEqual(['side', 'feet']);
    expect(shootFrom('dumbbellBench', 'barbell')).toBe('옆에서');
  });
});

describe('새 맨몸·기구 운동의 쪽 안내', () => {
  it('프리처 컬은 limbOf가 팔이', () => {
    expect(limbOf('preacherCurl')).toBe('팔이');
    // 앉아서 하므로 '서시길 바랍니다'가 아니라 일하는 팔과 촬영 쪽을 말한다
    expect(leftFacing('preacherCurl')).toBe('왼쪽 팔로 하시길 바랍니다. 받침대 반대쪽, 일하는 팔 쪽 옆에서 찍으시길 바랍니다');
    expect(sideFacing('preacherCurl', '오른쪽')).toBe('오른쪽 팔로 하시길 바랍니다. 받침대 반대쪽, 일하는 팔 쪽 옆에서 찍으시길 바랍니다');
  });
  it('사이드 플랭크는 받치는 팔꿈치와 가슴 방향으로 안내한다', () => {
    expect(leftFacing('sidePlank')).toBe('왼쪽 팔꿈치로 받치고 가슴이 카메라를 향하게 하시길 바랍니다');
    expect(sideFacing('sidePlank', '오른쪽')).toBe('오른쪽 팔꿈치로 받치고 가슴이 카메라를 향하게 하시길 바랍니다');
  });
  it('사이드 플랭크와 노르딕 컬·글루트 브리지의 촬영 방향', () => {
    expect(shootFrom('sidePlank')).toBe('정면에서');
    expect(shootFrom('nordicCurl')).toBe('옆에서');
    expect(shootFrom('gluteBridge')).toBe('옆에서');
  });
});
