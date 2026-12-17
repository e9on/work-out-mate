import { BackHandlerOn, useBackHandler } from '../platform/backButton';
import { Sheet } from './Sheet';
import { useEffect, useRef, useState } from 'react';
import { LM, type PoseFrame, type Routine } from '@wom/core';
import type { EngineView } from '../workout/engine';
import type { PoseSource } from '../ports/pose';
import type { MediaStore } from '../ports/mediaStore';
import { exerciseName, isUnilateralItem } from '../domain/format';
import { phraseFor } from '../domain/phrases';
import { updateSettings } from '../form/updateSettings';

export type WorkoutProps = {
  view: EngineView;
  routine: Routine;
  pose: PoseSource;
  /** 관절 오버레이 canvas 크기를 카메라 영상 크기에 맞추는 데 쓴다 */
  getVideo?: () => HTMLVideoElement | null;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onStop: () => void;
  /** 세트 끝 버튼(세트 중 active일 때만 보인다) */
  onEndSet: () => void;
  /** 있으면 관절선 켜기/끄기를 설정에 기억한다 */
  mediaStore?: MediaStore;
};

/** 관절선 켜기/끄기. 설정(poseOverlay, 없으면 켜짐)을 읽고, 누르면 최신 설정을 다시 읽어 합쳐 저장한다 */
function usePoseOverlaySetting(store: MediaStore | undefined): [boolean, () => void] {
  const [on, setOn] = useState(true);
  const touched = useRef(false);
  useEffect(() => {
    if (!store) return;
    let alive = true;
    store.getSettings().then(
      (s) => {
        // 읽는 사이에 사용자가 이미 눌렀으면 그 선택을 덮지 않는다
        if (alive && !touched.current) setOn(s.poseOverlay !== false);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [store]);
  const toggle = () => {
    touched.current = true;
    const next = !on;
    setOn(next);
    if (!store) return;
    updateSettings(store, (s) => ({ ...s, poseOverlay: next })).catch((e) => console.warn('관절선 설정 저장 실패', e));
  };
  return [on, toggle];
}

/**
 * 세트 중 화면: 관절 오버레이, 위 왼쪽 "{운동} {세트+1}/{세트 수}세트"와 세트 막대, 위 오른쪽 횟수 상자(또는 버틴 초),
 * 아래 상태 문구와 버튼. 가운데는 비워 내 자세가 보이게 한다.
 * 카메라 <video>는 WorkoutFlow가 늘 마운트해 두고, 이 화면은 그 위에 겹친다.
 */
export function Workout({ view, routine, pose, getVideo, onPause, onResume, onSkip, onStop, onEndSet, mediaStore }: WorkoutProps) {
  const [confirming, setConfirming] = useState(false);
  const [showPose, togglePose] = usePoseOverlaySetting(mediaStore);
  // 운동 중 폰 뒤로 가기: 바로 끝내지 않고 '그만하겠습니까?'를 묻는다
  useBackHandler(() => setConfirming(true));
  const hint = useLastHint(view, routine);
  const ex = routine.exercises[view.exerciseIndex];
  const set = view.set;
  const seconds = ex?.target.kind === 'seconds';
  // 한쪽 운동(운동과 도구로 판단, 바벨 컬은 아님)은 setIndex가 하위 세트 번호(왼쪽 짝수, 오른쪽 홀수)라 루틴 세트 번호와 쪽으로 푼다
  const unilateral = !!ex && isUnilateralItem(ex);
  const routineSet = unilateral ? Math.floor(view.setIndex / 2) : view.setIndex;
  const sideText = unilateral ? (view.setIndex % 2 === 0 ? ' 왼쪽' : ' 오른쪽') : '';

  let status = '';
  if (view.paused) status = '일시정지';
  else if (set?.setPhase === 'countdown' && set.countdownRemainingMs !== null) status = String(Math.ceil(set.countdownRemainingMs / 1000));
  else if (set?.setPhase === 'waitingReady' && set.waitingForBreak) status = '자세를 풀었다가 다시 잡으시길 바랍니다';
  else if (hint) status = hint;
  // 데드리프트는 바닥 자세에서 보정이 시작된다(선 자세로 기다리면 시작되지 않는다)
  else if (set?.setPhase === 'waitingReady') status = ex?.exercise === 'deadlift' ? '바를 잡고 바닥 자세를 잡으시길 바랍니다' : '준비 자세를 잡으시길 바랍니다';

  // 화면 읽기: "8/12"는 "목표 12회 중 8회", 초 운동은 "N초 버팀"으로 읽힌다
  const shown = seconds ? Math.floor((set?.heldMs ?? 0) / 1000) : (set?.count ?? 0);
  const countLabel = seconds ? `${shown}초 버팀` : ex?.target.kind === 'reps' ? `목표 ${ex.target.reps}회 중 ${shown}회` : `${shown}회`;

  return (
    <section className="workout" aria-label="운동">
      {showPose && <PoseOverlay pose={pose} getVideo={getVideo} />}
      <div className="hud-top">
        <div className="hud-set">
          <p className="hud-set-title">{ex ? `${exerciseName(ex)} ${routineSet + 1}/${ex.sets}세트${sideText}` : ''}</p>
          <div className="seg-bar" aria-hidden="true">
            {Array.from({ length: ex?.sets ?? 0 }, (_, i) => (
              <span key={i} className={`seg ${i < routineSet ? 'seg-done' : i === routineSet ? 'seg-current' : 'seg-todo'}`} />
            ))}
          </div>
          <button type="button" className="hud-pose-toggle" aria-label="관절선" aria-pressed={showPose} onClick={togglePose}>
            <svg className="hud-pose-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="12" cy="4.5" r="2.2" />
              <path d="M12 7v7M7 9.5l5 1.5 5-1.5M12 14l-3.5 6.5M12 14l3.5 6.5" />
            </svg>
            <span>{showPose ? '관절선 ON' : '관절선 OFF'}</span>
          </button>
        </div>
        <p className="hud-count" role="img" aria-label={countLabel}>
          <span className="num hud-num">{shown}</span>
          {seconds ? <span className="hud-goal">초</span> : ex?.target.kind === 'reps' && <span className="num hud-goal">{`/${ex.target.reps}`}</span>}
        </p>
      </div>
      <div className="hud-bottom">
        <p className="hud-status" aria-live="polite">
          {status}
        </p>
        {set?.setPhase === 'active' && (
          <button type="button" className="btn btn-primary hud-end-set" onClick={onEndSet}>
            세트 끝
          </button>
        )}
        <div className="hud-actions">
          {view.paused ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onResume}>
              다시 시작
            </button>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onPause}>
              일시정지
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onSkip}>
            건너뛰기
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirming(true)}>
            그만하기
          </button>
        </div>
      </div>

      {confirming && <BackHandlerOn onBack={() => setConfirming(false)} />}
      {confirming && (
        <Sheet labelledBy="stop-title">
          <p id="stop-title" className="sheet-title">
            운동을 그만하겠습니까? 지금까지 한 세트는 저장됩니다.
          </p>
          <div className="sheet-actions">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setConfirming(false);
                onStop();
              }}
            >
              그만하기
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
              계속하기
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

/**
 * lastEvents의 마지막 hint 진단 문구를 기억한다. 세트가 active로 바뀌면 지운다.
 * 렌더 중에 props 변화를 반영한다(effect를 기다리면 한 번 늦게 바뀐다).
 */
function useLastHint(view: EngineView, routine: Routine): string | null {
  const phase = view.set?.setPhase;
  const [st, setSt] = useState(() => ({ events: view.lastEvents, phase, hint: hintIn(view.lastEvents, routine, null) }));
  if (st.events === view.lastEvents && st.phase === phase) return st.hint;
  let hint = phase === 'active' && st.phase !== 'active' ? null : st.hint;
  if (st.events !== view.lastEvents) hint = hintIn(view.lastEvents, routine, hint);
  setSt({ events: view.lastEvents, phase, hint });
  return hint;
}

function hintIn(events: EngineView['lastEvents'], routine: Routine, prev: string | null): string | null {
  let h = prev;
  for (const e of events) if (e.type === 'set' && e.event.type === 'hint') h = phraseFor(e, { routine });
  return h;
}

// 관절을 잇는 선(한쪽씩)
const BONES: Array<[number, number]> = [
  [LM.L_SHOULDER, LM.R_SHOULDER],
  [LM.L_HIP, LM.R_HIP],
  [LM.L_SHOULDER, LM.L_ELBOW],
  [LM.L_ELBOW, LM.L_WRIST],
  [LM.R_SHOULDER, LM.R_ELBOW],
  [LM.R_ELBOW, LM.R_WRIST],
  [LM.L_SHOULDER, LM.L_HIP],
  [LM.R_SHOULDER, LM.R_HIP],
  [LM.L_HIP, LM.L_KNEE],
  [LM.L_KNEE, LM.L_ANKLE],
  [LM.R_HIP, LM.R_KNEE],
  [LM.R_KNEE, LM.R_ANKLE],
];
const POINTS = [...new Set(BONES.flat())];
const MIN_VISIBILITY = 0.5;
const FALLBACK_LINE = 'rgba(120, 220, 255, 0.9)';

/** pose.onFrame을 직접 구독해 관절 점과 선을 canvas에 그린다. 좌표는 그리기만 하고 저장하지 않는다 */
function PoseOverlay({ pose, getVideo }: { pose: PoseSource; getVideo?: () => HTMLVideoElement | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let ctx: CanvasRenderingContext2D | null | undefined;
    // canvas는 CSS 변수를 못 읽으니 강조색을 직접 읽는다. 비면(테스트 환경 등) 예전 색을 쓴다.
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || FALLBACK_LINE;
    return pose.onFrame((f) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      // jsdom처럼 2D context가 없으면 그리지 않는다(첫 프레임에 한 번만 묻는다).
      if (ctx === undefined) ctx = canvas.getContext('2d');
      if (!ctx) return;
      const video = getVideo?.();
      if (video && video.videoWidth > 0 && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      drawPose(ctx, canvas.width, canvas.height, f, accent);
    });
  }, [pose, getVideo]);

  return <canvas ref={canvasRef} className="pose-overlay mirror" width={480} height={640} aria-hidden="true" />;
}

function drawPose(ctx: CanvasRenderingContext2D, w: number, h: number, f: PoseFrame, lineColor: string): void {
  ctx.clearRect(0, 0, w, h);
  const lm = f.image;
  const ok = (i: number) => {
    const p = lm[i];
    return p !== undefined && p.visibility >= MIN_VISIBILITY;
  };
  ctx.lineWidth = Math.max(3, w / 120);
  ctx.strokeStyle = lineColor;
  ctx.beginPath();
  for (const [a, b] of BONES) {
    if (!ok(a) || !ok(b)) continue;
    ctx.moveTo(lm[a]!.x * w, lm[a]!.y * h);
    ctx.lineTo(lm[b]!.x * w, lm[b]!.y * h);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  const r = Math.max(4, w / 80);
  for (const i of POINTS) {
    if (!ok(i)) continue;
    ctx.beginPath();
    ctx.arc(lm[i]!.x * w, lm[i]!.y * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
