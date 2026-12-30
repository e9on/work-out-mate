import { useState } from 'react';
import type { Equipment, ExerciseId, Variant } from '@wom/core';
import { EQUIPMENT_NAMES, VARIANT_NAMES, toolsOf, variantsFor } from '../domain/routineRows';
import { ExerciseBrowser } from './ExerciseBrowser';
import { FormGuideBody } from './FormGuide';

/** 아래 탭 "자세": 운동 종류 목록. 운동을 누르면 그 운동의 자세 화면으로 간다 */
export function FormTab({ onOpen }: { onOpen: (id: ExerciseId) => void }) {
  return (
    <main className="screen form-tab">
      <h1 className="form-tab-title">운동 자세</h1>
      <ExerciseBrowser onPick={onOpen} />
    </main>
  );
}

/**
 * 자세 탭의 운동 하나: 도구·방식 버튼(둘 이상일 때)과 자세 안내 본문.
 * 자세를 배우는 곳이라 촬영 칸과 "카메라 판정" 표시는 넣지 않는다(운동 직전 창 FormGuide에만 있다).
 */
export function FormDetail({ exercise, onBack }: { exercise: ExerciseId; onBack: () => void }) {
  const tools = toolsOf(exercise);
  const [equipment, setEquipment] = useState<Equipment>(tools[0]!);
  const kinds = variantsFor(exercise, equipment);
  const [picked, setPicked] = useState<Variant>(kinds[0]!);
  // 도구를 바꿔 그 도구에 없는 방식이 되면 기본 방식으로 본다
  const variant = kinds.includes(picked) ? picked : kinds[0]!;

  const controls = (
    <>
      {tools.length > 1 && (
        <div className="pick-tabs form-chips" role="group" aria-label="도구">
          {tools.map((t) => (
            <button key={t} type="button" className="chip pick-tab" aria-pressed={t === equipment} onClick={() => setEquipment(t)}>
              {EQUIPMENT_NAMES[t]}
            </button>
          ))}
        </div>
      )}
      {kinds.length > 1 && (
        <div className="pick-tabs form-chips" role="group" aria-label="방식">
          {kinds.map((v) => (
            <button key={v} type="button" className="chip pick-tab" aria-pressed={v === variant} onClick={() => setPicked(v)}>
              {VARIANT_NAMES[v]}
            </button>
          ))}
        </div>
      )}
    </>
  );

  return (
    <main className="screen form-detail">
      <div className="form-detail-top">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <span aria-hidden="true">‹ </span>운동 자세
        </button>
      </div>
      <FormGuideBody exercise={exercise} equipment={equipment} variant={variant} showCamera={false} controls={controls} />
    </main>
  );
}
