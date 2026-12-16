/**
 * 운동 그림의 뼈대 계산. 자세는 관절 각도로 적고, 이 파일이 점·도형으로 바꾼다.
 *
 * 각도(도): 0 = 아래, 90 = 그림 오른쪽, 180 = 위, -90 = 그림 왼쪽. 방향 벡터는 (sin a, cos a)이다(화면 y는 아래로 커진다).
 * 보기: side(옆에서 본 모습, A = 먼 쪽 팔다리, B = 가까운 쪽), front(정면, A = 그림 왼쪽, B = 그림 오른쪽),
 * top(위에서 본 모습, 누운 사람을 내려다본다. 팔다리 짝은 front와 같다).
 */

export const GROUND = 100;
/** 팔다리 선 굵기의 절반만큼 위. 관절을 이 높이에 두면 선이 바닥에 닿아 보인다 */
export const FLOOR = 97;

export const SEG = { torso: 30, neck: 4, head: 7, upperArm: 17, foreArm: 16, thigh: 23, shin: 22, foot: 8 } as const;
const HALF_WIDTH = { shoulder: 9, hip: 5 } as const;
const LIMB_W = 6;
const TORSO_W = 9;

export type FigureView = 'side' | 'front' | 'top';
/** 팔: 위팔(ua)·아래팔(fa) 각도. k는 팔 길이 비율(카메라 쪽으로 뻗어 짧아 보이는 팔), fk는 아래팔만의 비율 */
export type Arm = { ua: number; fa: number; k?: number; fk?: number };
/** 다리: 허벅지(th)·정강이(sh)·발(ft) 각도. k는 다리 길이 비율, fk는 발 길이 비율 */
export type Leg = { th: number; sh: number; ft?: number; k?: number; fk?: number };

type Side = 'A' | 'B';
export type JointName =
  | 'hip' | 'shoulder' | 'head'
  | `${'shoulder' | 'elbow' | 'hand' | 'hip' | 'knee' | 'ankle' | 'toe'}${Side}`;
export type Pt = [number, number];
export type Joints = Record<JointName, Pt>;

export type Pose = {
  torso: number;
  head?: number;
  /** 하나만 주면 양쪽이 같다(정면·위 보기에서는 좌우 대칭으로 뒤집는다). [A, B] */
  arms: Arm | [Arm, Arm];
  legs: Leg | [Leg, Leg];
  /** 이 관절을 이 점에 둔다 */
  anchor: [JointName, number, number];
  /** 있으면 anchor를 중심으로 몸 전체를 돌려 이 관절의 높이를 맞춘다(푸시업 손이 바닥에 닿게) */
  contact?: [JointName, number];
};

/** 도구 위치: 관절 + 어긋남. f0이면 첫 장면의 관절을 쓴다(벤치·기둥처럼 장면 사이에 움직이지 않는 것) */
export type At = { j: JointName; dx?: number; dy?: number; f0?: boolean };

export type Prop =
  /** 덤벨. o: end(손잡이가 화면 안쪽으로, 원판만 보임), cross(아래팔과 직각), along(아래팔과 나란히), 숫자(그 각도) */
  | { k: 'dumbbell'; hand: Side | 'both'; o?: 'end' | 'cross' | 'along' | number }
  /** 바벨 끝(옆에서 본 원판) */
  | { k: 'plate'; at: At; r?: number }
  /** 정면에서 본 바벨(양손을 지나는 긴 봉과 양끝 원판) */
  | { k: 'barbellFront' }
  /** 철봉(손 높이를 지나는 가로 봉) */
  | { k: 'pullBar'; at: At }
  /** 옆에서 본 봉 끝(인버티드 로우 봉·랫풀다운 손잡이)과 받침 기둥 */
  | { k: 'barEnd'; at: At; post?: boolean }
  /** 평벤치. x0~x1 너비, top 관절 높이 + dy가 윗면, 다리 둘이 바닥까지 */
  | { k: 'bench'; x0: At; x1: At; top: At; legs?: boolean }
  /** 기댐판(등받이·프리처 받침): a~b를 잇는 두꺼운 판, post면 a에서 바닥까지 기둥 */
  | { k: 'pad'; a: At; b: At; post?: boolean }
  /** 케이블: 위 도르래(from, 첫 장면 기준)에서 손까지 줄, 기둥 하나 */
  | { k: 'cable'; from: At; to: JointName; column?: boolean }
  /** 티바(랜드마인): 바닥 축(pivot, 첫 장면 기준)에서 손을 지나 원판까지 */
  | { k: 'landmine'; pivot: At; to: JointName }
  /** 위에서 본 벤치(누운 몸 아래 세로 판) */
  | { k: 'benchTop' }
  /** 발목 고정대(노르딕 컬) */
  | { k: 'strap'; at: At };

