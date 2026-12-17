import type { Equipment, SetLog, Variant } from '@wom/core';
import type { RepLabel, SetAnalysis, SetKey } from '../form/types';
import { adviceFor } from '../domain/checkAdvice';
import { NO_FINDINGS, findingLine } from '../domain/formPhrases';
import { FindingRow, NoteLine } from './FindingRow';
import { skippedLine, type JudgementView } from '../domain/judgementView';

export type JudgementFindingsProps = {
  analysis: SetAnalysis;
  view: JudgementView;
  exercise: string;
  /** 세트 기록의 도구(조언 문장을 도구에 맞춘다). 모르면 undefined */
  equipment?: Equipment;
  /** 세트 기록의 방식(조언 문장을 방식에 맞춘다). 모르면 undefined */
  variant?: Variant;
  log: SetLog | undefined;
  /** 영상 첫 프레임 epoch ms(없으면 시각을 빼고 보인다) */
  videoStart: number | undefined;
  labels: Map<string, RepLabel>;
  onPlay?: (setKey: SetKey, index: number) => void;
  onVote: (index: number, checkId: string, agree: boolean) => void;
};

/**
 * 스쿼트 외 운동 세트의 판정 결과(공통 틀). 판정은 걸린 반복마다 ⚠ 줄과 맞음/틀림,
 * 안내는 "N회 중 M회", 참고는 걸렸을 때만, 판정 못 한 항목은 이유별 한 줄. 항목마다 운동별 조언을 붙인다.
 */
export function JudgementFindings({ analysis: a, view: v, exercise, equipment, variant, log, videoStart, labels, onPlay, onVote }: JudgementFindingsProps) {
  const advice = (id: string) => {
    const text = adviceFor(exercise, id, equipment, variant);
    return text ? <span className="label form-advice">{text}</span> : null;
  };
  const offsetOf = (index: number) => {
    const startT = log?.reps?.find((r) => r.index === index)?.startT;
    return startT !== undefined && videoStart !== undefined ? (startT - videoStart) / 1000 : null;
  };
  return (
    <>
      {v.judge.length === 0 && v.guide.length === 0 && <p className="form-none">{NO_FINDINGS}</p>}
      {v.judge.map((r) => {
        const verdict = labels.get(`${a.key}#${r.index}`)?.verdicts.find((x) => x.kind === r.id);
        return (
          <FindingRow
            key={`${r.index}-${r.id}`}
            judge
            index={r.index}
            onPlay={onPlay && (() => onPlay(a.key, r.index))}
            agree={verdict?.agree}
            onVote={(agree) => onVote(r.index, r.id, agree)}
          >
            <span className="form-finding-line">{v.hold ? `세트 전체  ${r.label}` : findingLine(r.index, offsetOf(r.index), r.label)}</span>
            {advice(r.id)}
          </FindingRow>
        );
      })}
      {v.guide.map((g) => (
        <NoteLine guide key={g.id}>
          <span>{v.hold || g.setLevel ? g.label : `${g.label}: ${g.judged}회 중 ${g.hits}회`}</span>
          {advice(g.id)}
        </NoteLine>
      ))}
      {v.info.map((i) => (
        <NoteLine guide key={i.id}>
          <span>{i.label}</span>
          {advice(i.id)}
        </NoteLine>
      ))}
      {v.skipped.map((s) => (
        <p className="form-reason" key={s.reason}>
          {skippedLine(s)}
        </p>
      ))}
    </>
  );
}
