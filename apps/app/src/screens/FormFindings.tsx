import { useCallback, useEffect, useRef, useState } from 'react';
import { EXERCISES, registerBuiltinSpecs, specFor, type Equipment, type ExerciseId, type SetLog, type Variant, type WorkoutSession } from '@wom/core';
import type { AnalysisQueue } from '../form/analysisQueue';
import type { RepLabel, SetAnalysis, SetKey } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';
import { exerciseName, setTitle as setNameWithExercise } from '../domain/format';
import { ANALYZING_SET, FINDING_PHRASES, NO_FINDINGS, REASON_PHRASES, analyzingText, findingLine, isAdviceNote, notePhrase, unjudgedText } from '../domain/formPhrases';
import { setKey as makeSetKey } from '../form/types';
import { setEquipment, setVariant } from '../form/setEquipment';
import { SHALLOW_LABEL, summarizeFindings, summaryHint, type FindingSummaryRow } from '../domain/findingSummary';
import { withVerdict } from '../domain/repLabel';
import { judgementView } from '../domain/judgementView';
import { JudgementFindings } from './JudgementFindings';

/** 요약 줄. judgeId가 있으면 스쿼트 외 운동의 판정 항목 줄이다 */
type SummaryRow = FindingSummaryRow & { judgeId?: string };

/** 스쿼트가 아니고 공통 판정 결과가 있는 분석이면 그 운동 id */
const judgedExercise = (a: SetAnalysis | undefined, log: SetLog | undefined): string | null => {
  const ex = log?.exercise ?? a?.judgement?.exercise;
  return a?.judgement && ex && ex !== 'squat' ? ex : null;
};

export type FormFindingsProps = {
  store: MediaStore;
  queue?: AnalysisQueue;
  sessionId: string;
  session: WorkoutSession;
  onPlay?: (setKey: SetKey, index: number) => void;
  /** 값이 바뀌면 라벨을 저장소에서 다시 읽는다(재생 화면이 닫힌 뒤 갱신용) */
  reloadKey?: number;
};

type Data = {
  analyses: SetAnalysis[];
  labels: Map<string, RepLabel>;
  videoTotal: number;
  videoStart: Map<SetKey, number>;
};

/** `${sessionId}/${exerciseIndex}/${setIndex}`에서 뒤의 두 숫자 */
function parseKey(key: SetKey): [number, number] {
  const p = key.split('/');
  return [Number(p[p.length - 2]), Number(p[p.length - 1])];
}

/**
 * 자세 분석 지적 목록. 녹화를 켜지 않은 세션은 아무것도 그리지 않는다.
 * 세트는 기록의 스쿼트 세트(반복 1회 이상)와 분석·영상이 있는 세트를 합쳐 그린다.
 * 녹화가 실패해 영상도 분석도 없는 세트는 "영상 없음" 사유를 보인다.
 */