export type Figure = {
  view: FigureView;
  /** 바닥 선을 긋는다(누운·선 운동). 철봉에 매달린 운동은 없음 */
  ground: boolean;
  frames: Pose[];
  props: Prop[];
};

export type Shape =
  | { t: 'line'; a: Pt; b: Pt; cls: string }
  | { t: 'circle'; c: Pt; r: number; cls: string }
  | { t: 'rect'; x: number; y: number; w: number; h: number; cls: string; rot?: [number, Pt] };

export type FrameLayout = { joints: Joints; dx: number; shapes: Shape[]; minX: number; maxX: number };
export type FigureLayout = { viewBox: [number, number, number, number]; frames: FrameLayout[]; arrows: Pt[]; ground: number | null; groundSpans: [number, number][] };

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (a: number): Pt => [Math.sin(rad(a)), Math.cos(rad(a))];
const add = (p: Pt, v: Pt, s = 1): Pt => [p[0] + v[0] * s, p[1] + v[1] * s];

const pairOf = <T,>(v: T | [T, T]): [T, T] => (Array.isArray(v) ? v : [v, v]);
const mirrorArm = (a: Arm): Arm => ({ ...a, ua: -a.ua, fa: -a.fa });
const mirrorLeg = (l: Leg): Leg => ({ ...l, th: -l.th, sh: -l.sh, ...(l.ft !== undefined ? { ft: -l.ft } : {}) });

/** 앞에서 본 발은 카메라 쪽으로 뻗어 짧고, 바깥으로 벌어져 보인다 */
const FRONT_FOOT = { ft: 90, fk: 0.7 };

/** 자세를 관절 점으로 바꾼다(anchor·contact까지 적용) */
export function solvePose(pose: Pose, view: FigureView): Joints {
  const side = view === 'side';
  let [armA, armB] = pairOf(pose.arms);
  let [legA, legB] = pairOf(pose.legs);
  if (!side && !Array.isArray(pose.arms)) armA = mirrorArm(armB);
  if (!side && !Array.isArray(pose.legs)) legA = mirrorLeg(legB);

  const d = dir(pose.torso);
  const perp: Pt = [-d[1], d[0]];
  const hip: Pt = [0, 0];
  const shoulder = add(hip, d, SEG.torso);
  const head = add(shoulder, dir(pose.head ?? pose.torso), SEG.neck + SEG.head);
  const sw = side ? 0 : HALF_WIDTH.shoulder;
  const hw = side ? 0 : HALF_WIDTH.hip;

  const j = { hip, shoulder, head } as Joints;
  const arm = (s: Side, a: Arm) => {
    const sh = add(shoulder, perp, s === 'A' ? -sw : sw);
    const k = a.k ?? 1;
    const el = add(sh, dir(a.ua), SEG.upperArm * k);
    j[`shoulder${s}`] = sh;
    j[`elbow${s}`] = el;
    j[`hand${s}`] = add(el, dir(a.fa), SEG.foreArm * k * (a.fk ?? 1));
  };
  const leg = (s: Side, l: Leg) => {
    const hp = add(hip, perp, s === 'A' ? -hw : hw);
    const k = l.k ?? 1;
    const kn = add(hp, dir(l.th), SEG.thigh * k);
    const an = add(kn, dir(l.sh), SEG.shin * k);
    const frontFoot = !side && l.ft === undefined;
    const ft = l.ft ?? (side ? 90 : s === 'A' ? -FRONT_FOOT.ft : FRONT_FOOT.ft);
    const fk = l.fk ?? (frontFoot ? FRONT_FOOT.fk : 1);
    j[`hip${s}`] = hp;
    j[`knee${s}`] = kn;
    j[`ankle${s}`] = an;
    j[`toe${s}`] = add(an, dir(ft), SEG.foot * fk);
  };
  arm('A', armA);
  arm('B', armB);
  leg('A', legA);
  leg('B', legB);

  const [aName, ax, ay] = pose.anchor;
  const pivot = j[aName];
  let theta = 0;
  if (pose.contact) {
    const [cName, cy] = pose.contact;
    const v: Pt = [j[cName][0] - pivot[0], j[cName][1] - pivot[1]];
    const r = Math.hypot(v[0], v[1]);
    const t = cy - ay;
    if (r > 0) {
      const phi = Math.atan2(v[1], v[0]);
      const s = Math.asin(Math.max(-1, Math.min(1, t / r)));
      const norm = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
      const c1 = norm(s - phi);
      const c2 = norm(Math.PI - s - phi);
      theta = Math.abs(c1) <= Math.abs(c2) ? c1 : c2;
    }
  }
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const out = {} as Joints;
  for (const [name, p] of Object.entries(j) as [JointName, Pt][]) {
    const x = p[0] - pivot[0];
    const y = p[1] - pivot[1];
    out[name] = [ax + x * cos - y * sin, ay + x * sin + y * cos];
  }
  return out;
}

