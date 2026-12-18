import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { RepLabel, SetKey } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';
import { withVerdict } from '../domain/repLabel';

type Args = {
  store: MediaStore;
  sessionId: string;
  setKey: SetKey;
  cur: number;
  labelKey: string;
  /** 렌더 값(toggleKind·markNormal은 ref가 아니라 이 값을 읽는다) */
  label: RepLabel | undefined;
  labelsRef: MutableRefObject<Map<string, RepLabel>>;
  setLabels: Dispatch<SetStateAction<Map<string, RepLabel>>>;
  setSaveError: Dispatch<SetStateAction<boolean>>;
};

/**
 * 재생 화면의 라벨 저장. 누르는 즉시 화면에 반영하고, 저장이 실패하면 그 key 전체를 누르기 전 라벨로 되돌린다.
 * 분석 화면(useSetFindingLabels)과 되돌리는 방식이 일부러 다르므로 합치지 않는다.
 */
export function useRepLabels({ store, sessionId, setKey: key, cur, labelKey, label, labelsRef, setLabels, setSaveError }: Args) {
  /** 라벨을 화면에 먼저 반영하고 저장한다. 저장이 실패하면 이전 라벨로 되돌린다 */
  const commit = (next: RepLabel, old: RepLabel | undefined) => {
    const apply = (l: RepLabel | undefined) => {
      const m = new Map(labelsRef.current);
      if (l) m.set(labelKey, l);
      else m.delete(labelKey);
      labelsRef.current = m;
      setLabels(m);
    };
    setSaveError(false);
    apply(next);
    store.putLabel(next).catch((e) => {
      console.warn('라벨 저장 실패', e);
      apply(old);
      setSaveError(true);
    });
  };

  const save = (change: Partial<Pick<RepLabel, 'manual' | 'normal' | 'note'>>) => {
    const old = labelsRef.current.get(labelKey);
    commit(
      {
        key: labelKey,
        sessionId,
        setKey: key,
        index: cur,
        verdicts: old?.verdicts ?? [],
        manual: old?.manual ?? [],
        normal: old?.normal ?? false,
        note: old?.note ?? '',
        updatedAt: Date.now(),
        ...change,
      },
      old,
    );
  };

  /** AI 판정에 맞음/틀림. 분석 화면(FormFindings)과 같은 verdicts 규칙으로 저장한다 */
  const vote = (kind: string, agree: boolean) => {
    const old = labelsRef.current.get(labelKey);
    commit(withVerdict(old, { sessionId, setKey: key, index: cur }, kind, agree), old);
  };

  const toggleKind = (kind: string) => {
    const has = label?.manual.includes(kind) ?? false;
    const manual = has ? (label?.manual ?? []).filter((k) => k !== kind) : [...(label?.manual ?? []), kind];
    save({ manual, normal: false });
  };
  const markNormal = () => {
    if (label?.normal) save({ normal: false });
    else save({ normal: true, manual: [] });
  };

  return { save, vote, toggleKind, markNormal };
}