export function FormFindings({ store, queue, sessionId, session, onPlay, reloadKey }: FormFindingsProps) {
  const [data, setData] = useState<Data | null>(null);
  const [saveError, setSaveError] = useState(false);
  /** 저장이 끝나기 전 연속 클릭에도 최신 라벨을 합치려고 렌더 밖에서 들고 있는다 */
  const labelsRef = useRef<Map<string, RepLabel>>(new Map());

  const load = useCallback(async (): Promise<Data | null> => {
    const meta = await store.getCaptureMeta(sessionId);
    if (!meta || !meta.videoEnabled) return null;
    const [analyses, labels, keys] = await Promise.all([store.listAnalyses(sessionId), store.listLabels(sessionId), store.listVideoKeys()]);
    const mine = keys.filter((k) => k.startsWith(`${sessionId}/`));
    const videoStart = new Map<SetKey, number>();
    for (const k of mine) {
      const v = await store.getVideo(k);
      if (v) videoStart.set(k, v.startedAt);
    }
    const sorted = [...analyses].sort((a, b) => {
      const [ae, as] = parseKey(a.key);
      const [be, bs] = parseKey(b.key);
      return ae - be || as - bs;
    });
    return { analyses: sorted, labels: new Map(labels.map((l) => [l.key, l])), videoTotal: mine.length, videoStart };
  }, [store, sessionId]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      load().then(
        (d) => {
          if (!alive) return;
          if (d) labelsRef.current = d.labels;
          setData(d);
        },
        () => undefined,
      );
    };
    refresh();
    const off = queue?.onProgress((sid) => {
      if (sid === sessionId) refresh();
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [load, queue, sessionId, reloadKey]);

  if (!data) return null;

  const videoKeys = new Set(data.videoStart.keys());
  const done = data.analyses.filter((a) => videoKeys.has(a.key)).length;

  const vote = async (a: SetAnalysis, index: number, kind: string, agree: boolean) => {
    const key = `${a.key}#${index}`;
    // 재생 화면 등 다른 곳이 저장한 최신 라벨을 덮어쓰지 않도록 저장 직전에 저장소를 읽는다
    const fresh = (await store.listLabels(sessionId).catch(() => [] as RepLabel[])).find((l) => l.key === key);
    const cur = labelsRef.current.get(key);
    const old = fresh && (!cur || fresh.updatedAt > cur.updatedAt) ? fresh : cur;
    const label = withVerdict(old, { sessionId, setKey: a.key, index }, kind, agree);
    const apply = (l: RepLabel | undefined) => {
      const next = new Map(labelsRef.current);
      if (l) next.set(key, l);
      else next.delete(key);
      labelsRef.current = next;
      setData((d) => (d ? { ...d, labels: next } : d));
    };
    setSaveError(false);
    apply(label);
    store.putLabel(label).catch((e) => {
      console.warn('라벨 저장 실패', e);
      // 그 사이 같은 반복의 다른 지적에 판정이 더해졌을 수 있어 이 지적의 판정만 되돌린다
      const cur = labelsRef.current.get(key);
      const rest = (cur?.verdicts ?? []).filter((v) => v.kind !== kind);
      const before = old?.verdicts.find((v) => v.kind === kind);
      const verdicts = before ? [...rest, before] : rest;
      apply(cur && (verdicts.length > 0 || old) ? { ...cur, verdicts } : undefined);
      setSaveError(true);
    });
  };

  const byKey = new Map(data.analyses.map((a) => [a.key, a]));
  const keys = new Set<SetKey>([...byKey.keys(), ...videoKeys]);
  // 기록에서 녹화 대상(판정 설정이 있는 운동) 세트도 넣는다: 녹화가 실패한 세트에 "영상 없음"을 보이려고
  registerBuiltinSpecs(); // 멱등
  for (const l of session.sets) {
    if (specFor(l.exercise, logEquipment(l), logVariant(l)) && (l.count >= 1 || l.heldMs > 0)) keys.add(makeSetKey(sessionId, l.exerciseIndex, l.setIndex));
  }
  const logOf = (key: SetKey) => {
    const [e, i] = parseKey(key);
    return session.sets.find((x) => x.exerciseIndex === e && x.setIndex === i);
  };
  const ordered = [...keys].sort((x, y) => {
    const [xe, xs] = parseKey(x);
    const [ye, ys] = parseKey(y);
    return xe - ye || xs - ys;
  });
  if (ordered.length === 0) return null;

  // 요약 판: 종류별 합계와, 분석한 반복 중 지적 없는 반복 수(판정 못 한 반복은 뺀다)
  const doneAll = data.analyses.filter((a) => a.status === 'done');
  // 스쿼트(옛 지적·조언)와 스쿼트 외(공통 판정)를 나눈다
  const doneAnalyses = doneAll.filter((a) => judgedExercise(a, logOf(a.key)) === null);
  const judgedAnalyses = doneAll.filter((a) => judgedExercise(a, logOf(a.key)) !== null);
  const rows: SummaryRow[] = [...summarizeFindings(doneAnalyses, (k) => parseKey(k)[1] + 1), ...summarizeJudgements(judgedAnalyses, logOf)].sort(
    (x, y) => y.count - x.count || x.label.localeCompare(y.label, 'ko'),
  );
  // 깊이 부족은 findings가 아니라 notes.shallow(count)로만 나오므로 세트마다 그 수를 뺀다
  const goodReps = doneAnalyses.reduce((n, a) => {
    const flagged = new Set(a.findings.map((f) => f.index));
    const clean = a.metrics.filter((m) => m.skipped === null && !flagged.has(m.index)).length;
    const shallow = a.notes.reduce((c, note) => (note.kind === 'shallow' ? c + note.count : c), 0);
    return n + Math.max(0, clean - shallow);
  }, 0) + judgedAnalyses.reduce((n, a) => n + goodJudgedReps(a), 0);
  const firstRepOf = (key: SetKey): number => {
    const [e, i] = parseKey(key);
    const reps = session.sets.find((s) => s.exerciseIndex === e && s.setIndex === i)?.reps;
    return reps && reps.length > 0 ? Math.min(...reps.map((r) => r.index)) : 1;
  };
  /** 요약 줄의 보기 대상: topKey 세트에서 그 줄의 종류가 있고 영상이 있는 분석 */
  const findTarget = (r: SummaryRow) =>
    r.judgeId !== undefined
      ? judgedAnalyses.find((x) => x.reason !== 'noVideo' && x.key === r.topKey)
      : doneAnalyses.find(
      (x) =>
        x.reason !== 'noVideo' &&
        x.key === r.topKey &&
        (x.findings.some((f) => r.kinds.includes(f.kind)) || (r.kinds.includes('shallow') && x.notes.some((n) => n.kind === 'shallow'))),
    );
  const openRow = (r: SummaryRow) => {
    const a = findTarget(r);
    if (!a || !onPlay) return;
    if (r.judgeId !== undefined) {
      const hits = a.judgement?.checks.find((c) => c.id === r.judgeId)?.hitIndexes ?? [];
      onPlay(a.key, hits.length > 0 ? Math.min(...hits) : firstRepOf(a.key));
      return;
    }
    const idx = a.findings.filter((f) => r.kinds.includes(f.kind)).map((f) => f.index);
    onPlay(a.key, idx.length > 0 ? Math.min(...idx) : firstRepOf(a.key));
  };
  const summary =
    rows.length > 0 || goodReps > 0 ? (
      <div className="panel form-summary">
        {rows.map((r) => {
          const shallow = r.label === SHALLOW_LABEL;
          return (
            <div className="form-summary-row" key={r.label}>
              <span className={`form-dot ${shallow ? 'form-dot-warn' : 'form-dot-danger'}`} aria-hidden="true" />
              <span className="form-summary-text">
                <span className="form-summary-head">
                  <b>{r.label}</b> <span className="num">{r.count}</span>회
                </span>
                <span className="label form-summary-hint">{summaryHint(r)}</span>
              </span>
              {onPlay && findTarget(r) && (
                <button type="button" className="btn btn-ghost btn-sm form-summary-open" aria-label={`${r.label} 보기`} onClick={() => openRow(r)}>
                  보기 ›
                </button>
              )}
            </div>
          );
        })}
        {goodReps > 0 && <p className="form-summary-good">나머지 {goodReps}회는 좋았습니다</p>}
      </div>
    ) : null;

  const sections = ordered.map((key) => {
    const a = byKey.get(key);
    const [exerciseIndex, setIndex] = parseKey(key);
    const log = session.sets.find((s) => s.exerciseIndex === exerciseIndex && s.setIndex === setIndex);
    const setTitle = log
      ? `${setNameWithExercise(log, setIndex)}  ${log.target.kind === 'seconds' ? `${Math.round(log.heldMs / 1000)}초` : `${log.count}회`}${log.endReason === 'target' ? '  ✓ 목표 달성' : ''}`
      : `${setIndex + 1}세트`;
    let body;
    if (!a) {
      // 영상이 있으면 분석을 기다리는 중, 없으면 녹화가 안 된 것이다
      body = videoKeys.has(key) ? <p className="form-progress">{ANALYZING_SET}</p> : <p className="form-reason">{REASON_PHRASES.noVideo}</p>;
    } else {
      // 영상이 정리된 뒤에도 시각을 보이려고 분석에 남긴 시작 시각을 먼저 쓴다(옛 분석은 영상에서)
      const videoStart = a.videoStartedAt ?? data.videoStart.get(key);
      const findings = [...a.findings].sort((x, y) => x.index - y.index);
      const judged = a.metrics.filter((m) => m.skipped === null).length;
      const unjudged = a.metrics.length - judged;
      let content;
      const judgedEx = judgedExercise(a, log);
      if (a.status === 'failed') {
        content = <p className="form-reason">{a.reason ? REASON_PHRASES[a.reason] : REASON_PHRASES.error}</p>;
      } else if (judgedEx !== null && a.judgement) {
        content = (
          <JudgementFindings
            analysis={a}
            view={judgementView(a.judgement, logEquipment(log, a.judgement.exercise), logVariant(log, a.judgement.exercise))}
            exercise={judgedEx}
            equipment={logEquipment(log, judgedEx)}
            variant={logVariant(log, judgedEx)}
            log={log}
            videoStart={videoStart}
            labels={data.labels}
            onPlay={onPlay}
            onVote={(index, id, agree) => void vote(a, index, id, agree)}
          />
        );
      } else if (a.metrics.length > 0 && judged === 0) {
        // 깊이 조언은 운동 중 3D 값으로 만들어 2D 사람 인식 실패와 무관하므로 문구 아래에 그대로 보인다(설계 2절)
        content = (
          <>
            <p className="form-reason">{REASON_PHRASES.noPerson}</p>
            {a.notes.map((n) => (
              <p className="form-note" key={n.kind}>
                <span className="form-icon form-icon-info" aria-hidden="true">ⓘ</span> {notePhrase(n)}
              </p>
            ))}
          </>
        );
      } else {
        content = (
          <>
            {findings.length === 0 && !a.notes.some(isAdviceNote) && <p className="form-none">{NO_FINDINGS}</p>}
            {findings.map((f) => {
              const startT = log?.reps?.find((r) => r.index === f.index)?.startT;
              const offset = startT !== undefined && videoStart !== undefined ? (startT - videoStart) / 1000 : null;
              const verdict = data.labels.get(`${a.key}#${f.index}`)?.verdicts.find((v) => v.kind === f.kind);
              return (
                <div className="form-finding" key={`${f.index}-${f.kind}`}>
                  <span className="form-finding-main">
                    <span className="form-icon form-icon-warn" aria-hidden="true">⚠</span>
                    <span className="form-finding-text">{findingLine(f.index, offset, FINDING_PHRASES[f.kind])}</span>
                  </span>
                  {/* 영상이 정리됐어도 재생 화면이 클립 재생이나 삭제 안내를 맡는다 */}
                  {onPlay && (
                    <button type="button" className="btn btn-ghost btn-sm form-play" aria-label={`${f.index}번째 다시 보기`} onClick={() => onPlay(a.key, f.index)}>
                      ▶
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm form-vote" aria-pressed={verdict?.agree === true} onClick={() => void vote(a, f.index, f.kind, true)}>
                    맞음
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm form-vote" aria-pressed={verdict?.agree === false} onClick={() => void vote(a, f.index, f.kind, false)}>
                    틀림
                  </button>
                </div>
              );
            })}
            {a.notes.map((n) => (
              <p className="form-note" key={n.kind}>
                <span className="form-icon form-icon-info" aria-hidden="true">ⓘ</span> {notePhrase(n)}
              </p>
            ))}
            {unjudged > 0 && <p className="form-reason">{unjudgedText(unjudged)}</p>}
          </>
        );
      }
      // 지적이 없던 반복에도 놓친 오류·정상 표시를 붙일 수 있게 첫 반복부터 연다(설계 6.2)
      const firstRep = log?.reps && log.reps.length > 0 ? Math.min(...log.reps.map((r) => r.index)) : 1;
      body = (
        <>
          {content}
          {onPlay && a.reason !== 'noVideo' && (
            <button type="button" className="btn btn-ghost btn-sm form-watch" onClick={() => onPlay(a.key, firstRep)}>
              영상 보기
            </button>
          )}
        </>
      );
    }
    return (
      <div className="form-set" key={key}>
        <h3 className="form-set-title">{setTitle}</h3>
        {body}
      </div>
    );
  });

  return (
    <section className="form-findings" aria-label="자세 분석">
      <h2 className="form-title">자세 분석</h2>
      {done < data.videoTotal && <p className="form-progress">{analyzingText(done, data.videoTotal)}</p>}
      {saveError && <p className="form-error" role="alert">저장하지 못했습니다</p>}
      {summary}
      {sections}
    </section>
  );
}

/** 판정 줄의 운동 이름(도구 붙은 이름). 알 수 없는 운동 id면 undefined(설정 이름이나 id로 대신한다) */
function exerciseNameOf(exercise: string, log: SetLog | undefined): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(EXERCISES, exercise)) return undefined;
  return exerciseName({ exercise: exercise as ExerciseId, equipment: logEquipment(log, exercise), variant: logVariant(log, exercise) });
}

/** 세트 기록의 도구. 기록이 없거나 판정 결과와 운동이 다르면 undefined(도구로 거르지 않는다) */
function logEquipment(log: SetLog | undefined, exercise?: string): Equipment | undefined {
  if (!log || (exercise !== undefined && log.exercise !== exercise)) return undefined;
  return setEquipment(log);
}

/** 세트 기록의 방식. 기록이 없거나 판정 결과와 운동이 다르면 undefined(방식으로 바꾸지 않는다) */
function logVariant(log: SetLog | undefined, exercise?: string): Variant | undefined {
  if (!log || (exercise !== undefined && log.exercise !== exercise)) return undefined;
  return setVariant(log);
}

/** 스쿼트 외 운동의 판정(judge) 항목을 "운동 이름 + 항목 이름" 줄로 묶는다. 세트 번호는 세트 키의 뒤 숫자 */
function summarizeJudgements(analyses: SetAnalysis[], logOf: (key: SetKey) => SetLog | undefined): SummaryRow[] {
  registerBuiltinSpecs(); // 멱등
  const byLabel = new Map<string, { id: string; sets: Map<SetKey, number> }>();
  for (const a of analyses) {
    const j = a.judgement;
    if (!j) continue;
    const spec = specFor(j.exercise, logEquipment(logOf(a.key), j.exercise), logVariant(logOf(a.key), j.exercise));
    for (const c of j.checks) {
      if (c.tier !== 'judge' || !c.hit) continue;
      const n = Math.max(1, c.hitIndexes.length);
      const label = `${exerciseNameOf(j.exercise, logOf(a.key)) ?? spec?.label ?? j.exercise} ${spec?.checks.find((x) => x.id === c.id)?.label ?? c.id}`;
      const row = byLabel.get(label) ?? { id: c.id, sets: new Map<SetKey, number>() };
      row.sets.set(a.key, (row.sets.get(a.key) ?? 0) + n);
      byLabel.set(label, row);
    }
  }
  const setNo = (k: SetKey) => parseKey(k)[1] + 1;
  return [...byLabel].map(([label, { id, sets }]) => {
    let topKey = '' as SetKey;
    let top = 0;
    let count = 0;
    for (const [key, n] of [...sets].sort((x, y) => setNo(x[0]) - setNo(y[0]) || (x[0] < y[0] ? -1 : 1))) {
      count += n;
      if (n > top) {
        top = n;
        topKey = key;
      }
    }
    return { label, kinds: [], count, topSet: setNo(topKey), topKey, setsWithAny: sets.size, judgeId: id };
  });
}

/** 판정(judge) 항목을 모두 판정했고 하나도 안 걸린 반복 수. 판정 항목이 없는 운동(매달리기)은 0 */
function goodJudgedReps(a: SetAnalysis): number {
  const judges = (a.judgement?.checks ?? []).filter((c) => c.tier === 'judge');
  if (judges.length === 0) return 0;
  const flagged = new Set(judges.flatMap((c) => c.hitIndexes));
  return (a.items ?? []).filter((it) => !flagged.has(it.index) && judges.every((c) => it.values[c.id] !== null && it.values[c.id] !== undefined)).length;
}
