import { ENTRY_BY_ID, type ExerciseId } from '@wom/core';

/** 카메라를 두는 쪽(운동 설정의 기본 보기) */
export type MapView = 'side' | 'front' | 'feet';
/** 위에서 볼 때의 몸 모양: 서거나 앉은 몸(머리·어깨만 보임), 누운 몸(길게), 철봉에 매달린 몸 */
export type MapPosture = 'upright' | 'lying' | 'hang';

/**
 * 누운 몸으로 그리는 운동. 판단은 운동 파일의 camera.lying이 한다(postureOf).
 * 이 모음은 옛 표 순서 그대로 손으로 적는다(고정 사진 catalog-app.json이 Set 순서를 찍는다. 카탈로그 순서와 다르다).
 * 들어 있는 운동이 camera.lying과 같은지는 시험(catalogDerived.test.ts)이 본다.
 */
export const LYING: ReadonlySet<ExerciseId> = new Set<ExerciseId>(['dumbbellBench', 'dumbbellFly', 'hipThrust', 'gluteBridge', 'pushup', 'plank', 'sidePlank', 'invertedRow']);

export function postureOf(id: ExerciseId, bar: boolean): MapPosture {
  if (bar) return 'hang';
  return ENTRY_BY_ID.get(id)?.camera?.lying ? 'lying' : 'upright';
}

const VIEW_WORD: Record<MapView, string> = { side: '옆에서', front: '정면에서', feet: '발 쪽에서' };
const POSTURE_WORD: Record<MapPosture, string> = { upright: '서서 하는 운동', lying: '누워서 하는 운동', hang: '철봉에 매달려 하는 운동' };

type Pt = [number, number];

/** 폰(세로 직사각형)과 카메라 시야(부채꼴). at은 폰 가운데, toward는 카메라가 보는 점 */
function Phone({ at, toward }: { at: Pt; toward: Pt }) {
  const ang = (Math.atan2(toward[1] - at[1], toward[0] - at[0]) * 180) / Math.PI;
  // 폰 화면이 사람을 향하게: 폰 긴 변이 보는 방향과 직각
  const rot = ang + 90;
  const dist = Math.hypot(toward[0] - at[0], toward[1] - at[1]) - 6;
  const half = dist * 0.45;
  return (
    <g transform={`translate(${at[0]} ${at[1]}) rotate(${rot})`}>
      <polygon className="pm-cone" points={`0,-4 ${-half},${-dist} ${half},${-dist}`} />
      <rect className="pm-phone" x={-12} y={-4} width={24} height={9} rx={2.5} />
      <circle className="pm-lens" cx={0} cy={-4} r={2} />
    </g>
  );
}

/**
 * 카메라 배치 안내 그림: 위에서 내려다본 바닥에 사람(보는 쪽 화살표)과 폰·카메라 시야를 그린다.
 * 사람은 늘 그림 오른쪽을 보고(누운 몸은 머리가 오른쪽), 폰 자리만 보기에 따라 바뀐다.
 */
export function PlacementMap({ view, posture, bench = false }: { view: MapView; posture: MapPosture; bench?: boolean }) {
  const label = `카메라 위치: ${VIEW_WORD[view]}, ${POSTURE_WORD[posture]}`;
  const center: Pt = [96, 60];
  const lying = posture === 'lying';
  // 폰 자리: 옆 = 몸 옆(그림 아래), 정면 = 사람이 보는 쪽(오른쪽), 발 쪽 = 누운 몸의 발 끝(왼쪽)
  const phoneAt: Pt = view === 'front' && !lying ? [182, 60] : view === 'feet' ? [16, 60] : [96, 122];
  const target: Pt = view === 'feet' ? [52, 60] : center;
  return (
    <svg className="placement-map" viewBox="0 0 200 136" role="img" aria-label={label} data-view={view} data-posture={posture}>
      <rect className="pm-floor" x={2} y={2} width={196} height={132} rx={10} />
      <text className="pm-caption" x={10} y={15}>위에서 본 모습</text>
      {/* 시야를 먼저 그려 사람과 화살표가 그 위에 보이게 한다 */}
      <Phone at={phoneAt} toward={target} />
      {lying ? (
        <g>
          {bench && <rect className="pm-bench" x={66} y={44} width={92} height={32} rx={4} />}
          {/* 다리(발이 왼쪽), 몸통, 머리 */}
          <line className="pm-limb" x1={92} y1={54} x2={50} y2={52} />
          <line className="pm-limb" x1={92} y1={66} x2={50} y2={68} />
          <rect className="pm-body-fill" x={86} y={46} width={52} height={28} rx={12} />
          <circle className="pm-head" cx={150} cy={60} r={11} />
          <text className="pm-caption pm-caption-near" x={142} y={88}>머리</text>
          <text className="pm-caption pm-caption-near" x={46} y={88}>발</text>
        </g>
      ) : (
        <g>
          {posture === 'hang' && <line className="pm-bar" x1={center[0] + 18} y1={22} x2={center[0] + 18} y2={98} />}
          {/* 위에서 본 사람: 어깨(긴 타원)와 머리, 머리 앞의 코가 보는 쪽 */}
          <ellipse className="pm-body-fill" cx={center[0]} cy={center[1]} rx={12} ry={30} />
          <circle className="pm-head" cx={center[0] + 2} cy={center[1]} r={12} />
          <polygon className="pm-head" points={`${center[0] + 12},${center[1] - 5} ${center[0] + 20},${center[1]} ${center[0] + 12},${center[1] + 5}`} />
          {posture === 'hang' && <text className="pm-caption pm-caption-near" x={center[0] + 23} y={26}>철봉</text>}
          {/* 보는 쪽(가슴·얼굴이 향하는 쪽) 화살표 */}
          <g className="pm-facing">
            <line x1={center[0] + 26} y1={center[1]} x2={center[0] + 52} y2={center[1]} />
            <polyline points={`${center[0] + 46},${center[1] - 6} ${center[0] + 53},${center[1]} ${center[0] + 46},${center[1] + 6}`} />
            <text className="pm-facing-label" x={center[0] + 24} y={center[1] - 10}>보는 쪽</text>
          </g>
        </g>
      )}
      {/* 폰 글자: 몸 옆(아래)에 있으면 폰 오른쪽, 앞·발 쪽이면 폰 아래 */}
      <text className="pm-phone-label" x={phoneAt[0] + (phoneAt[1] > 100 ? 16 : -6)} y={phoneAt[1] + (phoneAt[1] > 100 ? 4 : 26)}>
        폰
      </text>
    </svg>
  );
}
