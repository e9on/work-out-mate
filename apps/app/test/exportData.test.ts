import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSpec, type ExerciseSpec, type KpFrame, type SetLog, type WorkoutSession } from '@wom/core';
import { __resetSpecsForTest } from '../../../packages/core/src/form/spec';
import { elbowFrame } from '../../../packages/core/test/helpers/elbowFrames';
import { SIDE_VIEW_SINCE, buildExportRows, cameraAngleAt, exportFileName, runExport, toJsonl } from '../src/form/exportData';
import type { ExportFile } from '../src/ports/exportFile';
import { setKey, type RepLabel, type SetAnalysis } from '../src/form/types';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { makeSession, makeSetLog } from './fixtures';

/** 앞으로도 등록될 일 없는 가짜 운동 id(설정이 없는 운동의 대리) */
const NOT_AN_EXERCISE = 'notAnExercise' as never;

const frame = (t: number): KpFrame => ({ t, kps: [] }) as unknown as KpFrame;

function mkSession(id: string, startedAt: number): WorkoutSession {
  const set = makeSetLog({
    exercise: 'squat', exerciseIndex: 0, setIndex: 0, startT: startedAt, endT: startedAt + 30_000, count: 2, heldMs: 0,
    negativeDescentMs: [], endReason: 'button', restTakenMs: null, target: { kind: 'reps', value: 2 } as never,
    reps: [
      { index: 0, startT: 1000, bottomT: 1500, endT: 2000 },
      { index: 1, startT: 5000, bottomT: 5500, endT: 6000 },
    ],
  });
  return makeSession({ id, routineId: 'r', startedAt, endedAt: startedAt + 40_000, sets: [set] });
}

const analysis = (sid: string, uncertain: number[] = []): SetAnalysis => ({
  key: setKey(sid, 0, 0), sessionId: sid, status: 'done', reason: null,
  metrics: [0, 1].map((index) => ({ index, bottomT: 0, kneeDeg: 90, kneeAnkleRatio: 1, heelRise: 0, descentMs: 500, skipped: null })),
  findings: [{ index: 1, kind: 'depth', value: 1 }], notes: [], uncertain,
  frames: [0, 400, 499, 500, 2000, 2500, 2501, 4400, 4500, 6500, 6501].map(frame),
  model: 'rtmpose-m-halpe26', analyzedAt: 1,
});

async function seed(opts: { agreed?: boolean | null; sid?: string; startedAt?: number; uncertain?: number[] } = {}) {
  const { agreed = true, sid = 's1', startedAt = 1_000_000, uncertain = [] } = opts;
  const storage = createMemoryStorage();
  const store = createMemoryMediaStore();
  await storage.saveSession(mkSession(sid, startedAt));
  await store.putAnalysis(analysis(sid, uncertain));
  if (agreed !== null) await store.putCaptureMeta({ sessionId: sid, videoEnabled: true, consentAgreed: agreed, consentVersion: agreed ? 'v1' : null });
  return { storage, store };
}

afterEach(() => vi.restoreAllMocks());

