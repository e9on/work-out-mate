import { useEffect, useState } from 'react';

export type NoticeItem = {
  name: string;
  version?: string;
  license: string;
  /** 무엇에 쓰는지·누가 만들었는지 한 줄 */
  note?: string;
  /** 라이선스 원문(shared가 있으면 그 앞의 저작권 줄만) */
  text: string;
  /** 같이 보여 줄 공통 원문 이름(licenses의 키) */
  shared?: string;
};
export type Notices = { licenses: Record<string, string>; items: NoticeItem[] };

/**
 * 원문의 줄바꿈은 좁은 폰 화면에서 들쭉날쭉해 보여서, 문단 안의 줄바꿈은 이어 붙인다.
 * 빈 줄(문단 경계)과 목록처럼 보이는 줄(들여쓰기·번호·기호로 시작)은 그대로 둔다.
 */
export function reflow(text: string): string {
  return text.replace(/([^\n])\n[ \t]*(?![ \t\n\-*•(]|\d+[.)]|[a-z][.)] )/g, '$1 ');
}

/** 목록은 이 화면을 열 때만 불러온다(앱 시작을 느리게 하지 않게). 시험은 load를 바꿔 넣는다. */
const loadNotices = async (): Promise<Notices> => (await import('../legal/thirdPartyNotices.json')).default as Notices;

/** 설정 → 오픈소스 라이선스: 앱이 쓰는 오픈소스 소프트웨어·모델·글꼴과 그 라이선스 원문. */
export function OssNotices({ onBack, load = loadNotices }: { onBack: () => void; load?: () => Promise<Notices> }) {
  const [notices, setNotices] = useState<Notices | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    load().then(
      (n) => alive && setNotices(n),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [load]);

  return (
    <main className="screen settings notices">
      <h1 className="settings-title">오픈소스 라이선스</h1>
      <p className="label settings-note">솔로짐은 아래 오픈소스 소프트웨어, 모델, 글꼴을 씁니다. 이름을 누르면 라이선스 원문이 보입니다.</p>
      {failed && (
        <p role="alert" className="error-text">
          목록을 불러오지 못했습니다.
        </p>
      )}
      {!notices && !failed && (
        <p role="status" className="label settings-note">
          불러오는 중입니다
        </p>
      )}
      {notices && (
        <ul className="notices-list">
          {notices.items.map((it) => (
            <li key={it.name}>
              <details className="list-item notices-item">
                <summary>
                  <span className="settings-name">
                    <span>
                      {it.name}
                      {it.version && <span className="label"> {it.version}</span>}
                    </span>
                    <span className="label settings-sub">
                      {it.license}
                      {it.note && ` · ${it.note}`}
                    </span>
                  </span>
                </summary>
                {it.text && <p className="notices-text">{reflow(it.text)}</p>}
                {it.shared && <p className="notices-text">{reflow(notices.licenses[it.shared] ?? '')}</p>}
              </details>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-ghost" onClick={onBack}>
        설정으로
      </button>
    </main>
  );
}
