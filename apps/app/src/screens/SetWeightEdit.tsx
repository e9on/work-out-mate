import { useState } from 'react';
import { normalizeWeightKg, type SetLog } from '@wom/core';
import { EXERCISE_NAMES, isValidWeightKg, WEIGHT_ERROR } from '../domain/validate';
import { setName } from '../domain/format';

/** 무게를 들 수 없는 세트(매달리기) */
export const isHoldSet = (l: SetLog) => l.target.kind === 'seconds';

export type SetWeightEditProps = {
  sets: SetLog[];
  /** 고친 세트 목록. reject되면 오류 문구를 보인다 */
  onSave: (sets: SetLog[]) => Promise<void>;
  onCancel: () => void;
};

/** 기록 상세의 세트별 무게 고치기. 빈칸·0은 무게 없음(맨몸)으로 저장한다 */
export function SetWeightEdit({ sets, onSave, onCancel }: SetWeightEditProps) {
  const [values, setValues] = useState(() => sets.map((l) => (l.weightKg === undefined ? '' : String(l.weightKg))));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const nums = values.map((v) => (v.trim() === '' ? 0 : Number(v)));
    if (nums.some((n, i) => !isHoldSet(sets[i]!) && !isValidWeightKg(n))) {
      setError(WEIGHT_ERROR);
      return;
    }
    const next = sets.map((l, i) => {
      const { weightKg: _old, ...rest } = l;
      const w = isHoldSet(l) ? l.weightKg : normalizeWeightKg(nums[i]);
      return w === undefined ? rest : { ...rest, weightKg: w };
    });
    setBusy(true);
    try {
      await onSave(next);
    } catch {
      setError('저장하지 못했습니다. 다시 시도하십시오.');
      setBusy(false);
    }
  };

  return (
    <section className="panel weight-edit" aria-label="세트 무게 고치기">
      <ul className="weight-edit-list">
        {sets.map((l, i) =>
          isHoldSet(l) ? null : (
            <li key={i}>
              <label className="weight-edit-row">
                <span>{`${EXERCISE_NAMES[l.exercise]} ${setName(l.exercise, l.setIndex)} 무게(kg)`}</span>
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
