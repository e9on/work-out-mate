import { computeRepItems, judgeSet, refineRepTimings, registerBuiltinSpecs, specFor, type SetJudgement, type FindingKind, type KpFrame, type RepItem, type RepTiming, type SquatRepMetrics, type View } from '@wom/core';
import type { MediaStore } from '../ports/mediaStore';
import type { Storage } from '../ports/storage';
import { repsForSet } from './setReps';
import { setEquipment, setVariant } from './setEquipment';
import { setKey, type RepLabel } from './types';

export type CameraAngle = '45deg' | 'side';
/**
 * 스쿼트 촬영 안내를 대각선(45도)에서 측면으로 바꾼 시각(2026-12-03 00:00 KST). 세션에 각도를 저장하지 않으므로
 * 이 시각 전에 시작한 세션은 45도, 이후는 측면으로 본다.
 */
export const SIDE_VIEW_SINCE = Date.UTC(2026, 11, 2, 15, 0, 0);
export const cameraAngleAt = (startedAt: number): CameraAngle => (startedAt >= SIDE_VIEW_SINCE ? 'side' : '45deg');

export type ExportRow = {
  source: 'own-app';
  consentAgreed: true;
  consentVersion: string;
  exercise: string;
  view: View;
  sessionId: string;
  recordedAt: number;
  exerciseIndex: number;
  setIndex: number;
  /** 한쪽 운동 하위 세트의 쪽(SetLog.side). 양쪽 운동은 없다 */
  side?: 'left' | 'right';
  index: number;
  rep: RepTiming;
  cameraAngle: CameraAngle;
  model: 'rtmpose-m-halpe26';
  appVersion: string;
  /** 반복 [startT-500, endT+500] 구간의 관절점 */
  frames: KpFrame[];
  /** 스쿼트만 있다. 다른 운동은 null */
  metrics: SquatRepMetrics | null;
  /** 공통 판정 엔진의 그 반복 항목 값. 옛 분석은 frames로 즉석 계산하고, 계산할 수 없으면 null */
  items: RepItem | null;
  /** 그 반복이 걸린 항목 id */
  checks: string[];
  findings: FindingKind[];
  uncertain: boolean;
  label: Omit<RepLabel, 'key' | 'sessionId' | 'setKey'> | null;
};

export interface ExportFile {
  /** 저장하고, 저장 위치를 한국어로 설명해 돌려준다 */
  save(name: string, text: string): Promise<string>;
}

const PAD_MS = 500;
const NOTHING = '내보낼 기록이 없습니다';
const FAILED = '내보내지 못했습니다. 다시 시도해 주시길 바랍니다.';

export async function buildExportRows(deps: { storage: Storage; store: MediaStore; appVersion: string }): Promise<ExportRow[]> {
  registerBuiltinSpecs(); // 멱등
  const { storage, store, appVersion } = deps;
  const rows: ExportRow[] = [];
  for (const session of await storage.listSessions()) {
    const meta = await store.getCaptureMeta(session.id);
    if (!meta || meta.consentAgreed !== true) continue;
    const analyses = new Map((await store.listAnalyses(session.id)).map((a) => [a.key, a]));
    const labels = new Map((await store.listLabels(session.id)).map((l) => [l.key, l]));
    for (const set of session.sets) {
      const spec = specFor(set.exercise, setEquipment(set), setVariant(set));
      if (!spec) continue;
      // 버티기(매달리기)는 세트 전체를 가짜 반복 하나로 낸다(눈금 맞춤에 쓰도록 rep 필드에 넣는다)
      const setReps = repsForSet(spec, set);
      if (setReps.length === 0) continue;
      const key = setKey(session.id, set.exerciseIndex, set.setIndex);
      const analysis = analyses.get(key);
      if (!analysis || analysis.status !== 'done') continue;
      const isSquat = set.exercise === 'squat';
      // 옛 스쿼트 분석에는 view가 없다. 45도로 찍은 옛 세션은 cameraAngle과 맞게 diag45로 채운다
      const view: View = analysis.view ?? (isSquat && cameraAngleAt(session.startedAt) === '45deg' ? 'diag45' : spec.defaultView);
      // 옛 분석(items 없음)은 세트 단위로 한 번 즉석 계산한다. 실패해도 내보내기는 계속한다
      let items: RepItem[] | null = analysis.items ?? null;
      let judgement: SetJudgement | undefined = analysis.judgement;
      if (!items && analysis.frames.length > 0) {
        try {
          // 분석 대기열과 같게 스쿼트가 아니면 다듬은 시각으로 판정한다. 행의 rep 필드는 원래 카운터 값을 둔다
          const judgedReps = isSquat ? setReps : refineRepTimings(spec, analysis.frames, setReps);
          items = computeRepItems(spec, view, analysis.frames, judgedReps);
          judgement ??= judgeSet(spec, view, items, analysis.frames, judgedReps);
        } catch (e) {
          console.warn('옛 분석 항목 계산 실패', e);
          items = null;
        }
      }
      for (const rep of setReps) {
        const metrics = isSquat ? (analysis.metrics.find((m) => m.index === rep.index) ?? null) : null;
        if (isSquat && !metrics) continue;
        const l = labels.get(`${key}#${rep.index}`);
        let label: ExportRow['label'] = null;
        if (l) {
          const { key: _k, sessionId: _s, setKey: _sk, ...rest } = l;
          label = rest;
        }
        rows.push({
          source: 'own-app',
          consentAgreed: true,
          consentVersion: meta.consentVersion ?? '',
          exercise: set.exercise,
          view,
          sessionId: session.id,
          recordedAt: session.startedAt,
          exerciseIndex: set.exerciseIndex,
          setIndex: set.setIndex,
          ...(set.side ? { side: set.side } : {}),
          index: rep.index,
          rep,
          cameraAngle: cameraAngleAt(session.startedAt),
          model: analysis.model,
          appVersion,
          frames: analysis.frames.filter((f) => f.t >= rep.startT - PAD_MS && f.t <= rep.endT + PAD_MS),
          metrics,
          items: items?.find((it) => it.index === rep.index) ?? null,
          checks: (judgement?.checks ?? []).filter((c) => c.hitIndexes.includes(rep.index)).map((c) => c.id),
          findings: analysis.findings.filter((f) => f.index === rep.index).map((f) => f.kind),
          uncertain: analysis.uncertain.includes(rep.index),
          label,
        });
      }
    }
  }
  return rows;
}

/** 한 줄에 한 행(JSON Lines). 행이 있으면 끝에 줄바꿈이 붙는다. */
export function toJsonl(rows: ExportRow[]): string {
  return rows.map((r) => `${JSON.stringify(r)}\n`).join('');
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function exportFileName(d: Date): string {
  return `wom-train-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.jsonl`;
}

/** 내보내기 한 번. 화면에 보여 줄 한국어 결과 문구를 돌려준다(예외를 던지지 않는다). */
export async function runExport(deps: {
  storage: Storage;
  store: MediaStore;
  appVersion: string;
  file: ExportFile;
  now?: () => Date;
}): Promise<string> {
  try {
    const rows = await buildExportRows(deps);
    if (rows.length === 0) return NOTHING;
    const where = await deps.file.save(exportFileName((deps.now ?? (() => new Date()))()), toJsonl(rows));
    return `${rows.length}개 반복을 내보냈습니다. ${where}`;
  } catch {
    return FAILED;
  }
}
