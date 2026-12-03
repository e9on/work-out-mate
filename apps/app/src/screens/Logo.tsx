/** 앱 로고(W 선과 점). 로고가 바뀌면 이 파일만 고친다. 색은 SVG 속성과 class로만 정한다. */
export function Logo({ size }: { size: number }) {
  return (
    <svg className="logo" viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Work Out Mate 로고">
      <rect className="logo-bg" width="64" height="64" rx="18" fill="currentColor" />
      <path className="logo-mark" d="M12 22 L20 44 L28 28 L36 44 L44 22" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle className="logo-mark" cx="50" cy="20" r="4" fill="currentColor" />
    </svg>
  );
}