describe('buildExportRows', () => {
  it('동의한 세션의 반복만 행으로 만든다', async () => {
    const { storage, store } = await seed();
    const rows = await buildExportRows({ storage, store, appVersion: '1.2.3' });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      source: 'own-app', consentAgreed: true, consentVersion: 'v1', exercise: 'squat', sessionId: 's1', recordedAt: 1_000_000,
      exerciseIndex: 0, setIndex: 0, index: 0, cameraAngle: '45deg', model: 'rtmpose-m-halpe26', appVersion: '1.2.3',
      rep: { index: 0, startT: 1000, bottomT: 1500, endT: 2000 }, findings: [], uncertain: false, label: null,
    });
    expect(rows[0]!.metrics?.index).toBe(0);
    expect(rows[1]!.findings).toEqual(['depth']);
  });

  it('측면 안내로 바꾼 시각 이후 세션은 side, 이전은 45deg', async () => {
    expect(cameraAngleAt(SIDE_VIEW_SINCE - 1)).toBe('45deg');
    expect(cameraAngleAt(SIDE_VIEW_SINCE)).toBe('side');
    const { storage, store } = await seed({ startedAt: SIDE_VIEW_SINCE + 1000 });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows.map((r) => r.cameraAngle)).toEqual(['side', 'side']);
  });

  it('동의를 끈 세션이나 메타 없는 세션은 빠진다', async () => {
    const a = await seed({ agreed: false });
    expect(await buildExportRows({ ...a, appVersion: 'x' })).toEqual([]);
    const b = await seed({ agreed: null });
    expect(await buildExportRows({ ...b, appVersion: 'x' })).toEqual([]);
    // 같은 저장소에 동의 세션과 비동의 세션이 섞여 있으면 동의한 것만
    const { storage, store } = await seed({ sid: 'on' });
    await storage.saveSession(mkSession('off', 2_000_000));
    await store.putAnalysis(analysis('off'));
    await store.putCaptureMeta({ sessionId: 'off', videoEnabled: true, consentAgreed: false, consentVersion: 'v1' });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(new Set(rows.map((r) => r.sessionId))).toEqual(new Set(['on']));
  });

  it('frames는 반복 앞뒤 500ms만 담는다', async () => {
    const { storage, store } = await seed();
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows[0]!.frames.map((f) => f.t)).toEqual([500, 2000, 2500]);
    expect(rows[1]!.frames.map((f) => f.t)).toEqual([4500, 6500]);
  });

  it('uncertain과 label을 반영한다(label 없으면 null)', async () => {
    const { storage, store } = await seed({ uncertain: [1] });
    const l: RepLabel = {
      key: `${setKey('s1', 0, 0)}#1`, sessionId: 's1', setKey: setKey('s1', 0, 0), index: 1,
      verdicts: [{ kind: 'depth', agree: true }], manual: ['heel'], normal: false, note: '메모', updatedAt: 9,
    };
    await store.putLabel(l);
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows[0]).toMatchObject({ uncertain: false, label: null });
    expect(rows[1]!.uncertain).toBe(true);
    expect(rows[1]!.label).toEqual({ index: 1, verdicts: [{ kind: 'depth', agree: true }], manual: ['heel'], normal: false, note: '메모', updatedAt: 9 });
    expect(rows[1]!.label).not.toHaveProperty('key');
    expect(rows[1]!.label).not.toHaveProperty('sessionId');
    expect(rows[1]!.label).not.toHaveProperty('setKey');
  });

  it('스쿼트가 아닌 세트는 건너뛴다', async () => {
    const { storage, store } = await seed();
    const s = mkSession('s2', 3_000_000);
    (s.sets[0] as { exercise: string }).exercise = NOT_AN_EXERCISE;
    await storage.saveSession(s);
    await store.putAnalysis(analysis('s2'));
    await store.putCaptureMeta({ sessionId: 's2', videoEnabled: true, consentAgreed: true, consentVersion: 'v1' });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows.every((r) => r.sessionId === 's1')).toBe(true);
  });
});

describe('toJsonl', () => {
  it('한 줄에 한 행, 끝에 줄바꿈', async () => {
    const { storage, store } = await seed();
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    const text = toJsonl(rows);
    const lines = text.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe('');
    expect(JSON.parse(lines[0]!)).toEqual(JSON.parse(JSON.stringify(rows[0])));
    expect(toJsonl([])).toBe('');
  });
});

describe('exportFileName', () => {
  it('wom-train-YYYYMMDD-HHMMSS.jsonl', () => {
    expect(exportFileName(new Date(2026, 10, 24, 9, 5, 7))).toBe('wom-train-20261124-090507.jsonl');
  });
});

