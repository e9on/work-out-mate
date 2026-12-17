import { useState } from 'react';
import { isExerciseId, normalizeWeightKg, weightFieldLabel, type SetLog } from '@wom/core';
import { isValidWeightKg, WEIGHT_ERROR } from '../domain/validate';
import { setTitle } from '../domain/format';
import { setEquipment } from '../form/setEquipment';
import { showsWeightField } from '../domain/weightField';
import { retryText } from '../domain/messages';

/** 무게를 들 수 없는 세트(매달리기) */
export const isHoldSet = (l: SetLog) => l.target.kind === 'seconds';

/**
 * 무게 칸을 보이는가(루틴 편집 화면과 같은 규칙). 매달리기·플랭크는 없다. 도구를 고를 수 있는 운동에서 맨몸을 고른 세트
 * (맨몸 스쿼트·맨몸 런지·맨몸 불가리안)도 없다. 맨몸 하나뿐인 운동(턱걸이·푸시업)은 더한 무게 칸으로 둔다.
 * 도구 칸 없는 옛 세트는 늘 보인다: 맨몸으로 해석돼도(무게 없는 옛 스쿼트, 무게를 적었던 옛 런지) 무게를 적거나 고칠 수 있어야 한다.
 */
export const hasWeightField = (l: SetLog): boolean => {
  return showsWeightField({
    hold: isHoldSet(l),
    exercise: l.exercise,
    equipment: setEquipment(l),
    keepsLegacy: l.equipment === undefined || !isExerciseId(l.exercise),
  });
};

/** 무게 칸 이름: 도구에 따라 '무게(kg)'·'덤벨 합계(kg)'·'덤벨 무게(kg)'. 맨몸·알 수 없는 운동은 '무게(kg)' */
const weightLabel = (l: SetLog): string => {
  const eq = setEquipment(l);
  return (eq ? weightFieldLabel(l.exercise, eq) : null) ?? '무게(kg)';
};

export type SetWeightEditProps = {
  sets: SetLog[];
  /** 고친 세트 목록. reject되면 오류 문구를 보인다 */
  onSave: (sets: SetLog[]) => Promise<void>;
  onCancel: () => void;
};

/** 기록 상세의 세트별 무게 고치기. 빈칸·0은 무게 없음(맨몸)으로 저장한다. 칸이 없는 세트는 무게를 그대로 둔다 */
export function SetWeightEdit({ sets, onSave, onCancel }: SetWeightEditProps) {
  const [values, setValues] = useState(() => sets.map((l) => (l.weightKg === undefined ? '' : String(l.weightKg))));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const nums = values.map((v) => (v.trim() === '' ? 0 : Number(v)));
    if (nums.some((n, i) => hasWeightField(sets[i]!) && !isValidWeightKg(n))) {
      setError(WEIGHT_ERROR);
      return;
    }
    const next = sets.map((l, i) => {
      const { weightKg: _old, ...rest } = l;
      const w = hasWeightField(l) ? normalizeWeightKg(nums[i]) : l.weightKg;
      return w === undefined ? rest : { ...rest, weightKg: w };
    });
    setBusy(true);
    try {
      await onSave(next);
    } catch {
      setError(retryText('저장하지 못했습니다.'));
      setBusy(false);
    }
  };

  return (
    <section className="panel weight-edit" aria-label="세트 무게 고치기">
      <ul className="weight-edit-list">
        {sets.map((l, i) =>
          !hasWeightField(l) ? null : (
            <li key={i}>
              <label className="weight-edit-row">
                <span>{`${setTitle(l, l.setIndex)} ${weightLabel(l)}`}</span>
                <input
                  className="re-input num weight-edit-input"
                  type="number"
                  inputMode="decimal"
                  step={0.5}
                  min={0}
                  value={values[i]}
                  onChange={(e) => setValues((vs) => vs.map((v, j) => (j === i ? e.target.value : v)))}
                />
              </label>
            </li>
          ),
        )}
      </ul>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <div className="weight-edit-actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          무게 저장
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          취소
        </button>
      </div>
    </section>
  );
}
