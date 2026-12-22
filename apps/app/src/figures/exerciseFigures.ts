import { resolveEquipment, type Equipment, type ExerciseId } from '@wom/core';
import { FLOOR, type Arm, type Figure, type Leg, type Pose, type Prop } from './geometry';

/**
 * 31개 운동의 동작 그림(시작 → 끝 두 장면, 버티는 운동은 한 장면).
 * 보기는 동작이 가장 잘 보이는 쪽을 골랐다(카메라를 두는 쪽과 다를 수 있다. 덤벨 플라이는 위에서 본 모습).
 * 각도 약속은 geometry.ts 머리말을 따른다(0 아래, 90 그림 오른쪽, 180 위). 사람은 그림 오른쪽을 본다.
 */

const STAND: Leg = { th: 0, sh: 0 };
const ARMS_DOWN: Arm = { ua: 0, fa: 0 };
const FEET: Pose['anchor'] = ['ankleB', 60, FLOOR];

const standing = (arms: Pose['arms'], torso = 180): Pose => ({ torso, arms, legs: STAND, anchor: FEET });

/**
 * 버티는 운동(한 장면). core EXERCISES[id].kind === 'hold'와 같은 운동이다.
 * 옛 표 순서 그대로 손으로 적는다(고정 사진 catalog-app.json이 Set 순서를 찍는데, 카탈로그 순서 A·B 어느 쪽과도 다르다).
 * 들어 있는 운동이 kind === 'hold'와 같은지는 시험(catalogDerived.test.ts)이 본다.
 */
export const HOLD_FIGURES: ReadonlySet<ExerciseId> = new Set<ExerciseId>(['plank', 'sidePlank', 'deadHang']);

// 철봉 운동(정면): 양손이 철봉(y=12)에 있다
const BAR_Y = 12;
const hangFront = (arms: Arm, legs: Leg = { th: 3, sh: 2 }): Pose => ({ torso: 180, arms, legs, anchor: ['handB', 82, BAR_Y] });
const PULL_BOTTOM: Arm = { ua: 140, fa: 160 };
const PULL_TOP: Arm = { ua: 75, fa: 178 };

// 바닥에 누운 몸(벤치·브리지)의 다리: 무릎을 굽혀 발바닥을 바닥에
const BENCH_LEGS: Leg = { th: -55, sh: 0, ft: -90 };

