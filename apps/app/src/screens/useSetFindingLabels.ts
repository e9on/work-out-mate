import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { RepLabel, SetAnalysis } from '../form/types';
import type { MediaStore } from '../ports/mediaStore';
import { withVerdict } from '../domain/repLabel';

type Args<D extends { labels: Map<string, RepLabel> }> = {
  store: MediaStore;
  sessionId: string;
  labelsRef: MutableRefObject<Map<string, RepLabel>>;
  setData: Dispatch<SetStateAction<D | null>>;
  setSaveError: Dispatch<SetStateAction<boolean>>;
};

/**
 * 분석 화면의 맞음/틀림 저장. 저장 직전에 저장소를 다시 읽고, 읽은 뒤에 화면에 반영한다.
 * 저장이 실패하면 그 지적(kind)의 판정만 되돌린다. 재생 화면(useRepLabels)과 되돌리는 방식이 일부러 다르므로 합치지 않는다.
 */
export function useSetFindingLabels<D extends { labels: Map<string, RepLabel> }>({ store, sessionId, labelsRef, setData, setSaveError }: Args<D>) {
  const vote = async (a: SetAnalysis, index: number, kind: string, agree: boolean) => {
    const key = `${a.key}#${index}`;
    // 재생 화면 등 다른 곳이 저장한 최신 라벨을 덮어쓰지 않도록 저장 직전에 저장소를 읽는다
    const fresh = (await store.listLabels(sessionId).catch(() => [] as RepLabel[])).find((l) => l.key === key);
    const cur = labelsRef.current.get(key);
    const old = fresh && (!cur || fresh.updatedAt > cur.updatedAt) ? fresh : cur;
    const label = withVerdict(old, { sessionId, setKey: a.key, index }, kind, agree);
    const apply = (l: RepLabel | undefined) => {
      const next = new Map(labelsRef.current);
      if (l) next.set(key, l);
      else next.delete(key);
      labelsRef.current = next;
      setData((d) => (d ? { ...d, labels: next } : d));
    };
    setSaveError(false);
    apply(label);
    store.putLabel(label).catch((e) => {
      console.warn('라벨 저장 실패', e);
      // 그 사이 같은 반복의 다른 지적에 판정이 더해졌을 수 있어 이 지적의 판정만 되돌린다
      const cur = labelsRef.current.get(key);
      const rest = (cur?.verdicts ?? []).filter((v) => v.kind !== kind);
      const before = old?.verdicts.find((v) => v.kind === kind);
      const verdicts = before ? [...rest, before] : rest;
      apply(cur && (verdicts.length > 0 || old) ? { ...cur, verdicts } : undefined);
      setSaveError(true);
    });
  };

  return { vote };
}