describe('runExport', () => {
  it('내보내는 동안 fetch를 부르지 않고, 파일에 저장한 뒤 저장 위치를 돌려준다', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const { storage, store } = await seed();
      const save = vi.fn(async (_name: string, _text: string) => '문서 폴더 Documents/x');
      const file: ExportFile = { save };
      const msg = await runExport({ storage, store, appVersion: 'x', file, now: () => new Date(2026, 10, 24, 9, 5, 7) });
      expect(msg).toContain('문서 폴더 Documents/x');
      expect(save).toHaveBeenCalledTimes(1);
      const [name, text] = save.mock.calls[0]!;
      expect(name).toBe('wom-train-20261124-090507.jsonl');
      expect(text.trim().split('\n')).toHaveLength(2);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('내보낼 기록이 없으면 저장하지 않고 안내한다', async () => {
    const save = vi.fn();
    const msg = await runExport({ storage: createMemoryStorage(), store: createMemoryMediaStore(), appVersion: 'x', file: { save } });
    expect(msg).toBe('내보낼 기록이 없습니다');
    expect(save).not.toHaveBeenCalled();
  });

  it('저장이 실패하면 실패 문구', async () => {
    const { storage, store } = await seed();
    const msg = await runExport({
      storage,
      store,
      appVersion: 'x',
      file: {
        save: async () => {
          throw new Error('x');
        },
      },
    });
    expect(msg).toBe('내보내지 못했습니다. 다시 시도해 주시길 바랍니다.');
  });
});

describe('buildExportRows: 운동 설정 기준 일반화', () => {
  afterEach(() => __resetSpecsForTest());

  it('옛 분석(items 없음)도 예외 없이 내보내고, 45도 세션은 view가 diag45이며 스쿼트 기존 필드는 그대로다', async () => {
    const { storage, store } = await seed();
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows).toHaveLength(2);
    // 45도로 찍은 옛 세션이라 view도 diag45로 맞춘다
    expect(rows[0]).toMatchObject({ exercise: 'squat', view: 'diag45', findings: [], cameraAngle: '45deg' });
    expect(rows[0]!.metrics?.index).toBe(0);
    expect(rows[1]!.findings).toEqual(['depth']);
  });

  it('측면 시기의 옛 스쿼트 분석은 view가 side다', async () => {
    const { storage, store } = await seed({ startedAt: SIDE_VIEW_SINCE + 1000 });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows[0]).toMatchObject({ view: 'side', cameraAngle: 'side' });
  });

  it('옛 분석(items 없음, frames 있음)도 items를 즉석 계산해 values에 depth 키가 있다', async () => {
    const { storage, store } = await seed({ startedAt: SIDE_VIEW_SINCE + 1000 });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows[0]!.items).not.toBeNull();
    expect(rows[0]!.items!.index).toBe(0);
    expect(rows[0]!.items!.values).toHaveProperty('depth');
  });

  it('frames가 빈 옛 분석은 예외 없이 items가 null이다', async () => {
    const { storage, store } = await seed();
    await store.putAnalysis({ ...analysis('s1'), frames: [] });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ items: null, checks: [] });
  });

  it('items와 judgement가 있으면 그 반복의 항목과 걸린 항목 id를 담는다', async () => {
    const { storage, store } = await seed();
    await store.putAnalysis({
      ...analysis('s1'),
      view: 'side',
      items: [0, 1].map((index) => ({ index, bottomT: 0, values: { depth: index }, skipped: {} })),
      judgement: {
        exercise: 'squat', view: 'side',
        checks: [{ id: 'depth', tier: 'judge', value: null, hit: true, hitIndexes: [1], judged: 2, total: 2, skipped: null }],
      },
    });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows[0]).toMatchObject({ items: { index: 0 }, checks: [] });
    expect(rows[1]).toMatchObject({ items: { index: 1 }, checks: ['depth'] });
  });

  it('설정이 등록된 스쿼트 아닌 운동도 내보내며 metrics는 null이다', async () => {
    const PLANK: ExerciseSpec = {
      id: NOT_AN_EXERCISE, label: '플랭크', equipment: 'bodyweight', unilateral: false,
      views: [{ view: 'side', checks: [] }], defaultView: 'side', checks: [],
    };
    registerSpec(PLANK);
    const storage = createMemoryStorage();
    const store = createMemoryMediaStore();
    const s = mkSession('p1', 1_000_000);
    s.sets[0] = { ...s.sets[0]!, exercise: NOT_AN_EXERCISE };
    await storage.saveSession(s);
    await store.putAnalysis({
      key: setKey('p1', 0, 0), sessionId: 'p1', status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [],
      frames: [], model: 'rtmpose-m-halpe26', analyzedAt: 1, view: 'side',
      items: [0, 1].map((index) => ({ index, bottomT: 0, values: {}, skipped: {} })),
      judgement: { exercise: NOT_AN_EXERCISE, view: 'side', checks: [] },
    });
    await store.putCaptureMeta({ sessionId: 'p1', videoEnabled: true, consentAgreed: true, consentVersion: 'v1' });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ exercise: NOT_AN_EXERCISE, view: 'side', metrics: null, findings: [], items: { index: 0 } });
  });

  it('한쪽 운동 하위 세트의 쪽(side)을 행에 담고, 쪽이 없는 세트는 side 키가 없다', async () => {
    const { storage, store } = await seed();
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows[0]).not.toHaveProperty('side');

    const storage2 = createMemoryStorage();
    const store2 = createMemoryMediaStore();
    const s = mkSession('u1', 1_000_000);
    s.sets[0] = { ...s.sets[0]!, side: 'right' };
    await storage2.saveSession(s);
    await store2.putAnalysis(analysis('u1'));
    await store2.putCaptureMeta({ sessionId: 'u1', videoEnabled: true, consentAgreed: true, consentVersion: 'v1' });
    const rows2 = await buildExportRows({ storage: storage2, store: store2, appVersion: 'x' });
    expect(rows2).toHaveLength(2);
    for (const r of rows2) expect(r.side).toBe('right');
  });

  it('매달리기(버티기) 세트는 가짜 반복으로 행 하나를 낸다', async () => {
    const storage = createMemoryStorage();
    const store = createMemoryMediaStore();
    const s = mkSession('h1', 1_000_000);
    s.sets[0] = { ...s.sets[0]!, exercise: 'deadHang', count: 0, heldMs: 3000, reps: [], startT: 5000, endT: 8000 } as SetLog;
    await storage.saveSession(s);
    await store.putAnalysis({
      key: setKey('h1', 0, 0), sessionId: 'h1', status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [],
      frames: [4000, 5000, 6500, 8000, 8400, 9000].map(frame), model: 'rtmpose-m-halpe26', analyzedAt: 1, view: 'front',
      items: [{ index: 0, bottomT: 6500, values: { holdTime: 3 }, skipped: {} }],
      judgement: { exercise: 'deadHang', view: 'front', checks: [] },
    });
    await store.putCaptureMeta({ sessionId: 'h1', videoEnabled: true, consentAgreed: true, consentVersion: 'v1' });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      exercise: 'deadHang', view: 'front', index: 0, rep: { index: 0, startT: 5000, bottomT: 6500, endT: 8000 }, metrics: null,
      items: { index: 0, values: { holdTime: 3 } },
    });
    expect(rows[0]!.frames.map((f) => f.t)).toEqual([5000, 6500, 8000, 8400]);
  });

  it('옛 푸시업 분석의 즉석 계산은 다듬은 시각으로 판정하고 rep 필드는 원래 카운터 값이다', async () => {
    const storage = createMemoryStorage();
    const store = createMemoryMediaStore();
    const deg = (ms: number) =>
      ms <= 1000 ? 168 : ms <= 2500 ? 168 - (83 * (ms - 1000)) / 1500 : ms <= 2800 ? 85 : ms <= 3800 ? 85 + (83 * (ms - 2800)) / 1000 : 168;
    const rep = { index: 1, startT: 1300, bottomT: 2550, endT: 3700 };
    const s = mkSession('u1', 1_000_000);
    s.sets[0] = { ...s.sets[0]!, exercise: 'pushup', reps: [rep] } as SetLog;
    await storage.saveSession(s);
    const frames: KpFrame[] = [];
    for (let t = 0; t <= 4400; t += 1000 / 15) frames.push(elbowFrame(t, deg(t)));
    await store.putAnalysis({
      key: setKey('u1', 0, 0), sessionId: 'u1', status: 'done', reason: null, metrics: [], findings: [], notes: [], uncertain: [],
      frames, model: 'rtmpose-m-halpe26', analyzedAt: 1,
    });
    await store.putCaptureMeta({ sessionId: 'u1', videoEnabled: true, consentAgreed: true, consentVersion: 'v1' });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.rep).toEqual(rep);
    expect(rows[0]!.items!.values.lockout).toBeGreaterThan(165);
    expect(rows[0]!.checks).not.toContain('lockout');
  });

  it('설정이 없는 운동의 분석은 내보내지 않는다', async () => {
    const { storage, store } = await seed();
    const s = mkSession('q1', 2_000_000);
    s.sets[0] = { ...s.sets[0]!, exercise: NOT_AN_EXERCISE };
    await storage.saveSession(s);
    await store.putAnalysis({ ...analysis('q1'), key: setKey('q1', 0, 0) });
    await store.putCaptureMeta({ sessionId: 'q1', videoEnabled: true, consentAgreed: true, consentVersion: 'v1' });
    const rows = await buildExportRows({ storage, store, appVersion: 'x' });
    expect(new Set(rows.map((r) => r.sessionId))).toEqual(new Set(['s1']));
  });
});
