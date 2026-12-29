import type { ShortEnd } from '@wom/core';

const CHOICES: Array<[ShortEnd, string]> = [
  ['failure', '실패 지점 도달'],
  ['stopped', '그냥 그만둠'],
];

export type ShortEndCardProps = {
  /** 어느 세트인지(여러 카드를 보이는 화면에서만) */
  title?: string;
  value?: ShortEnd;
  onChoose: (value: ShortEnd) => void;
};

/** 목표 전에 끝난 세트를 어떻게 끝냈는지 묻는 카드. 고른 버튼은 눌린 모양이고 다시 눌러 바꿀 수 있다 */
export function ShortEndCard({ title, value, onChoose }: ShortEndCardProps) {
  return (
    <div className="panel short-end" role="group" aria-label={title ? `${title} 끝난 이유` : '끝난 이유'}>
      {title && <p className="label short-end-title">{title}</p>}
      <p className="short-end-question">목표보다 적게 끝났습니다. 어떻게 끝났습니까?</p>
      <div className="short-end-choices">
        {CHOICES.map(([kind, text]) => (
          <button key={kind} type="button" className="btn short-end-choice" aria-pressed={value === kind} onClick={() => onChoose(kind)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
