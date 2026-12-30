import type { ShortEnd } from '@wom/core';

/** 목표보다 적게 끝난 세트 */
const SHORT = {
  question: '목표보다 적게 끝났습니다. 어떻게 끝났습니까?',
  choices: [['failure', '실패 지점 도달'], ['stopped', '그냥 그만둠']] as Array<[ShortEnd, string]>,
};
/** 목표를 채운 세트: 마지막 반복이 실패 지점이었는지 묻는다('stopped'는 여유가 있었다는 뜻) */
const MET = {
  question: '마지막 반복에서 실패 지점에 도달했습니까?',
  choices: [['failure', '실패 지점 도달'], ['stopped', '아직 여유 있음']] as Array<[ShortEnd, string]>,
};

export type ShortEndCardProps = {
  /** 어느 세트인지(여러 카드를 보이는 화면에서만) */
  title?: string;
  /** 목표를 채운 세트인가(질문과 버튼 말이 다르다) */
  metTarget: boolean;
  value?: ShortEnd;
  onChoose: (value: ShortEnd) => void;
};

/** 세트가 실패 지점에서 끝났는지 묻는 카드. 고른 버튼은 눌린 모양이고 다시 눌러 바꿀 수 있다 */
export function ShortEndCard({ title, metTarget, value, onChoose }: ShortEndCardProps) {
  const { question, choices } = metTarget ? MET : SHORT;
  return (
    <div className="panel short-end" role="group" aria-label={title ? `${title} 끝난 이유` : '끝난 이유'}>
      {title && <p className="label short-end-title">{title}</p>}
      <p className="short-end-question">{question}</p>
      <div className="short-end-choices">
        {choices.map(([kind, text]) => (
          <button key={kind} type="button" className="btn short-end-choice" aria-pressed={value === kind} onClick={() => onChoose(kind)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