const FIGURES: Record<ExerciseId, Figure> = {
  squat: {
    view: 'side', ground: true, props: [],
    frames: [
      standing({ ua: 90, fa: 90 }),
      { torso: 145, arms: { ua: 100, fa: 95 }, legs: { th: 85, sh: -25 }, anchor: FEET },
    ],
  },
  pushup: {
    view: 'side', ground: true, props: [],
    frames: [
      { torso: 96, arms: { ua: -14, fa: -14 }, legs: { th: -84, sh: -84, ft: 10 }, anchor: ['toeB', 20, FLOOR], contact: ['handB', FLOOR] },
      { torso: 92, arms: { ua: -120, fa: 0 }, legs: { th: -88, sh: -88, ft: 10 }, anchor: ['toeB', 20, FLOOR], contact: ['handB', FLOOR] },
    ],
  },
  dumbbellBench: {
    view: 'side', ground: true,
    props: [
      { k: 'bench', x0: { j: 'hip', dx: -8 }, x1: { j: 'shoulder', dx: 18 }, top: { j: 'hip', dy: 5 } },
      { k: 'dumbbell', hand: 'both', o: 'end' },
    ],
    frames: [
      { torso: 90, arms: { ua: 180, fa: 180 }, legs: BENCH_LEGS, anchor: ['ankleB', 22, FLOOR] },
      { torso: 90, arms: { ua: -40, fa: 178 }, legs: BENCH_LEGS, anchor: ['ankleB', 22, FLOOR] },
    ],
  },
  pullup: {
    view: 'front', ground: false, props: [{ k: 'pullBar', at: { j: 'handB', dx: -22 } }],
    frames: [hangFront(PULL_BOTTOM), hangFront(PULL_TOP, { th: 3, sh: 2 })],
  },
  negative: {
    view: 'front', ground: false, props: [{ k: 'pullBar', at: { j: 'handB', dx: -22 } }],
    frames: [hangFront(PULL_TOP), hangFront(PULL_BOTTOM)],
  },
  deadHang: {
    view: 'front', ground: false, props: [{ k: 'pullBar', at: { j: 'handB', dx: -22 } }],
    frames: [hangFront(PULL_BOTTOM)],
  },
  plank: {
    view: 'side', ground: true, props: [],
    frames: [{ torso: 95, arms: { ua: 0, fa: 90 }, legs: { th: -85, sh: -85, ft: 10 }, anchor: ['toeB', 20, FLOOR], contact: ['elbowB', FLOOR] }],
  },
  lunge: {
    view: 'side', ground: true, props: [],
    frames: [
      standing(ARMS_DOWN),
      { torso: 180, arms: ARMS_DOWN, legs: [{ th: -15, sh: -95, ft: 40 }, { th: 80, sh: 0 }], anchor: FEET },
    ],
  },
  dumbbellFly: {
    // 위에서 내려다본 모습: 벤치에 누워 팔을 양옆으로 벌렸다 모은다
    view: 'top', ground: false,
    props: [{ k: 'benchTop' }, { k: 'dumbbell', hand: 'both', o: 0 }],
    frames: [
      { torso: 180, arms: { ua: -40, fa: -40, k: 0.25 }, legs: { th: 4, sh: 0, fk: 0 }, anchor: ['hip', 60, 70] },
      { torso: 180, arms: { ua: 95, fa: 102 }, legs: { th: 4, sh: 0, fk: 0 }, anchor: ['hip', 60, 70] },
    ],
  },
  lateralRaise: {
    view: 'front', ground: true, props: [{ k: 'dumbbell', hand: 'both', o: 'end' }],
    frames: [
      { torso: 180, arms: { ua: 10, fa: 12 }, legs: { th: 4, sh: 0 }, anchor: ['ankleB', 66, FLOOR] },
      { torso: 180, arms: { ua: 88, fa: 92 }, legs: { th: 4, sh: 0 }, anchor: ['ankleB', 66, FLOOR] },
    ],
  },
  dumbbellCurl: {
    view: 'side', ground: true, props: [{ k: 'dumbbell', hand: 'both', o: 'end' }],
    frames: [standing({ ua: 3, fa: 8 }), standing({ ua: 8, fa: 158 })],
  },
  hammerCurl: {
    view: 'side', ground: true, props: [{ k: 'dumbbell', hand: 'both', o: 'cross' }],
    frames: [standing({ ua: 3, fa: 8 }), standing({ ua: 8, fa: 158 })],
  },
  ropePushdown: {
    view: 'side', ground: true,
    props: [{ k: 'cable', from: { j: 'handB', dx: 8, dy: -58, f0: true }, to: 'handB' }],
    frames: [standing({ ua: 8, fa: 150 }, 172), standing({ ua: 8, fa: 12 }, 172)],
  },
  latPulldown: {
    view: 'side', ground: true,
    props: [
      { k: 'bench', x0: { j: 'hip', dx: -10 }, x1: { j: 'hip', dx: 12 }, top: { j: 'hip', dy: 5 } },
      { k: 'pad', a: { j: 'kneeB', dx: -6, dy: -7 }, b: { j: 'kneeB', dx: 6, dy: -7 } },
      { k: 'cable', from: { j: 'handB', dx: 2, dy: -14, f0: true }, to: 'handB', column: false },
      { k: 'barEnd', at: { j: 'handB' } },
    ],
    frames: [
      { torso: 188, arms: { ua: 172, fa: 176 }, legs: { th: 90, sh: 0 }, anchor: FEET },
      { torso: 192, arms: { ua: -12, fa: 168 }, legs: { th: 90, sh: 0 }, anchor: FEET },
    ],
  },
  // 원암 랫풀다운: 가까운 팔(B)만 손잡이를 당기고, 먼 팔(A)은 허벅지 위에 둔다
  oneArmLatPulldown: {
    view: 'side', ground: true,
    props: [
      { k: 'bench', x0: { j: 'hip', dx: -10 }, x1: { j: 'hip', dx: 12 }, top: { j: 'hip', dy: 5 } },
      { k: 'pad', a: { j: 'kneeB', dx: -6, dy: -7 }, b: { j: 'kneeB', dx: 6, dy: -7 } },
      { k: 'cable', from: { j: 'handB', dx: 2, dy: -14, f0: true }, to: 'handB', column: false },
    ],
    frames: [
      { torso: 188, arms: [{ ua: 30, fa: 80 }, { ua: 172, fa: 176 }], legs: { th: 90, sh: 0 }, anchor: FEET },
      { torso: 192, arms: [{ ua: 30, fa: 80 }, { ua: -12, fa: 168 }], legs: { th: 90, sh: 0 }, anchor: FEET },
    ],
  },
  tbarRow: {
    view: 'side', ground: true,
    props: [{ k: 'landmine', pivot: { j: 'ankleB', dx: -32, dy: 2, f0: true }, to: 'handB' }],
    frames: [
      { torso: 128, arms: ARMS_DOWN, legs: { th: 28, sh: -14 }, anchor: FEET },
      { torso: 128, arms: { ua: -62, fa: 8 }, legs: { th: 28, sh: -14 }, anchor: FEET },
    ],
  },
  romanianDeadlift: {
    view: 'side', ground: true, props: [{ k: 'plate', at: { j: 'handB' } }],
    frames: [
      standing({ ua: 4, fa: 4 }),
      { torso: 104, arms: { ua: 4, fa: 4 }, legs: { th: 16, sh: 0 }, anchor: FEET },
    ],
  },
  deadlift: {
    view: 'side', ground: true, props: [{ k: 'plate', at: { j: 'handB' } }],
    frames: [
      { torso: 122, arms: { ua: 2, fa: 2 }, legs: { th: 55, sh: -18 }, anchor: FEET },
      standing({ ua: 4, fa: 4 }),
    ],
  },
  shoulderPress: {
    // 정면, 등받이 벤치에 앉아서
    view: 'front', ground: true,
    props: [
      { k: 'pad', a: { j: 'hip', dy: 4 }, b: { j: 'shoulder', dy: -6 } },
      { k: 'bench', x0: { j: 'hipA', dx: -12 }, x1: { j: 'hipB', dx: 12 }, top: { j: 'hip', dy: 6 } },
      { k: 'dumbbell', hand: 'both', o: 90 },
    ],
    frames: [
      { torso: 180, arms: { ua: 88, fa: 178 }, legs: { th: 40, sh: 4, k: 0.8 }, anchor: ['ankleB', 74, FLOOR] },
      { torso: 180, arms: { ua: 168, fa: 176 }, legs: { th: 40, sh: 4, k: 0.8 }, anchor: ['ankleB', 74, FLOOR] },
    ],
  },
  overheadPress: {
    view: 'side', ground: true, props: [{ k: 'plate', at: { j: 'handB' } }],
    frames: [standing({ ua: 25, fa: 160 }), standing({ ua: 176, fa: 180 })],
  },
  overheadTricepsExtension: {
    view: 'side', ground: true, props: [{ k: 'dumbbell', hand: 'B', o: 'along' }],
    frames: [standing({ ua: 172, fa: 178 }), standing({ ua: 168, fa: -18 })],
  },
  oneArmRow: {
    // 먼 쪽 무릎·손을 벤치에 얹고 가까운 쪽 팔로 당긴다
    view: 'side', ground: true,
    props: [
      { k: 'bench', x0: { j: 'ankleA', dx: -6, f0: true }, x1: { j: 'handA', dx: 8, f0: true }, top: { j: 'kneeA', dy: 3, f0: true } },
      { k: 'dumbbell', hand: 'B', o: 'end' },
    ],
    frames: [
      { torso: 98, arms: [ARMS_DOWN, ARMS_DOWN], legs: [{ th: 0, sh: -90, ft: -170 }, { th: 12, sh: -4 }], anchor: ['ankleB', 40, FLOOR] },
      { torso: 98, arms: [ARMS_DOWN, { ua: -124, fa: 2 }], legs: [{ th: 0, sh: -90, ft: -170 }, { th: 12, sh: -4 }], anchor: ['ankleB', 40, FLOOR] },
    ],
  },
  bulgarianSplitSquat: {
    // 뒷발(먼 쪽) 발등을 벤치에 얹는다
    view: 'side', ground: true,
    // 두 장면 모두 뒷발목이 같은 자리(벤치 위)에 오도록 맞춘 각도
    props: [{ k: 'bench', x0: { j: 'toeA', dx: -10, f0: true }, x1: { j: 'ankleA', dx: 5, f0: true }, top: { j: 'ankleA', dy: 3, f0: true } }],
    frames: [
      { torso: 180, arms: ARMS_DOWN, legs: [{ th: -13, sh: -70, ft: -105 }, { th: 24, sh: 2 }], anchor: FEET },
      { torso: 172, arms: ARMS_DOWN, legs: [{ th: 9, sh: -116, ft: -105 }, { th: 80, sh: -7 }], anchor: FEET },
    ],
  },
  hipThrust: {
    // 등 윗부분을 벤치에 대고(그림 왼쪽) 엉덩이를 밀어 올린다
    view: 'side', ground: true,
    props: [
      { k: 'bench', x0: { j: 'shoulder', dx: -34, f0: true }, x1: { j: 'shoulder', dx: 4, f0: true }, top: { j: 'shoulder', dy: 5, f0: true } },
      { k: 'plate', at: { j: 'hip', dy: -10 } },
    ],
    frames: [
      { torso: -128, arms: { ua: 100, fa: 70 }, legs: { th: 140, sh: 10 }, anchor: ['shoulder', 34, 62], contact: ['toeB', FLOOR] },
      { torso: -92, arms: { ua: 112, fa: 80 }, legs: { th: 92, sh: 6 }, anchor: ['shoulder', 34, 62], contact: ['toeB', FLOOR] },
    ],
  },
  invertedRow: {
    // 발뒤꿈치를 바닥에 두고 몸을 곧게 편 채 가슴을 봉으로
    view: 'side', ground: true, props: [{ k: 'barEnd', at: { j: 'handB' }, post: true }],
    frames: [
      // 발뒤꿈치를 축으로 몸이 돈다. 두 장면 모두 손이 같은 봉(가슴 위)에 오도록 맞춘 각도
      { torso: 110, arms: { ua: -143, fa: -143 }, legs: { th: -70, sh: -70, ft: 160 }, anchor: ['ankleB', 14, FLOOR] },
      { torso: 128, arms: { ua: -56, fa: 157 }, legs: { th: -52, sh: -52, ft: 150 }, anchor: ['ankleB', 14, FLOOR] },
    ],
  },
  inclineDumbbellPress: {
    view: 'side', ground: true,
    props: [
      { k: 'pad', a: { j: 'hip', dx: -5, dy: 3 }, b: { j: 'shoulder', dx: -10, dy: -9 }, post: true },
      { k: 'bench', x0: { j: 'hip', dx: -8 }, x1: { j: 'hip', dx: 14 }, top: { j: 'hip', dy: 5 } },
      { k: 'dumbbell', hand: 'both', o: 'end' },
    ],
    frames: [
      { torso: 215, arms: { ua: 172, fa: 176 }, legs: { th: 82, sh: 0 }, anchor: FEET },
      { torso: 215, arms: { ua: -14, fa: 176 }, legs: { th: 82, sh: 0 }, anchor: FEET },
    ],
  },
  preacherCurl: {
    view: 'side', ground: true,
    props: [
      { k: 'bench', x0: { j: 'hip', dx: -10 }, x1: { j: 'hip', dx: 12 }, top: { j: 'hip', dy: 5 } },
      { k: 'pad', a: { j: 'elbowB', dx: 2, dy: 6, f0: true }, b: { j: 'shoulderB', dx: 4, dy: 8, f0: true }, post: true },
      { k: 'dumbbell', hand: 'B', o: 'end' },
    ],
    frames: [
      { torso: 176, arms: { ua: 50, fa: 40 }, legs: { th: 90, sh: 0 }, anchor: FEET },
      { torso: 176, arms: { ua: 50, fa: 165 }, legs: { th: 90, sh: 0 }, anchor: FEET },
    ],
  },
  hangingKneeRaise: {
    view: 'side', ground: false, props: [{ k: 'pullBar', at: { j: 'handB' } }],
    frames: [
      { torso: 180, arms: { ua: 178, fa: 180 }, legs: { th: 2, sh: 0, ft: 40 }, anchor: ['handB', 50, BAR_Y] },
      { torso: 180, arms: { ua: 178, fa: 180 }, legs: { th: 96, sh: 8, ft: 60 }, anchor: ['handB', 50, BAR_Y] },
    ],
  },
  sidePlank: {
    // 정면(가슴이 카메라 쪽): 아래쪽 팔꿈치로 받치고 몸을 곧게. 위쪽 팔은 천장으로 뻗어 몸과 겹치지 않게
    view: 'front', ground: true, props: [],
    frames: [{
      torso: 106,
      arms: [{ ua: 172, fa: 172 }, { ua: 2, fa: 90, fk: 0.4 }],
      legs: [{ th: -63, sh: -63, fk: 0.5 }, { th: -76, sh: -76, fk: 0.5 }],
      anchor: ['ankleB', 14, FLOOR],
      contact: ['elbowB', FLOOR],
    }],
  },
  calfRaise: {
    view: 'side', ground: true, props: [],
    frames: [
      { torso: 180, arms: ARMS_DOWN, legs: { th: 0, sh: 0, ft: 90 }, anchor: ['toeB', 68, FLOOR] },
      { torso: 180, arms: ARMS_DOWN, legs: { th: 0, sh: 0, ft: 30 }, anchor: ['toeB', 68, FLOOR] },
    ],
  },
  nordicCurl: {
    // 무릎을 꿇고 발목을 고정한 채 몸을 곧게 앞으로 내린다
    view: 'side', ground: true, props: [{ k: 'strap', at: { j: 'ankleB', dy: -4 } }],
    frames: [
      { torso: 180, arms: { ua: 30, fa: 140 }, legs: { th: 0, sh: -90, ft: -90 }, anchor: ['kneeB', 46, FLOOR] },
      { torso: 128, arms: { ua: 110, fa: 120 }, legs: { th: -52, sh: -90, ft: -90 }, anchor: ['kneeB', 46, FLOOR] },
    ],
  },
  gluteBridge: {
    // 바닥에 누워(머리 그림 왼쪽) 엉덩이를 들어 올린다. 어깨와 발은 두 장면 모두 같은 자리(바닥)
    view: 'side', ground: true, props: [],
    frames: [
      { torso: -86, head: -112, arms: { ua: 90, fa: 90 }, legs: { th: 130, sh: 41 }, anchor: ['shoulder', 20, FLOOR] },
      { torso: -56, head: -112, arms: { ua: 90, fa: 90 }, legs: { th: 90, sh: 40 }, anchor: ['shoulder', 20, FLOOR] },
    ],
  },
};

