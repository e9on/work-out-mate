import { useEffect, useRef, useState } from 'react';
import { safetyNote, type ExerciseId, type Routine, type RoutineExercise } from '@wom/core';
import type { EngineView } from '../workout/engine';
import type { MediaStore } from '../ports/mediaStore';
import { equipmentOf, exerciseName, isUnilateralItem, variantOf } from '../domain/format';
import { ALTERNATING_FACING, leftFacing, shootFrom } from '../domain/phrases';
import { updateSettings } from '../form/updateSettings';

export type PlacementProps = { view: EngineView; routine: Routine; /** 있으면 스쿼트 측면 촬영 안내를 설정(영상 저장·본 횟수)에 맞춰 보이고, 운동별 "다시 보지 않기"를 쓴다 */ mediaStore?: MediaStore };

export const GUIDE_MAX_SEEN = 3;

const BAR_EXERCISES: ReadonlySet<ExerciseId> = new Set<ExerciseId>(['pullup', 'negative', 'deadHang', 'hangingKneeRaise']);

/**
 * 바닥·서서 하는 운동의 확인 항목. 폰 위치는 운동 설정의 기본 시점(옆·정면·발 쪽)을 따르고,
 * 한쪽 운동은 처음(왼쪽) 하위 세트에 카메라를 향할 쪽을 더한다.
 */
function floorChecks(ex: RoutineExercise): string[] {
  const id = ex.exercise;
  const from = shootFrom(id, equipmentOf(ex), variantOf(ex));
  const where = LOW_CAMERA[id]
    ? `${from} ${LOW_CAMERA[id]} 두시길 바랍니다`
    : from === '발 쪽에서' ? `${from} 벤치 높이에 두시길 바랍니다` : `${from} 허리 높이에 두시길 바랍니다`;
  const checks = [where, '머리부터 발끝까지 보이게 하시길 바랍니다'];
  if (variantOf(ex) === 'alternating') checks.push(ALTERNATING_FACING);
  else if (isUnilateralItem(ex)) checks.push(leftFacing(id));
  const extra = EXTRA_CHECKS[id];
  if (extra) checks.push(extra);
  return checks;
}

/** 폰을 허리 높이가 아니라 낮게 두는 운동(노르딕 컬은 앞으로 쓰러져 화면 아래로 나가기 쉽다) */
const LOW_CAMERA: Partial<Record<ExerciseId, string>> = { calfRaise: '낮게', nordicCurl: '낮고 멀리' };

/** 운동별로 더하는 자세·준비 안내(판정 기준 문서의 안내 문구). 안전 안내(safetyNote)는 따로 늘 보인다 */
const EXTRA_CHECKS: Partial<Record<ExerciseId, string>> = {
  shoulderPress: '등받이 있는 벤치에 앉아서 하시길 바랍니다',
  overheadPress: '랙 안에서 안전 바 높이를 맞추고 하시길 바랍니다',
  bulgarianSplitSquat: '균형을 잃기 쉬우니 가벼운 무게부터 시작하시길 바랍니다',
  hipThrust: '벤치나 원판이 엉덩이를 가리지 않게 하시길 바랍니다',
  invertedRow: '식탁 상판이나 바가 손목과 머리를 가리지 않게 하시길 바랍니다',
  calfRaise: '계단 턱에서 하면 난간이나 벽을 잡으시길 바랍니다',
  sidePlank: '어려우면 무릎을 굽혀 바닥에 대고 하시길 바랍니다',
};

/** 루틴 항목의 도구로 본 안전 안내. 알 수 없는 운동이면 없음 */
function safetyOf(ex: RoutineExercise | undefined): string | null {
  const eq = ex && equipmentOf(ex);
  return ex && eq ? safetyNote(ex.exercise, eq) : null;
}
const BAR_CHECKS = ['철봉과 손이 보이게 하시길 바랍니다'];

/**
 * 철봉 운동의 확인 항목. 턱걸이·네거티브·매달리기는 정면이라 철봉과 손만 말하고,
 * 행잉 니 레이즈는 측면(운동 설정의 기본 보기)이라 찍는 방향 줄을 더한다.
 */
function barChecks(ex: RoutineExercise): string[] {
  if (ex.exercise !== 'hangingKneeRaise') return BAR_CHECKS;
  return [...BAR_CHECKS, `${shootFrom(ex.exercise, equipmentOf(ex), variantOf(ex))} 철봉부터 발끝까지 보이게 두시길 바랍니다`];
}

export const isBarExercise = (id: ExerciseId) => BAR_EXERCISES.has(id);

