import { describe, expect, it } from 'vitest';
import { createTracker, replay } from '../src/exercises/runner';
import { BRIDGE_READY_TORSO_DEG, bridgeReady } from '../src/exercises/catalog/gluteBridge';
import { LM } from '../src/types';
import type { PoseFrame } from '../src/types';
import { buildPose } from './helpers/poseBuilder';

/**
 * 누운 몸(buildPose flat)에서 몸통을 tilt°만큼 세우고(world 어깨를 엉덩이보다 위로) 엉덩이 각(어깨–엉덩이–무릎)을 hip°로 둔다.
 * world·image 모두 같은 2D 좌표에서 무릎을 돌린다.
 */
function bridgeFrame(t: number, hip: number, tilt = 8): PoseFrame {
  const f = buildPose({ t, torso: 'flat' });
  const rise = 0.4 * Math.tan((tilt * Math.PI) / 180);
  for (const arr of [f.world, f.image]) {
    const hy = (arr[LM.L_HIP]!.y + arr[LM.R_HIP]!.y) / 2;
    for (const s of [LM.L_SHOULDER, LM.R_SHOULDER]) arr[s] = { ...arr[s]!, x: arr[LM.L_HIP]!.x - 0.4, y: hy - rise };
    for (const [sh, h, k] of [[LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE], [LM.R_SHOULDER, LM.R_HIP, LM.R_KNEE]] as const) {
      const a = arr[sh]!, b = arr[h]!;
      // 무릎은 어깨 쪽 방향에서 hip°만큼 돌린 자리(화면 위쪽으로 굽힌 다리)
      const th = Math.atan2(a.y - b.y, a.x - b.x) + (hip * Math.PI) / 180;
      arr[k] = { ...arr[k]!, x: b.x + 0.2 * Math.cos(th), y: b.y + 0.2 * Math.sin(th), z: 0 };
    }
  }
  return f;
}

const lin = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n);
/** [엉덩이 각, 몸통 기울기] 열을 33ms 간격 프레임으로 */
const frames = (vals: Array<[number, number]>) => vals.map(([h, tl], i) => bridgeFrame(i * 33, h, tl));
const hold = (h: number, n: number, tilt = 8): Array<[number, number]> => Array.from({ length: n }, () => [h, tilt]);
/** 내린 자세 bottom → 올린 자세 172° → bottom. 올린 자세에서 몸통은 30°까지 선다(2026-12-30 촬영) */
function rep(bottom: number): Array<[number, number]> {
  const up = lin(bottom, 172, 12).map((h, i) => [h, 8 + (22 * i) / 12] as [number, number]);
  const down = lin(172, bottom, 12).map((h, i) => [h, 30 - (22 * i) / 12] as [number, number]);
  return [...up, ...hold(172, 6, 30), ...down, ...hold(bottom, 6)];
}

describe('글루트 브리지 세기(2026-12-30 촬영으로 맞춤)', () => {
  it('준비 자세는 몸통이 거의 수평일 때만(눕는 도중은 아님)', () => {
    expect(bridgeReady(bridgeFrame(0, 120, 10))).toBe(true);
    expect(bridgeReady(bridgeFrame(0, 110, BRIDGE_READY_TORSO_DEG + 5))).toBe(false);
  });

  it('눕는 도중(몸통이 덜 누움)을 준비 자세로 잡지 않아, 덜 내린 반복까지 센다', () => {
    // 앉았다 눕는 중: 몸통 30°, 엉덩이 각 110°로 1초 가만히 → 다 누워 122°로 1초 → 6회(그중 2회는 134°까지만 내림)
    const vals = [...hold(110, 30, 30), ...hold(122, 30), ...rep(122), ...rep(134), ...rep(122), ...rep(134), ...rep(122), ...rep(122)];
    const r = replay('gluteBridge', frames(vals));
    expect(r.baseline).toBeGreaterThan(118);
    expect(r.count).toBe(6);
  });

  it('세트 끝에 일어나며 엉덩이 각이 출렁여도(최고 148°) 더 세지 않는다', () => {
    const getUp: Array<[number, number]> = [
      ...lin(122, 50, 10).map((h, i) => [h, 10 + 4 * i] as [number, number]),
      ...lin(50, 148, 12).map((h) => [h, 52] as [number, number]),
      ...lin(148, 90, 8).map((h) => [h, 55] as [number, number]),
    ];
    const vals = [...hold(122, 40), ...rep(122), ...rep(122), ...getUp];
    expect(replay('gluteBridge', frames(vals)).count).toBe(2);
  });

  it('몸통이 서 있으면 보정하지 않는다(notReady)', () => {
    const tr = createTracker('gluteBridge');
    let s = tr.state();
    for (const f of frames(hold(110, 60, 30))) s = tr.push(f);
    expect(s.kind === 'reps' && s.phase).toBe('calibrating');
    expect(s.diagnosis).toBe('notReady');
  });
});
