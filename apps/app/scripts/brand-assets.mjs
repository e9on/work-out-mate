// 로고 SVG에서 안드로이드 PNG 자원을 만든다(로고를 바꿨을 때 한 번 다시 돌린다).
// - mipmap-*/ic_launcher.png, ic_launcher_round.png: Android 7(API 24~25)용 아이콘. 8 이상은 벡터 적응형 아이콘을 쓴다.
// - drawable*/ic_launcher_foreground.xml, ic_launcher_background.xml: Android 8 이상 적응형 아이콘(벡터).
// - drawable*/splash.png: 처음 화면 그림(검정 바탕 가운데 로고). 크기는 기존 파일 크기를 그대로 쓴다.
// 그림은 src/screens/logoMark.json(Logo.tsx와 같은 파일)에서 읽는다. Chrome 헤드리스로 그린다(인터넷 사용 없음).
// 사용: node apps/app/scripts/brand-assets.mjs  (미리보기만: --preview <png 경로>)
//  (CHROME 환경 변수로 chrome.exe 경로를 바꿀 수 있다)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const res = resolve(here, '../android/app/src/main/res');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const mark = JSON.parse(readFileSync(resolve(here, '../src/screens/logoMark.json'), 'utf8'));

/** 120 좌표 그림을 (60,60) 가운데로 옮기고 s배 키운 SVG 조각 */
function markSvg(s) {
  const [cx, cy] = mark.center;
  const fills = [...mark.fills, mark.head].map((d) => `<path d="${d}"/>`).join('');
  const lines = mark.lines.map((d) => `<path d="${d}"/>`).join('');
  return `<g transform="translate(${60 - cx * s} ${60 - cy * s}) scale(${s})"><g fill="${mark.body}">${fills}</g><g fill="none" stroke="${mark.line}" stroke-width="${mark.lineWidth}" stroke-linecap="round" stroke-linejoin="round">${lines}</g></g>`;
}
const svg = (n, shape, s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 120 120">${shape}${markSvg(s)}</svg>`;
const square = (n) => svg(n, `<rect x="4" y="4" width="112" height="112" rx="30" fill="${mark.background}"/>`, 1.15);
const round = (n) => svg(n, `<circle cx="60" cy="60" r="56" fill="${mark.background}"/>`, 1.05);

/** 안드로이드 8 이상 적응형 아이콘(벡터). 둥글게 잘려도 남는 66dp 원 안에 들도록 0.72배로 그린다. */
function writeVectors() {
  const s = 0.72;
  const [cx, cy] = mark.center;
  const fill = (d, cls) => `    <path android:name="${cls}" android:pathData="${d}" android:fillColor="#FF${mark.body.slice(1)}"/>`;
  const line = (d) =>
    `    <path android:name="logo-muscle" android:pathData="${d}" android:strokeColor="#FF${mark.line.slice(1)}" android:strokeWidth="${mark.lineWidth}" android:strokeLineCap="round" android:strokeLineJoin="round"/>`;
  const body = [...mark.fills.map((d) => fill(d, 'logo-body')), fill(mark.head, 'logo-head'), ...mark.lines.map(line)].join('\n');
  const fg = `<?xml version="1.0" encoding="utf-8"?>
<!-- 앱 아이콘 전경: 등을 보이며 양팔 이두 포즈(고개는 왼쪽). src/screens/logoMark.json에서 scripts/brand-assets.mjs가 만든다(손으로 고치지 않는다). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <group android:scaleX="${s}" android:scaleY="${s}" android:translateX="${(54 - cx * s).toFixed(2)}" android:translateY="${(54 - cy * s).toFixed(2)}">
${body}
  </group>
</vector>
`;
  const bg = `<?xml version="1.0" encoding="utf-8"?>
<!-- 앱 아이콘 배경: 검정(${mark.background}). scripts/brand-assets.mjs가 만든다. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <path android:pathData="M0,0h108v108h-108z" android:fillColor="#FF${mark.background.slice(1)}"/>
</vector>
`;
  for (const dir of ['drawable', 'drawable-v24']) {
    const out = join(res, dir, 'ic_launcher_foreground.xml');
    try {
      readFileSync(out);
    } catch {
      continue;
    }
    writeFileSync(out, fg);
    console.log(out);
  }
  writeFileSync(join(res, 'drawable', 'ic_launcher_background.xml'), bg);
}

/** PNG 가로·세로(IHDR) */
function pngSize(path) {
  const b = readFileSync(path);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const work = mkdtempSync(join(tmpdir(), 'wom-brand-'));
function shoot(out, w, h, body, bg) {
  const page = join(work, 'p.html');
  writeFileSync(page, `<!doctype html><html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${bg};display:flex;align-items:center;justify-content:center">${body}</body></html>`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--default-background-color=${bg === 'transparent' ? '00000000' : 'ff0b0b0c'}`, `--window-size=${w},${h}`, `--screenshot=${out}`, pathToFileURL(page).href], { stdio: 'ignore' });
  console.log(`${out} ${w}x${h}`);
}

writeVectors();
try {
  if (process.argv[2] === '--preview') {
    shoot(resolve(process.argv[3]), 512, 512, square(512), 'transparent');
    process.exit(0);
  }
  const DENSITY = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, n] of Object.entries(DENSITY)) {
    shoot(join(res, `mipmap-${d}`, 'ic_launcher.png'), n, n, square(n), 'transparent');
    shoot(join(res, `mipmap-${d}`, 'ic_launcher_round.png'), n, n, round(n), 'transparent');
  }
  const splashDirs = ['drawable', ...['port', 'land'].flatMap((o) => Object.keys(DENSITY).map((d) => `drawable-${o}-${d}`))];
  for (const dir of splashDirs) {
    const out = join(res, dir, 'splash.png');
    const [w, h] = pngSize(out);
    const n = Math.round(Math.min(w, h) * 0.34);
    shoot(out, w, h, square(n), '#0b0b0c');
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
