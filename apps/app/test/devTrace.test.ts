import { Blob as NodeBlob } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';
import { buildPose } from '../../../packages/core/test/helpers/poseBuilder';
import { MAX_TRACE_FRAMES, toTraceFrame } from '../src/form/devTrace';
import { createSetCapture, type Recorder } from '../src/form/setCapture';
import { createMemoryMediaStore } from '../src/storage/memoryMediaStore';

const recorder: Recorder = {
  start: () => true,
  stop: async () => ({ blob: new NodeBlob([new Uint8Array(4)]) as unknown as Blob, mimeType: 'video/webm', startedAt: 1 }),
};
const frame = (t: number) => {
  const f = buildPose({ t });
  f.image[13] = { x: 0.123456, y: 0.654321, z: -0.123449, visibility: 0.99999 };
  return f;
};

async function setup(trace: boolean) {
  const store = createMemoryMediaStore();
  await store.putSettings({ videoEnabled: true, consent: { agreed: true, version: 'v1', at: 1 }, guideSeen: 0 });
  const cap = createSetCapture({ store, recorder, onSaved: () => undefined, trace });
  await cap.beginSession({ sessionId: 's1', routineId: 'r1' });
  const saved = async () => (await store.getVideo((await cap.endSet())!))!;
  return { cap, saved };
}