// ---- 도구에 따라 바꾸는 그림 ----

const withProps = (f: Figure, props: Prop[]): Figure => ({ ...f, props });
const mapFrames = (f: Figure, fn: (p: Pose, i: number) => Pose): Figure => ({ ...f, frames: f.frames.map(fn) });

/** 바벨을 등(어깨 뒤)에 얹은 팔 */
const BAR_ON_BACK: Arm = { ua: -40, fa: 150 };
const barOnBack = (f: Figure): Figure =>
  withProps(mapFrames(f, (p) => ({ ...p, arms: BAR_ON_BACK })), [...f.props, { k: 'plate', at: { j: 'shoulder', dx: -4, dy: 3 } }]);
const dumbbellsDown = (f: Figure): Figure =>
  withProps(mapFrames(f, (p) => ({ ...p, arms: ARMS_DOWN })), [...f.props, { k: 'dumbbell', hand: 'both', o: 'end' }]);

/** 고블릿 스쿼트: 덤벨 하나를 두 손으로 가슴 앞에 세워 든다 */
const goblet = (f: Figure): Figure =>
  withProps(mapFrames(f, (p) => ({ ...p, arms: { ua: 30, fa: 168 } })), [...f.props, { k: 'dumbbell', hand: 'B', o: 'along' }]);

