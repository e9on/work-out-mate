import mark from './logoMark.json';

/** 앱 화면에서 그림을 키우는 배율. 안드로이드 적응형 아이콘은 둥글게 잘려서 brand-assets.mjs가 더 작게 그린다. */
const SCALE = 1.15;
const [cx = 60, cy = 60] = mark.center;
const transform = `translate(${60 - cx * SCALE} ${60 - cy * SCALE}) scale(${SCALE})`;

/**
 * 앱 로고: 검은 둥근 사각형 위에서 등을 보이며 양팔 이두 포즈를 하는 사람(고개는 왼쪽).
 * 그림은 logoMark.json 한 곳에만 있다. 바꾼 뒤 `node apps/app/scripts/brand-assets.mjs`로
 * 안드로이드 아이콘(벡터·PNG)과 처음 화면 그림을 다시 만든다.
 * 인라인 style 없이 SVG 속성으로만 그린다(CSP).
 */
export function Logo({ size }: { size: number }) {
  return (
    <svg className="logo" viewBox="0 0 120 120" width={size} height={size} role="img" aria-label="솔로짐 로고">
      <rect x="4" y="4" width="112" height="112" rx="30" fill={mark.background} />
      <g transform={transform}>
        <g className="logo-body" fill={mark.body}>
          {mark.fills.map((d) => (
            <path key={d} d={d} />
          ))}
          <path className="logo-head" d={mark.head} />
        </g>
        <g
          className="logo-muscles"
          fill="none"
          stroke={mark.line}
          strokeWidth={mark.lineWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {mark.lines.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </g>
    </svg>
  );
}