describe('devTrace', () => {
  it('trace_off_no_field: 꺼져 있으면 저장한 SetVideo에 devFrames가 없다', async () => {
    const { cap, saved } = await setup(false);
    cap.addTraceFrame(frame(0), 1, 0, 0);
    cap.beginSet(0, 0, 100);
    cap.addTraceFrame(frame(1), 2, 0, 0);
    expect(await saved()).not.toHaveProperty('devFrames');
  });

  it('trace_on_records_all_frames: 세트 시작 전(준비·카운트다운)과 사람 없는 프레임까지 넣은 수만큼 담는다', async () => {
    const { cap, saved } = await setup(true);
    cap.addTraceFrame(frame(0), 1000, 0, 0);
    cap.beginSet(0, 0, 100);
    cap.addTraceFrame(buildPose({ t: 1, visibility: 0 }), 1033, 0, 0);
    cap.addTraceFrame(frame(2), 1066, 0, 0);
    const v = await saved();
    expect(v.devFrames!.map((f) => f.t)).toEqual([1000, 1033, 1066]);
    expect(v.devFrames![0]!.image[13]).toEqual([0.1235, 0.6543, -0.1234, 1]);
  });

  it('시작하지 않고 넘어간 세트의 프레임과 앞 세트의 프레임은 섞이지 않는다', async () => {
    const { cap, saved } = await setup(true);
    cap.addTraceFrame(frame(0), 1, 0, 0);
    cap.addTraceFrame(frame(1), 2, 1, 0);
    cap.beginSet(1, 0, 100);
    expect((await saved()).devFrames!.map((f) => f.t)).toEqual([2]);
    cap.addTraceFrame(frame(2), 3, 1, 1);
    cap.beginSet(1, 1, 100);
    expect((await saved()).devFrames!.map((f) => f.t)).toEqual([3]);
  });

  it('트래커를 새로 만들어도 기록을 지우지 않고 그 시각을 devResets에 남긴다', async () => {
    const { cap, saved } = await setup(true);
    cap.addTraceFrame(frame(0), 1, 0, 0);
    cap.beginSet(0, 0, 100);
    cap.resetTrace(0, 0, 150);
    cap.addTraceFrame(frame(1), 2, 0, 0);
    const v = await saved();
    expect(v.devFrames!.map((f) => f.t)).toEqual([1, 2]);
    expect(v.devResets).toEqual([150]);
  });

  it('트래커를 새로 만든 적이 없으면 devResets가 없다', async () => {
    const { cap, saved } = await setup(true);
    cap.beginSet(0, 0, 100);
    expect(await saved()).not.toHaveProperty('devResets');
  });

  it('트래커에 넣지 않은 프레임만 fed: false를 단다', async () => {
    const { cap, saved } = await setup(true);
    cap.beginSet(0, 0, 100);
    cap.addTraceFrame(frame(0), 1, 0, 0);
    cap.addTraceFrame(frame(1), 2, 0, 0, false);
    const v = await saved();
    expect(v.devFrames![0]).not.toHaveProperty('fed');
    expect(v.devFrames![1]!.fed).toBe(false);
  });

  it('beginWaiting으로 연 세트가 시작되지 않고 끝나면 dev: key와 devNoSet으로 저장하고 분석으로 넘기지 않는다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ videoEnabled: true, consent: { agreed: true, version: 'v1', at: 1 }, guideSeen: 0 });
    const start = vi.fn(() => true);
    const onSaved = vi.fn();
    const cap = createSetCapture({ store, recorder: { ...recorder, start }, onSaved, trace: true });
    await cap.beginSession({ sessionId: 's1', routineId: 'r1' });
    cap.beginWaiting(0, 0);
    cap.addTraceFrame(frame(0), 1, 0, 0);
    const key = await cap.endSet(true);
    expect(key).toBe('dev:s1/0/0');
    const v = (await store.getVideo(key!))!;
    expect(start).toHaveBeenCalledTimes(1);
    expect(v.devNoSet).toBe(true);
    expect(v).not.toHaveProperty('devStartT');
    expect(v.devFrames!.map((f) => f.t)).toEqual([1]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('beginWaiting 뒤 같은 세트의 beginSet은 녹화를 새로 시작하지 않고 이어 간다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ videoEnabled: true, consent: { agreed: true, version: 'v1', at: 1 }, guideSeen: 0 });
    const start = vi.fn(() => true);
    const onSaved = vi.fn();
    const cap = createSetCapture({ store, recorder: { ...recorder, start }, onSaved, trace: true });
    await cap.beginSession({ sessionId: 's1', routineId: 'r1' });
    cap.beginWaiting(0, 0);
    cap.addTraceFrame(frame(0), 1, 0, 0);
    cap.beginWaiting(0, 0);
    cap.beginSet(0, 0, 100);
    cap.addTraceFrame(frame(1), 2, 0, 0);
    const v = (await store.getVideo((await cap.endSet(true))!))!;
    expect(start).toHaveBeenCalledTimes(1);
    expect(v.devStartT).toBe(100);
    expect(v).not.toHaveProperty('devNoSet');
    expect(v.key).toBe('s1/0/0');
    expect(v.devFrames!.map((f) => f.t)).toEqual([1, 2]);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('시작했던 세트도 noSet으로 닫으면(준비로 돌아간 채 넘어감) dev: key로 저장하고 분석으로 넘기지 않는다', async () => {
    const store = createMemoryMediaStore();
    await store.putSettings({ videoEnabled: true, consent: { agreed: true, version: 'v1', at: 1 }, guideSeen: 0 });
    const onSaved = vi.fn();
    const cap = createSetCapture({ store, recorder, onSaved, trace: true });
    await cap.beginSession({ sessionId: 's1', routineId: 'r1' });
    cap.beginSet(0, 0, 100);
    const key = await cap.endSet(true, { noSet: true });
    expect(key).toBe('dev:s1/0/0');
    expect((await store.getVideo(key!))!.devNoSet).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('기록이 꺼져 있으면 noSet으로 닫은 세트는 저장하지 않는다', async () => {
    const { cap } = await setup(false);
    cap.beginSet(0, 0, 100);
    expect(await cap.endSet(true, { noSet: true })).toBeNull();
  });

  it('기록이 꺼져 있으면 beginWaiting은 아무것도 하지 않는다', async () => {
    const { cap } = await setup(false);
    cap.beginWaiting(0, 0);
    expect(await cap.endSet(true)).toBeNull();
  });

  it('한 세트의 기록이 9,000장을 넘으면 앞에서부터 버린다', async () => {
    const { cap, saved } = await setup(true);
    cap.beginSet(0, 0, 100);
    const f = frame(0);
    for (let i = 0; i <= MAX_TRACE_FRAMES; i++) cap.addTraceFrame(f, i, 0, 0);
    const v = await saved();
    expect(MAX_TRACE_FRAMES).toBe(9000);
    expect(v.devFrames).toHaveLength(9000);
    expect(v.devFrames![0]!.t).toBe(1);
  });

  it('세트 start 시각은 기록이 켜져 있을 때만 devStartT로 남긴다', async () => {
    const on = await setup(true);
    on.cap.beginSet(0, 0, 123);
    expect((await on.saved()).devStartT).toBe(123);
    const off = await setup(false);
    off.cap.beginSet(0, 0, 123);
    expect(await off.saved()).not.toHaveProperty('devStartT');
  });

  it('trace_frame_size: 모든 값이 음수 4자리인 33점 프레임의 JSON 길이가 2,400자 이하다', () => {
    const p = { x: -0.12344, y: -0.12344, z: -0.12344, visibility: -0.12344 };
    const points = Array.from({ length: 33 }, () => p);
    const json = JSON.stringify(toTraceFrame({ t: 0, image: points, world: points }, 1_700_000_000_000));
    expect(json.length).toBeLessThanOrEqual(2400);
  });

  it('화면 비율(aspect)이 있으면 4자리로 남기고, 없으면 칸을 두지 않는다', () => {
    const p = { x: 0.1, y: 0.2, z: 0, visibility: 1 };
    const points = Array.from({ length: 33 }, () => p);
    expect(toTraceFrame({ t: 0, image: points, world: points, aspect: 480 / 640 }, 1).aspect).toBe(0.75);
    expect(toTraceFrame({ t: 0, image: points, world: points, aspect: 2 / 3 }, 1).aspect).toBe(0.6667);
    expect(toTraceFrame({ t: 0, image: points, world: points }, 1)).not.toHaveProperty('aspect');
  });
});