function variantFigure(id: ExerciseId, eq: Equipment | undefined): Figure | undefined {
  const base = FIGURES[id];
  if (!eq) return undefined;
  switch (id) {
    case 'squat':
    case 'lunge':
    case 'bulgarianSplitSquat':
      if (eq === 'barbell') return barOnBack(base);
      if (eq === 'dumbbell') return id === 'squat' ? goblet(base) : dumbbellsDown(base);
      return undefined;
    case 'dumbbellBench':
      return eq === 'barbell' ? withProps(base, [base.props[0]!, { k: 'plate', at: { j: 'handB' } }]) : undefined;
    case 'dumbbellCurl':
      return eq === 'barbell' ? withProps(base, [{ k: 'plate', at: { j: 'handB' } }]) : undefined;
    case 'romanianDeadlift':
      return eq === 'dumbbell' ? withProps(base, [{ k: 'dumbbell', hand: 'both', o: 'end' }]) : undefined;
    case 'hipThrust':
      return eq === 'dumbbell' ? withProps(base, [base.props[0]!, { k: 'dumbbell', hand: 'B', o: 'end' }]) : undefined;
    default:
      return undefined;
  }
}

/** 그림이 있는 운동인가(옛 기록의 알 수 없는 운동 id는 없다) */
export const hasFigure = (id: string): id is ExerciseId => Object.prototype.hasOwnProperty.call(FIGURES, id);

/** 운동·도구의 동작 그림. 도구를 주지 않으면 그 운동의 기본 도구 그림 */
export function figureFor(id: ExerciseId, equipment?: Equipment): Figure {
  const eq = equipment ?? resolveEquipment(id, undefined, undefined);
  return variantFigure(id, eq) ?? FIGURES[id];
}
