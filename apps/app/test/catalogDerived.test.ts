import { describe, expect, test } from 'vitest';
import { CATALOG, EXERCISES, type ExerciseEntry, type ExerciseId } from '@wom/core';
import { HOLD_FIGURES } from '../src/figures/exerciseFigures';
import { EXTRA_EQUIPMENT, NO_MUSCLE_MAP } from '../src/guide/guideImages';
import { LYING } from '../src/screens/PlacementMap';

/**
 * 손으로 적어 둔 앱 모음(Set 순서를 고정 사진이 찍어서 카탈로그에서 만들 수 없는 것)이
 * 카탈로그와 같은 운동을 담는지, 카탈로그에서 만든 표가 옛 표의 키 순서를 지키는지 본다.
 */
describe('앱 표와 카탈로그', () => {
  test('LYING은 camera.lying인 운동과 같다', () => {
    const fromCatalog = CATALOG.filter((e: ExerciseEntry) => e.camera?.lying).map((e) => e.id);
    expect([...LYING].sort()).toEqual([...fromCatalog].sort());
  });

  test("HOLD_FIGURES는 EXERCISES[id].kind === 'hold'인 운동과 같다", () => {
    const holds = (Object.keys(EXERCISES) as ExerciseId[]).filter((id) => EXERCISES[id].kind === 'hold');
    expect([...HOLD_FIGURES].sort()).toEqual([...holds].sort());
  });

  test('EXTRA_EQUIPMENT·NO_MUSCLE_MAP의 순서는 옛 표 그대로다', () => {
    expect(Object.keys(EXTRA_EQUIPMENT)).toEqual([
      'squat', 'dumbbellBench', 'lunge', 'dumbbellCurl', 'romanianDeadlift', 'bulgarianSplitSquat', 'hipThrust', 'calfRaise',
    ]);
    expect([...NO_MUSCLE_MAP]).toEqual(['deadHang', 'hangingKneeRaise', 'oneArmLatPulldown']);
  });
});
