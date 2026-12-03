// 로고 SVG에서 안드로이드 PNG 자원을 만든다(로고를 바꿨을 때 한 번 다시 돌린다).
// - mipmap-*/ic_launcher.png, ic_launcher_round.png: Android 7(API 24~25)용 아이콘. 8 이상은 벡터 적응형 아이콘을 쓴다.
// - drawable*/splash.png: 처음 화면 그림(검정 바탕 가운데 로고). 크기는 기존 파일 크기를 그대로 쓴다.
// 그림은 src/screens/Logo.tsx와 같은 좌표(120)를 쓴다. Chrome 헤드리스로 그린다(인터넷 사용 없음).
// 사용: node apps/app/scripts/brand-assets.mjs  (CHROME 환경 변수로 chrome.exe 경로를 바꿀 수 있다)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const res = resolve(here, '../android/app/src/main/res');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const MARK = `
  <g stroke="#f4ffc2" stroke-width="2.6" stroke-linecap="round" opacity="0.9">
    <path d="M60 19 L60 26"/><path d="M50 22 L53.5 27.5"/><path d="M70 22 L66.5 27.5"/>
  </g>
  <g fill="#0d0e0c" stroke="#d8ff3a" stroke-width="2.4" stroke-linejoin="round">
    <rect x="46" y="55" width="28" height="9" rx="2"/>
    <rect x="19" y="51" width="9" height="17" rx="3"/><rect x="92" y="51" width="9" height="17" rx="3"/>
    <rect x="25" y="41" width="12" height="38" rx="6"/><rect x="83" y="41" width="12" height="38" rx="6"/>
    <rect x="33" y="31" width="19" height="58" rx="9.5"/><rect x="68" y="31" width="19" height="58" rx="9.5"/>
  </g>
  <g fill="none" stroke="#d8ff3a" stroke-width="2.2" stroke-linecap="round">
    <path d="M37.5 54 Q39.5 51 41.5 54"/><path d="M44 54 Q46 51 48 54"/><path d="M38.5 60 Q42.5 64.5 46.5 60"/>
    <path d="M72 54 Q74 51 76 54"/><path d="M78.5 54 Q80.5 51 82.5 54"/><path d="M73 60 Q77 64.5 81 60"/>
  </g>`;
const GRAD = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2ff5c"/><stop offset="1" stop-color="#8fdc00"/></linearGradient></defs>`;
const square = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 120 120">${GRAD}<rect x="4" y="4" width="112" height="112" rx="30" fill="url(#g)"/>${MARK}</svg>`;
const round = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 120 120">${GRAD}<circle cx="60" cy="60" r="56" fill="url(#g)"/>${MARK}</svg>`;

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

try {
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
