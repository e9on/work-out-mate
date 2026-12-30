import type { ReactNode } from 'react';
import { formGuideFor, type Equipment, type ExerciseId, type Variant } from '@wom/core';
import { BackHandlerOn } from '../platform/backButton';
import { guideImagesFor } from '../guide/guideImages';
import { ExerciseFigure } from './ExerciseFigure';

export type FormGuideProps = {
  exercise: ExerciseId;
  equipment?: Equipment;
  variant?: Variant;
  onClose: () => void;
};

/**
 * "올바른 자세 보기". 운동 사진(시작·끝), 쓰는 근육, 촬영 안내, 준비 자세·움직임 요령·흔한 실수를 차례로 보인다.
 * 운동 직전(루틴 편집·자리 잡기·쉬는 시간)에 여는 창이라 촬영 안내와 "카메라 판정" 표시를 함께 보인다.
 */
export function FormGuide({ exercise, equipment, variant, onClose }: FormGuideProps) {
  return (
    <div className="guide" role="dialog" aria-modal="true" aria-labelledby="guide-head">
      <BackHandlerOn onBack={onClose} />
      <header className="guide-top">
        <p id="guide-head" className="label guide-kicker">
          올바른 자세 보기
        </p>
        <button type="button" className="btn btn-ghost btn-sm guide-close" onClick={onClose}>
          닫기
        </button>
      </header>
      <FormGuideBody exercise={exercise} equipment={equipment} variant={variant} showCamera />
    </div>
  );
}

export type FormGuideBodyProps = {
  exercise: ExerciseId;
  equipment?: Equipment;
  variant?: Variant;
  /** 촬영 칸과 "카메라 판정" 표시를 보일지. 자세 탭(자세를 배우는 곳)은 끈다 */
  showCamera: boolean;
  /** 제목 바로 아래에 둘 것(자세 탭의 도구·방식 버튼) */
  controls?: ReactNode;
};

/**
 * 자세 안내 본문: 제목, 사진, 쓰는 근육, (촬영), 요령 묶음.
 * 문장은 core(formGuideFor) 그대로 쓰고 화면에서 고치지 않는다. 빈 줄·빈 묶음은 숨긴다.
 */
export function FormGuideBody({ exercise, equipment, variant, showCamera, controls }: FormGuideBodyProps) {
  const g = formGuideFor(exercise, equipment, variant);
  const img = guideImagesFor(exercise, g.equipment);
  const muscleRows = g.muscles.filter((m) => m.names.length > 0);
  const showMuscles = g.hasMuscles && muscleRows.length > 0;

  return (
    <>
      <h2 className="guide-title">{g.title}</h2>
      {controls}

      {img.frames.length === 0 ? (
        // 사진을 아직 만들지 않은 운동은 막대 그림(시작 → 끝)
        <ExerciseFigure className="guide-figure" exercise={exercise} equipment={g.equipment} label={g.title} />
      ) : (
        <div className={img.frames.length > 1 ? 'guide-frames' : 'guide-frames guide-frames-one'}>
          {img.frames.map((f) => (
            <figure key={f.src} className="guide-frame">
              <img src={f.src} alt={`${g.title} ${f.label}`} loading="lazy" decoding="async" />
              <figcaption className="label">{f.label}</figcaption>
            </figure>
          ))}
        </div>
      )}

      {showMuscles && (
        <section className="guide-sec guide-muscles" role="region" aria-labelledby="guide-muscles-title">
          <h3 id="guide-muscles-title" className="guide-sec-title">
            쓰는 근육
          </h3>
          <dl className="guide-muscle-rows">
            {muscleRows.map((m) => (
              <div key={m.role} className={`guide-muscle-row guide-muscle-${m.role}`}>
                <dt>
                  <span className="guide-swatch" aria-hidden="true" />
                  {m.title}
                </dt>
                <dd>{m.names.join(' · ')}</dd>
              </div>
            ))}
          </dl>
          {img.muscles && (
            <div className="guide-maps">
              <img src={img.muscles.front} alt="근육 그림 앞모습" loading="lazy" decoding="async" />
              <img src={img.muscles.back} alt="근육 그림 뒷모습" loading="lazy" decoding="async" />
            </div>
          )}
        </section>
      )}

      {showCamera && g.camera.sentences.length > 0 && (
        <section className="guide-sec">
          <h3 className="guide-sec-title">촬영</h3>
          {g.camera.sentences.map((s) => (
            <p key={s} className="guide-camera">
              {s}
            </p>
          ))}
        </section>
      )}

      {g.hasTips &&
        g.sections
          .filter((s) => s.items.length > 0)
          .map((s) => (
            <section key={s.section} className="guide-sec">
              <h3 className="guide-sec-title">{s.title}</h3>
              <ul className="guide-items">
                {s.items.map((it) => {
                  const judged = showCamera ? (it.camera ?? []).filter((c) => c.tier !== 'info') : [];
                  return (
                    <li key={it.text} className="guide-item">
                      {it.text}
                      {judged.length > 0 && <span className="guide-chip">카메라 판정: {judged.map((c) => c.label).join(', ')}</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
    </>
  );
}