const at = (a: At, j: Joints, j0: Joints): Pt => {
  const p = (a.f0 ? j0 : j)[a.j];
  return [p[0] + (a.dx ?? 0), p[1] + (a.dy ?? 0)];
};
const angleOf = (from: Pt, to: Pt) => (Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI;

function dumbbell(hand: Pt, elbow: Pt, o: 'end' | 'cross' | 'along' | number): Shape[] {
  if (o === 'end') return [{ t: 'circle', c: hand, r: 5, cls: 'fig-gear-fill' }];
  const fore = angleOf(elbow, hand);
  const a = o === 'cross' ? fore + 90 : o === 'along' ? fore : o;
  const u = dir(a);
  const p1 = add(hand, u, -7);
  const p2 = add(hand, u, 7);
  // 화면 각도(도, 시계 방향): 막대 방향에 수직으로 원판 사각형을 세운다
  const rot = -a;
  const plate = (c: Pt): Shape => ({ t: 'rect', x: c[0] - 5, y: c[1] - 2, w: 10, h: 4, cls: 'fig-gear-fill', rot: [rot, c] });
  return [{ t: 'line', a: p1, b: p2, cls: 'fig-gear' }, plate(p1), plate(p2)];
}

/** 도구를 도형으로. 뒤(back)는 몸 뒤에, 앞(front)은 몸 위에 그린다 */
function propShapes(p: Prop, j: Joints, j0: Joints, view: FigureView): { back: Shape[]; front: Shape[] } {
  const back: Shape[] = [];
  const front: Shape[] = [];
  switch (p.k) {
    case 'dumbbell': {
      const sides: Side[] = p.hand === 'both' ? ['A', 'B'] : [p.hand];
      for (const s of sides) {
        const shapes = dumbbell(j[`hand${s}`], j[`elbow${s}`], p.o ?? 'cross');
        // 옆 보기의 먼 쪽 덤벨은 몸 뒤로
        (view === 'side' && s === 'A' ? back : front).push(...shapes.map((x) => ({ ...x, cls: s === 'A' && view === 'side' ? `${x.cls} fig-far` : x.cls })));
      }
      break;
    }
    case 'plate': {
      const c = at(p.at, j, j0);
      const r = p.r ?? 9;
      front.push({ t: 'circle', c, r, cls: 'fig-plate' }, { t: 'circle', c, r: 2, cls: 'fig-hub' });
      break;
    }
    case 'barbellFront': {
      const a = j.handA;
      const b = j.handB;
      const y = (a[1] + b[1]) / 2;
      const x0 = Math.min(a[0], b[0]) - 14;
      const x1 = Math.max(a[0], b[0]) + 14;
      front.push(
        { t: 'line', a: [x0, y], b: [x1, y], cls: 'fig-gear' },
        { t: 'rect', x: x0 - 3, y: y - 9, w: 5, h: 18, cls: 'fig-plate-front' },
        { t: 'rect', x: x1 - 2, y: y - 9, w: 5, h: 18, cls: 'fig-plate-front' },
      );
      break;
    }
    case 'pullBar': {
      const c = at(p.at, j0, j0);
      back.push({ t: 'line', a: [c[0] - 30, c[1]], b: [c[0] + 30, c[1]], cls: 'fig-bar' });
      break;
    }
    case 'barEnd': {
      const c = at(p.at, j, j0);
      if (p.post) back.push({ t: 'line', a: c, b: [c[0], GROUND], cls: 'fig-post' });
      front.push({ t: 'circle', c, r: 3.5, cls: 'fig-gear-fill' });
      break;
    }
    case 'bench': {
      const x0 = at(p.x0, j, j0)[0];
      const x1 = at(p.x1, j, j0)[0];
      const top = at(p.top, j, j0)[1];
      const l = Math.min(x0, x1);
      const w = Math.abs(x1 - x0);
      back.push({ t: 'rect', x: l, y: top, w, h: 5, cls: 'fig-bench' });
      if (p.legs !== false) {
        back.push(
          { t: 'line', a: [l + 4, top + 5], b: [l + 4, GROUND], cls: 'fig-post' },
          { t: 'line', a: [l + w - 4, top + 5], b: [l + w - 4, GROUND], cls: 'fig-post' },
        );
      }
      break;
    }
    case 'pad': {
      const a = at(p.a, j, j0);
      const b = at(p.b, j, j0);
      back.push({ t: 'line', a, b, cls: 'fig-pad' });
      if (p.post) back.push({ t: 'line', a, b: [a[0], GROUND], cls: 'fig-post' });
      break;
    }
    case 'cable': {
      const top = at(p.from, j0, j0);
      const hand = j[p.to];
      if (p.column !== false) back.push({ t: 'line', a: [top[0] + 6, top[1] - 4], b: [top[0] + 6, GROUND], cls: 'fig-post' });
      back.push({ t: 'line', a: top, b: hand, cls: 'fig-cable' }, { t: 'circle', c: top, r: 4, cls: 'fig-gear' });
      break;
    }
    case 'landmine': {
      const pv = at(p.pivot, j0, j0);
      const hand = j[p.to];
      const u = dir(angleOf(pv, hand));
      const end = add(hand, u, 10);
      back.push({ t: 'line', a: pv, b: end, cls: 'fig-gear' });
      front.push({ t: 'circle', c: end, r: 8, cls: 'fig-plate' }, { t: 'circle', c: end, r: 2, cls: 'fig-hub' });
      break;
    }
    case 'benchTop': {
      const top = j.head[1] - SEG.head - 2;
      const bottom = j.hip[1] + 10;
      back.push({ t: 'rect', x: j.hip[0] - 11, y: top, w: 22, h: bottom - top, cls: 'fig-bench' });
      break;
    }
    case 'strap': {
      const c = at(p.at, j, j0);
      back.push({ t: 'rect', x: c[0] - 4, y: c[1] - 7, w: 8, h: 14, cls: 'fig-bench' });
      break;
    }
  }
  return { back, front };
}

function bodyShapes(j: Joints, view: FigureView): { far: Shape[]; mid: Shape[]; near: Shape[] } {
  const limb = (s: Side, cls: string): Shape[] => [
    { t: 'line', a: j[`shoulder${s}`], b: j[`elbow${s}`], cls },
    { t: 'line', a: j[`elbow${s}`], b: j[`hand${s}`], cls },
  ];
  const leg = (s: Side, cls: string): Shape[] => [
    { t: 'line', a: j[`hip${s}`], b: j[`knee${s}`], cls },
    { t: 'line', a: j[`knee${s}`], b: j[`ankle${s}`], cls },
    { t: 'line', a: j[`ankle${s}`], b: j[`toe${s}`], cls },
  ];
  const torso: Shape[] =
    view === 'side'
      ? [{ t: 'line', a: j.hip, b: j.shoulder, cls: 'fig-torso' }]
      : [
          { t: 'line', a: j.shoulderA, b: j.shoulderB, cls: 'fig-torso' },
          { t: 'line', a: j.hipA, b: j.hipB, cls: 'fig-torso' },
          { t: 'line', a: j.hip, b: j.shoulder, cls: 'fig-torso fig-torso-wide' },
        ];
  const head: Shape = { t: 'circle', c: j.head, r: SEG.head, cls: 'fig-head' };
  if (view === 'side') {
    return { far: [...leg('A', 'fig-limb fig-far'), ...limb('A', 'fig-limb fig-far')], mid: [...torso, head], near: [...leg('B', 'fig-limb'), ...limb('B', 'fig-limb')] };
  }
  return { far: [], mid: [...leg('A', 'fig-limb'), ...leg('B', 'fig-limb'), ...torso, head], near: [...limb('A', 'fig-limb'), ...limb('B', 'fig-limb')] };
}

const shapeBox = (s: Shape): [number, number, number, number] => {
  if (s.t === 'circle') return [s.c[0] - s.r, s.c[1] - s.r, s.c[0] + s.r, s.c[1] + s.r];
  if (s.t === 'rect') {
    const r = Math.hypot(s.w, s.h) / 2;
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    return s.rot ? [cx - r, cy - r, cx + r, cy + r] : [s.x, s.y, s.x + s.w, s.y + s.h];
  }
  const pad = s.cls.includes('fig-torso') ? TORSO_W / 2 : LIMB_W / 2;
  return [Math.min(s.a[0], s.b[0]) - pad, Math.min(s.a[1], s.b[1]) - pad, Math.max(s.a[0], s.b[0]) + pad, Math.max(s.a[1], s.b[1]) + pad];
};

const FRAME_GAP = 18;
const PAD = 4;

/** 그림 전체 배치: 장면을 옆으로 나란히 두고 사이에 화살표를 둔다. 모든 장면이 같은 축척·같은 바닥 높이를 쓴다 */
export function layoutFigure(fig: Figure): FigureLayout {
  const solved = fig.frames.map((p) => solvePose(p, fig.view));
  const j0 = solved[0]!;
  const frames: FrameLayout[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  let cursor = 0;
  const arrows: Pt[] = [];
  const groundSpans: [number, number][] = [];
  for (const j of solved) {
    const back: Shape[] = [];
    const front: Shape[] = [];
    for (const p of fig.props) {
      const s = propShapes(p, j, j0, fig.view);
      back.push(...s.back);
      front.push(...s.front);
    }
    const body = bodyShapes(j, fig.view);
    const shapes = [...back, ...body.far, ...body.mid, ...body.near, ...front];
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of shapes) {
      const [x0, y0, x1, y1] = shapeBox(s);
      lo = Math.min(lo, x0);
      hi = Math.max(hi, x1);
      minY = Math.min(minY, y0);
      maxY = Math.max(maxY, y1);
    }
    lo -= PAD;
    hi += PAD;
    if (frames.length > 0) {
      arrows.push([cursor + FRAME_GAP / 2, 0]);
      cursor += FRAME_GAP;
    }
    const dx = cursor - lo;
    frames.push({ joints: j, dx, shapes, minX: lo, maxX: hi });
    groundSpans.push([cursor, cursor + hi - lo]);
    cursor += hi - lo;
  }
  if (fig.ground) maxY = Math.max(maxY, GROUND + 2);
  minY -= PAD;
  maxY += PAD;
  const midY = (minY + maxY) / 2;
  return {
    viewBox: [0, round(minY), round(cursor), round(maxY - minY)],
    frames,
    arrows: arrows.map(([x]) => [x, midY]),
    ground: fig.ground ? GROUND : null,
    groundSpans,
  };
}

const round = (v: number) => Math.round(v * 10) / 10;
