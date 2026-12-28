// 앱 안 "오픈소스 라이선스" 화면에 쓸 목록(src/legal/thirdPartyNotices.json)을 만든다.
// - npm: apps/app·packages/core의 dependencies를 따라가며 각 패키지의 LICENSE 원문을 모은다(타입 전용 패키지는 뺀다).
// - npm 밖(안드로이드 라이브러리·llama.cpp·모델·글꼴): 아래 EXTRA와 legal/ 폴더의 원문을 쓴다.
// 의존성을 바꾸면 다시 돌린다: node apps/app/scripts/third-party-notices.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n').trim();
const legal = (f) => read(join(app, 'legal', f));
const APACHE = legal('Apache-2.0.txt');

/** 번들에 들어가지 않는 타입 전용 패키지 */
const SKIP = /^(@types\/|undici-types$)/;

/** LICENSE 파일이 없는 패키지의 원문(패키지 정보의 저작권자로 채운다) */
const MIT = (who) => `MIT License\n\nCopyright (c) ${who}\n\n${legal('ionfilesystem-MIT.txt').split('\n').slice(4).join('\n')}`;
const NO_FILE = {
  'onnxruntime-web': () => MIT('Microsoft Corporation'),
  'onnxruntime-common': () => MIT('Microsoft Corporation'),
  'guid-typescript': () => `ISC License\n\nCopyright (c) nicolas\n\nPermission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.\n\nTHE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`,
  '@mediapipe/tasks-vision': () => `Copyright Google LLC\n\n${APACHE}`,
};

/** npm 밖에서 앱에 들어가거나 앱이 쓰는 것 */
const EXTRA = [
  { name: 'llama.cpp (ggml)', version: 'b12950', license: 'MIT', note: '폰에서 코치 모델을 실행합니다(NPU용 라이브러리 포함).', text: legal('llama.cpp-MIT.txt') },
  { name: 'Kanana 1.5 2.1B Instruct', license: 'Apache-2.0', note: 'Kakao Corp. 코치 모델의 바탕입니다. 솔로짐이 운동 코칭용으로 추가 학습해 고쳐 썼습니다.', text: `Copyright Kakao Corp.\n\n${APACHE}` },
  { name: 'MediaPipe Pose Landmarker (BlazePose GHUM Lite)', license: 'Apache-2.0', note: 'Google. 운동 중 관절 위치를 찾는 모델입니다.', text: `Copyright Google LLC\n\n${APACHE}` },
  { name: 'MediaPipe Pose Landmarker (BlazePose GHUM Heavy)', license: 'Apache-2.0', note: 'Google. 운동 뒤 자세 분석에 쓰는 관절 모델입니다.', text: `Copyright Google LLC\n\n${APACHE}` },
  { name: 'AndroidX', license: 'Apache-2.0', note: 'The Android Open Source Project.', text: `Copyright The Android Open Source Project\n\n${APACHE}` },
  { name: 'Kotlin Coroutines', license: 'Apache-2.0', note: 'JetBrains s.r.o.', text: `Copyright 2016-2024 JetBrains s.r.o. and Kotlin Programming Language contributors\n\n${APACHE}` },
  { name: 'Apache Cordova Android', license: 'Apache-2.0', note: 'The Apache Software Foundation.', text: `Copyright The Apache Software Foundation\n\n${APACHE}` },
  { name: 'ionfilesystem-android', version: '1.1.1', license: 'MIT', text: legal('ionfilesystem-MIT.txt') },
  { name: 'Pretendard', license: 'OFL-1.1', note: '글꼴입니다. 제작자가 배포한 공식 서브셋 파일(v1.3.9)을 그대로 씁니다.', text: read(join(app, 'src/assets/fonts/LICENSE-Pretendard.txt')) },
  { name: 'Barlow Condensed', license: 'OFL-1.1', note: '글꼴입니다.', text: read(join(app, 'src/assets/fonts/LICENSE-BarlowCondensed.txt')) },
];

function findPackage(name, from) {
  for (let d = from; ; d = dirname(d)) {
    const p = join(d, 'node_modules', name, 'package.json');
    if (existsSync(p)) return p;
    if (dirname(d) === d) return null;
  }
}

function collectNpm() {
  const seen = new Map();
  const walk = (name, from) => {
    if (SKIP.test(name) || name.startsWith('@wom/')) return;
    const p = findPackage(name, from);
    if (!p) throw new Error(`패키지를 찾지 못했습니다: ${name} (npm 의존성을 먼저 설치해야 합니다)`);
    const j = JSON.parse(readFileSync(p, 'utf8'));
    if (seen.has(j.name)) return;
    const dir = dirname(p);
    const file = readdirSync(dir).find((f) => /^(licen[sc]e)(\.(md|txt))?$/i.test(f));
    const text = file ? read(join(dir, file)) : NO_FILE[j.name]?.();
    if (!text) throw new Error(`라이선스 원문이 없습니다: ${j.name} — NO_FILE에 넣어야 합니다`);
    const license = j.license === 'SEE LICENSE IN LICENSE.txt' ? 'Apache-2.0' : j.license;
    seen.set(j.name, { name: j.name, version: j.version, license, text });
    for (const d of Object.keys(j.dependencies ?? {})) walk(d, dir);
  };
  for (const pkg of ['package.json', '../../packages/core/package.json']) {
    const pj = resolve(app, pkg);
    for (const d of Object.keys(JSON.parse(readFileSync(pj, 'utf8')).dependencies ?? {})) walk(d, dirname(pj));
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Apache-2.0 원문은 licenses에 한 번만 두고, 항목에는 원문 앞의 저작권 줄만 남긴다. */
function shareApache(item) {
  if (item.license !== 'Apache-2.0') return item;
  const at = item.text.search(/^\s*Apache License\s*$/m);
  if (at < 0) throw new Error(`Apache-2.0 원문을 찾지 못했습니다: ${item.name}`);
  return { ...item, text: item.text.slice(0, at).trim(), shared: 'Apache-2.0' };
}

const out = join(app, 'src/legal/thirdPartyNotices.json');
const items = [...EXTRA, ...collectNpm()].map(shareApache);
writeFileSync(out, `${JSON.stringify({ licenses: { 'Apache-2.0': APACHE }, items }, null, 1)}\n`);
console.log(`${out}: ${items.length}개`);
