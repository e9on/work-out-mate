import { useId } from 'react';

/**
 * 앱 로고: 라임 둥근 사각형 위의 웃는 바벨(같이 운동하는 친구 둘). 로고가 바뀌면 이 파일과
 * android/app/src/main/res/drawable/ic_launcher_foreground.xml, scripts/brand-assets.mjs를 같이 고친다.
 * 인라인 style 없이 SVG 속성으로만 그린다(CSP). 그라데이션 id는 한 화면에 여러 개 그려도 겹치지 않게 useId로 만든다.
 */
export function Logo({ size }: { size: number }) {
  const gid = `logo-bg-${useId().replace(/:/g, '')}`;
  return (
    <svg className="logo" viewBox="0 0 120 120" width={size} height={size} role="img" aria-label="Work Out Mate 로고">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e2ff5c" />
          <stop offset="1" stopColor="#8fdc00" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="112" height="112" rx="30" fill={`url(#${gid})`} />
      <g stroke="#f4ffc2" strokeWidth="2.6" strokeLinecap="round" opacity="0.9">
        <path d="M60 19 L60 26" />
        <path d="M50 22 L53.5 27.5" />
        <path d="M70 22 L66.5 27.5" />
      </g>
      <g fill="#0d0e0c" stroke="#d8ff3a" strokeWidth="2.4" strokeLinejoin="round">
        <rect x="46" y="55" width="28" height="9" rx="2" />
        <rect x="19" y="51" width="9" height="17" rx="3" />
        <rect x="92" y="51" width="9" height="17" rx="3" />
        <rect x="25" y="41" width="12" height="38" rx="6" />
        <rect x="83" y="41" width="12" height="38" rx="6" />
        <rect className="logo-plate" x="33" y="31" width="19" height="58" rx="9.5" />
        <rect className="logo-plate" x="68" y="31" width="19" height="58" rx="9.5" />
      </g>
      <g fill="none" stroke="#d8ff3a" strokeWidth="2.2" strokeLinecap="round">
        <g className="logo-face">
          <path d="M37.5 54 Q39.5 51 41.5 54" />
          <path d="M44 54 Q46 51 48 54" />
          <path d="M38.5 60 Q42.5 64.5 46.5 60" />
        </g>
        <g className="logo-face">
          <path d="M72 54 Q74 51 76 54" />
          <path d="M78.5 54 Q80.5 51 82.5 54" />
          <path d="M73 60 Q77 64.5 81 60" />
        </g>
      </g>
    </svg>
  );
}
