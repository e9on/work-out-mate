export type Tab = 'home' | 'form' | 'coach' | 'history' | 'settings';

const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: '홈' },
  { id: 'form', label: '자세' },
  { id: 'coach', label: '코치' },
  { id: 'history', label: '기록' },
  { id: 'settings', label: '설정' },
];

/** 화면 아래에 붙는 주 메뉴. 글자만 쓰고, 현재 탭은 aria-current로 표시한다. */
export function TabBar({ current, onSelect }: { current: Tab; onSelect: (t: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="주 메뉴">
      {TABS.map((t) => (
        <button key={t.id} type="button" className="tabbar-item" aria-current={t.id === current ? 'page' : undefined} onClick={() => onSelect(t.id)}>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
