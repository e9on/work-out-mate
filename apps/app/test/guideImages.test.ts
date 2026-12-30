import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES, equipmentsOf, formGuideFor, type Equipment } from '@wom/core';
import { EXERCISE_IDS } from '../src/domain/validate';
import { NO_PHOTO, guideImagesFor } from '../src/guide/guideImages';

const PUBLIC = resolve(__dirname, '../public');
const exists = (src: string) => existsSync(resolve(PUBLIC, src.replace(/^\//, '')));

describe('올바른 자세 사진 목록', () => {
  it('사진을 아직 만들지 않은 운동은 없다(원암 랫풀다운 사진도 들어왔다)', () => {
    expect([...NO_PHOTO]).toEqual([]);
    expect(guideImagesFor('oneArmLatPulldown').frames.map((f) => f.src)).toEqual([
      '/guide/oneArmLatPulldown-cable-start.webp',
      '/guide/oneArmLatPulldown-cable-end.webp',
    ]);
  });

  it('운동 32개 모두 기본 도구 자세 사진이 있고, 파일이 실제로 있다', () => {
    expect(EXERCISE_IDS.filter((id) => !NO_PHOTO.has(id))).toHaveLength(32);
    for (const id of EXERCISE_IDS.filter((x) => !NO_PHOTO.has(x))) {
      const g = guideImagesFor(id);
      expect(g.frames.length, id).toBeGreaterThan(0);
      for (const f of g.frames) expect(exists(f.src), f.src).toBe(true);
    }
  });

  it('반복 운동은 두 장이고 이름표는 동작대로, 버티기는 한 장이다', () => {
    expect(guideImagesFor('squat').frames.map((f) => f.label)).toEqual(['선 자세', '앉은 자세']);
    expect(guideImagesFor('dumbbellBench').frames.map((f) => f.label)).toEqual(['팔을 편 자세', '가슴까지 내린 자세']);
    expect(guideImagesFor('overheadTricepsExtension').frames.map((f) => f.label)).toEqual(['팔을 편 자세', '머리 뒤로 내린 자세']);
    // 반복 운동은 모두 이름표가 있고 "시작·끝"이라는 말을 쓰지 않는다
    for (const id of EXERCISE_IDS.filter((x) => EXERCISES[x]?.kind === 'reps')) {
      const labels = guideImagesFor(id).frames.map((f) => f.label);
      expect(labels, id).toHaveLength(2);
      expect(labels.join(' '), id).not.toMatch(/시작 자세|끝 자세/);
      for (const l of labels) expect(l, id).toMatch(/ 자세$/);
    }
    for (const id of ['plank', 'deadHang', 'sidePlank'] as const) {
      expect(guideImagesFor(id).frames.map((f) => f.label), id).toEqual(['버티는 자세']);
    }
  });

  it('도구별 사진이 있으면 그 도구의 사진을, 없으면 기본 도구 사진을 쓴다', () => {
    expect(guideImagesFor('squat', 'barbell').frames[0]!.src).toBe('/guide/squat-barbell-start.webp');
    expect(guideImagesFor('squat', 'dumbbell').frames[1]!.src).toBe('/guide/squat-dumbbell-end.webp');
    expect(guideImagesFor('hipThrust', 'dumbbell').frames[0]!.src).toBe('/guide/hipThrust-dumbbell-start.webp');
    // 모르는 도구는 기본 도구로
    expect(guideImagesFor('pushup', 'barbell' as Equipment).frames[0]!.src).toBe('/guide/pushup-bodyweight-start.webp');
  });

  it('고를 수 있는 모든 도구에 대해 사진 파일이 있다', () => {
    for (const id of EXERCISE_IDS) {
      for (const eq of equipmentsOf(id)) {
        for (const f of guideImagesFor(id, eq).frames) expect(exists(f.src), `${id}/${eq} ${f.src}`).toBe(true);
      }
    }
  });

  it('근육 근거가 있는 운동만 근육 지도(앞·뒤)가 있고, 파일이 실제로 있다', () => {
    for (const id of EXERCISE_IDS) {
      const m = guideImagesFor(id).muscles;
      if (formGuideFor(id).hasMuscles) {
        expect(m, id).not.toBeNull();
        expect(exists(m!.front), m!.front).toBe(true);
        expect(exists(m!.back), m!.back).toBe(true);
      } else {
        expect(m, id).toBeNull();
      }
    }
  });

  it('public/guide 안의 사진은 모두 목록에서 쓰인다(남는 파일 없음)', () => {
    const used = new Set<string>();
    for (const id of EXERCISE_IDS) {
      for (const eq of equipmentsOf(id)) {
        const g = guideImagesFor(id, eq);
        g.frames.forEach((f) => used.add(f.src));
        if (g.muscles) [g.muscles.front, g.muscles.back].forEach((s) => used.add(s));
      }
    }
    const files = readdirSync(resolve(PUBLIC, 'guide')).map((f) => `/guide/${f}`);
    expect(files.filter((f) => !used.has(f))).toEqual([]);
  });
});