/**
 * 운동별 카메라 배치 안내. Workout 화면 위에 겹쳐 보인다.
 * - 처음과 운동이 바뀔 때(exerciseIndex 변화 또는 lastEvents의 exerciseStart) 열린다.
 * - 세트가 countdown이나 active가 되면 닫힌다. 일시정지 중에는 그리지 않는다. "확인"으로 직접 닫을 수도 있다.
 * - 쉬는 시간에도 마운트를 유지해야 같은 운동의 다음 세트에서 다시 열리지 않는다(쉬는 시간에는 그리지 않는다).
 */
export function Placement({ view, routine, mediaStore }: PlacementProps) {
  const [open, setOpen] = useState(true);
  const [seen, setSeen] = useState<{ exerciseIndex: number; events: EngineView['lastEvents'] }>({
    exerciseIndex: view.exerciseIndex,
    events: view.lastEvents,
  });

  // 렌더 중에 props 변화를 반영한다(effect를 기다리면 한 프레임 늦게 열리고 닫힌다).
  if (seen.exerciseIndex !== view.exerciseIndex || seen.events !== view.lastEvents) {
    const changed =
      seen.exerciseIndex !== view.exerciseIndex ||
      (seen.events !== view.lastEvents && view.lastEvents.some((e) => e.type === 'exerciseStart'));
    setSeen({ exerciseIndex: view.exerciseIndex, events: view.lastEvents });
    if (changed && !open) setOpen(true);
  }
  const started = view.set?.setPhase === 'countdown' || view.set?.setPhase === 'active';
  if (open && started) setOpen(false);

  const ex = routine.exercises[view.exerciseIndex];

  // 운동별 "다시 보지 않기". 설정을 읽을 때까지(mediaStore가 있을 때) 그리지 않아 숨긴 운동의 안내가 깜빡이지 않게 한다.
  const [hidden, setHidden] = useState<ExerciseId[] | null>(mediaStore ? null : []);
  const [neverFor, setNeverFor] = useState<number | null>(null);
  useEffect(() => {
    if (!mediaStore) {
      setHidden([]);
      return;
    }
    let alive = true;
    mediaStore.getSettings().then(
      (s) => alive && setHidden(s.placementHidden ?? []),
      () => alive && setHidden([]),
    );
    return () => {
      alive = false;
    };
  }, [mediaStore]);

  // 안전 안내가 있는 운동은 "다시 보지 않기"로 숨겨도 안전 안내만 담은 카드를 보인다
  const safety = safetyOf(ex);
  const hiddenHere = !!ex && hidden !== null && hidden.includes(ex.exercise);
  const visible = open && !started && !view.paused && view.phase === 'set' && !!ex && hidden !== null && (!hiddenHere || !!safety);
  const onlySafety = hiddenHere && !!safety;
  const isSquat = ex?.exercise === 'squat';

  // 스쿼트 촬영 안내: 영상 저장이 켜져 있고 3번 미만 본 경우에만, 운동마다 한 번 보여 주며 본 횟수를 올린다
  const [guideFor, setGuideFor] = useState<number | null>(null);
  const counted = useRef(new Set<number>());
  const idx = view.exerciseIndex;
  useEffect(() => {
    if (!visible || onlySafety || !isSquat || !mediaStore || counted.current.has(idx)) return;
    counted.current.add(idx);
    mediaStore.getSettings().then(
      (s) => {
        if (!s.videoEnabled || s.guideSeen >= GUIDE_MAX_SEEN) return;
        setGuideFor(idx);
        return mediaStore.putSettings({ ...s, guideSeen: s.guideSeen + 1 });
      },
      () => undefined,
    ).catch(() => undefined);
  }, [visible, onlySafety, isSquat, mediaStore, idx]);

  const dismissGuide = () => {
    setGuideFor(null);
    if (!mediaStore) return;
    updateSettings(mediaStore, (s) => ({ ...s, guideSeen: GUIDE_MAX_SEEN })).catch(() => undefined);
  };

  /** 이 운동을 숨김에 넣고 저장한다. 최신 설정을 다시 읽어 합치며, 저장이 실패해도 안내는 이미 닫혀 있다. */
  const persistHidden = (id: ExerciseId) => {
    if (!mediaStore) return;
    setHidden((h) => (h && !h.includes(id) ? [...h, id] : h));
    updateSettings(mediaStore, (s) => {
      const prev = s.placementHidden ?? [];
      return { ...s, placementHidden: prev.includes(id) ? prev : [...prev, id] };
    }).catch((e) => console.warn('카메라 배치 안내 숨김을 저장하지 못했습니다', e));
  };

  const confirm = () => {
    setOpen(false);
    if (ex && mediaStore && neverFor === idx) persistHidden(ex.exercise);
  };

  // 체크한 채 확인 없이 세트가 시작돼 자동으로 닫혀도 체크를 잃지 않는다(이미 숨겼으면 건너뜀)
  useEffect(() => {
    if (started && ex && mediaStore && neverFor === idx && hidden && !hidden.includes(ex.exercise)) persistHidden(ex.exercise);
  }, [started]);

  // 일시정지 중에는 그리지 않는다("다시 시작" 버튼을 가리지 않게). open은 그대로 두어 다시 시작한 뒤 waitingReady면 다시 보인다.
  if (!visible || !ex) return null;
  const bar = isBarExercise(ex.exercise);

  return (
    <div className="placement" role="region" aria-label="카메라 배치 안내">
      <div className="placement-card panel">
        <p className="label placement-label">다음 운동</p>
        <h2 className="placement-title">{exerciseName(ex)}</h2>
        {safety && (
          <p className="placement-safety" role="note" aria-label="안전 안내">
            {safety}
          </p>
        )}
        {!onlySafety && (bar ? <BarSilhouette /> : <FloorSilhouette />)}
        {!onlySafety && (
          <ul className="placement-checks">
            {(bar ? barChecks(ex) : floorChecks(ex)).map((t) => (
              <li key={t}>
                <span className="placement-check" aria-hidden="true">✓</span>
                {t}
              </li>
            ))}
          </ul>
        )}
        {!onlySafety && isSquat && guideFor === idx && (
          <div className="placement-guide">
            <ul>
              <li>폰을 몸 바로 옆(측면), 허리 높이에 두시길 바랍니다.</li>
              <li>머리부터 발끝까지 여유 있게 나오게 하시길 바랍니다.</li>
              <li>무릎이 보이는 옷(반바지나 붙는 바지)을 입고, 신발은 평소대로 신으시길 바랍니다.</li>
              <li>팔은 앞으로 뻗거나 가슴 앞에 모으시길 바랍니다.</li>
            </ul>
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissGuide}>
              이 설명 닫기
            </button>
          </div>
        )}
        <button type="button" className="btn btn-primary" onClick={confirm}>
          확인
        </button>
        {mediaStore && !onlySafety && (
          <label className="placement-never">
            <input type="checkbox" checked={neverFor === idx} onChange={(e) => setNeverFor(e.target.checked ? idx : null)} />
            <span>다시 보지 않기</span>
          </label>
        )}
      </div>
    </div>
  );
}

/** 옆에서 본 사람(바닥 운동)과 옆에 놓인 휴대폰 */
function FloorSilhouette() {
  return (
    <svg className="silhouette" viewBox="0 0 200 140" aria-hidden="true">
      <line className="sil-ground" x1="10" y1="130" x2="190" y2="130" />
      <circle className="sil-body sil-head" cx="70" cy="28" r="10" />
      <line className="sil-body" x1="70" y1="38" x2="70" y2="82" />
      <line className="sil-body" x1="70" y1="48" x2="92" y2="66" />
      <line className="sil-body" x1="70" y1="82" x2="82" y2="106" />
      <line className="sil-body" x1="82" y1="106" x2="72" y2="130" />
      <rect className="sil-phone" x="160" y="90" width="16" height="28" rx="3" />
      <line className="sil-sight" x1="160" y1="100" x2="100" y2="70" />
    </svg>
  );
}

/** 철봉에 매달린 사람과 앞에 놓인 휴대폰 */
function BarSilhouette() {
  return (
    <svg className="silhouette" viewBox="0 0 200 140" aria-hidden="true">
      <line className="sil-bar" x1="30" y1="14" x2="130" y2="14" />
      <line className="sil-body" x1="68" y1="14" x2="74" y2="40" />
      <line className="sil-body" x1="92" y1="14" x2="86" y2="40" />
      <circle className="sil-body sil-head" cx="80" cy="44" r="9" />
      <line className="sil-body" x1="80" y1="53" x2="80" y2="96" />
      <line className="sil-body" x1="80" y1="96" x2="74" y2="130" />
      <line className="sil-body" x1="80" y1="96" x2="86" y2="130" />
      <rect className="sil-phone" x="160" y="90" width="16" height="28" rx="3" />
      <line className="sil-sight" x1="160" y1="100" x2="96" y2="20" />
    </svg>
  );
}
