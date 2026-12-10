import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  registerBuiltinSpecs,
  reviewClips,
  specFor,
  type KpFrame,
  type ReviewClip,
  type ReviewReport,
  type View,
} from '../src/index';

/**
 * 데이터셋 검토 CLI. 관절 파일을 읽어 운동별로 반복을 나누고 판정 분포를 낸다.
 * 사용법: npm run review -w packages/core -- [--mendeley <폴더>] [--kaggle <폴더>]
 *         [--mendeley-map 폴더=운동id,...] [--mydeadlift <폴더> [--mydeadlift-as <운동id>]]
 *         [--penn <pred.jsonl> --penn-index <index.json>] [--out <폴더>]
 * --mendeley-map 예: bicep_curl=dumbbellCurl,shoulder=lateralRaise (없으면 push_up=pushup)
 * penn-index는 `python -I ml/scripts/penn_index.py <labels 폴더> <index.json>`으로 미리 만든다.
 * 결과는 입력 내용을 복사하지 않고 집계만 쓴다.
 */
const DEFAULT_OUT = 'D:/work-out-mate-data/ml-data/review/';
const FRAME_MS = 1000 / 30;

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const args = process.argv.slice(2);
function opt(name: string): string | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) fail(`${name} 뒤에 값이 필요합니다`);
  return v;
}

const mendeleyDir = opt('--mendeley');
const kaggleDir = opt('--kaggle');
const pennPred = opt('--penn');
const pennIndex = opt('--penn-index');
const mendeleyMapArg = opt('--mendeley-map');
const mydeadliftDir = opt('--mydeadlift');
const mydeadliftAs = opt('--mydeadlift-as') ?? 'deadlift';
const outDir = opt('--out') ?? DEFAULT_OUT;
if (!mendeleyDir && !kaggleDir && !pennPred && !mydeadliftDir) {
  fail('사용법: npm run review -w packages/core -- [--mendeley <폴더> [--mendeley-map 폴더=운동id,...]] [--kaggle <폴더>] [--mydeadlift <폴더> [--mydeadlift-as <운동id>]] [--penn <pred.jsonl> --penn-index <index.json>] [--out <폴더>]');
}
if (pennPred && !existsSync(pennPred)) fail(`파일을 찾을 수 없습니다: ${pennPred}`);
if (pennPred && !pennIndex) fail('--penn에는 --penn-index <json>이 함께 필요합니다');
if (pennIndex && !existsSync(pennIndex)) fail(`파일을 찾을 수 없습니다: ${pennIndex}`);
for (const d of [mendeleyDir, kaggleDir, mydeadliftDir]) {
  if (d && !existsSync(d)) fail(`폴더를 찾을 수 없습니다: ${d}`);
}

type PoseFile = { frames?: { t: number; k: number[][] | null; s: number[] | null }[] };

/** 관절 파일 하나를 KpFrame으로. 깨졌으면 빈 배열(검토에서 건너뜀으로 센다). */
function readPoseFile(path: string): KpFrame[] {
  try {
    const d = JSON.parse(readFileSync(path, 'utf8')) as PoseFile;
    if (!Array.isArray(d.frames)) return [];
    return d.frames.map((f) => ({
      t: f.t,
      kps:
        Array.isArray(f.k) && f.k.length === 26
          ? f.k.map((p, i) => ({ x: p[0]!, y: p[1]!, score: f.s?.[i] ?? 1 }))
          : null,
    }));
  } catch {
    console.error(`경고: 읽을 수 없는 파일을 건너뜁니다: ${path}`);
    return [];
  }
}

const byExercise = new Map<string, ReviewClip[]>();
function add(exercise: string, clip: ReviewClip): void {
  byExercise.set(exercise, [...(byExercise.get(exercise) ?? []), clip]);
}

/** `폴더=운동id,폴더=운동id` 해석. 없으면 기존 동작(push_up=pushup) */
function parseMendeleyMap(arg: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (arg === undefined) return map.set('push_up', 'pushup');
  for (const part of arg.split(',')) {
    const m = /^([A-Za-z0-9_]+)=([A-Za-z0-9_]+)$/.exec(part.trim());
    if (!m) fail(`--mendeley-map 형식이 틀렸습니다(폴더=운동id,...): ${part}`);
    map.set(m[1]!, m[2]!);
  }
  return map;
}
const mendeleyMap = parseMendeleyMap(mendeleyMapArg);

const MENDELEY_VIEW: Record<string, View> = { side: 'side', front: 'front', diagonal: 'diag45' };
if (mendeleyDir) {
  for (const f of readdirSync(mendeleyDir).sort()) {
    const m = /^([A-Za-z0-9_]+?)__(good|bad)__(side|front|diagonal)__.*\.json$/.exec(f);
    const exercise = m ? mendeleyMap.get(m[1]!) : undefined;
    if (!m || !exercise) continue;
    add(exercise, {
      source: 'mendeley',
      id: f,
      view: MENDELEY_VIEW[m[3]!]!,
      label: m[2] as 'good' | 'bad',
      frames: readPoseFile(join(mendeleyDir, f)),
    });
  }
}
if (kaggleDir) {
  for (const f of readdirSync(kaggleDir).sort()) {
    const label = f.startsWith('Correct sequence__') ? 'good' : f.startsWith('Wrong sequence__') ? 'bad' : null;
    if (!label || !f.endsWith('.json')) continue;
    add('pushup', { source: 'kaggle', id: f, view: 'side', label, frames: readPoseFile(join(kaggleDir, f)) });
  }
}

/** mydeadlift 파일 이름 접두어 -> 좋음/나쁨과 오류 종류 이름 */
const MYDEADLIFT_PREFIX: { prefix: string; label: 'good' | 'bad'; kind: string }[] = [
  { prefix: 'Gerakan Benar__', label: 'good', kind: '정상' },
  { prefix: 'Lutut Lebih Jari Kaki__', label: 'bad', kind: '무릎 발끝 넘음' },
  { prefix: 'Punggung Bungkuk__', label: 'bad', kind: '등 굽음' },
];
/** 영상 id -> 오류 종류(mydeadlift만) */
const mydeadliftKind = new Map<string, string>();
if (mydeadliftDir) {
  for (const f of readdirSync(mydeadliftDir).sort()) {
    const p = MYDEADLIFT_PREFIX.find((x) => f.startsWith(x.prefix));
    if (!p || !f.endsWith('.json')) continue;
    mydeadliftKind.set(f, p.kind);
    add(mydeadliftAs, { source: 'mydeadlift', id: f, view: 'side', label: p.label, frames: readPoseFile(join(mydeadliftDir, f)) });
  }
}

const PENN_ACTION: Record<string, string> = { pushup: 'pushup', pullup: 'pullup', bench_press: 'dumbbellBench' };

async function loadPenn(pred: string, indexPath: string): Promise<void> {
  let index: { clip: string; action: string; pose: string }[];
  try {
    index = JSON.parse(readFileSync(indexPath, 'utf8'));
  } catch {
    fail(`penn-index를 읽을 수 없습니다: ${indexPath}`);
  }
  // 클립 -> 운동·view. 대응이 없거나 뒷모습이면 아예 읽지 않는다.
  const wanted = new Map<string, { exercise: string; view: View }>();
  for (const e of index) {
    const exercise = PENN_ACTION[e.action];
    if (!exercise || e.pose === 'back') continue;
    const view: View = e.pose === 'front' ? (exercise === 'dumbbellBench' ? 'feet' : 'front') : 'side';
    wanted.set(e.clip, { exercise, view });
  }
  const frames = new Map<string, { n: number; f: KpFrame }[]>();
  const rl = createInterface({ input: createReadStream(pred, 'utf8'), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let rec: { id: string; kps: number[][] };
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const us = rec.id.lastIndexOf('_');
    const clip = rec.id.slice(0, us);
    if (!wanted.has(clip)) continue;
    const n = Number(rec.id.slice(us + 1));
    const kps = Array.isArray(rec.kps) && rec.kps.length === 26 ? rec.kps.map((p) => ({ x: p[0]!, y: p[1]!, score: p[2] ?? 0 })) : null;
    frames.set(clip, [...(frames.get(clip) ?? []), { n, f: { t: n * FRAME_MS, kps } }]);
  }
  for (const [clip, list] of frames) {
    const w = wanted.get(clip)!;
    add(w.exercise, {
      source: 'penn',
      id: clip,
      view: w.view,
      label: null,
      frames: list.sort((a, b) => a.n - b.n).map((x) => x.f),
    });
  }
}

const pct = (n: number | null) => (n === null ? '-' : `${(n * 100).toFixed(0)}%`);
const num = (n: number | null) => (n === null ? '-' : n.toFixed(2));

const SOURCE_NAME: Record<string, string> = { penn: 'Penn', mendeley: 'Mendeley', kaggle: 'Kaggle', mydeadlift: 'mydeadlift' };
const SOURCE_ORDER = ['penn', 'mendeley', 'kaggle', 'mydeadlift'];

/** 출처별 줄: 영상·사용·반복 수와 항목별 걸린 영상 비율 */
function sourceTable(bySource: Record<string, ReviewReport>, ids: string[]): string[] {
  const lines = [
    '## 출처별',
    '',
    `| 출처 | 영상 | 사용 | 반복 | ${ids.map((id) => `${id} 걸림`).join(' | ')} |`,
    `|---|---|---|---|${ids.map(() => '---|').join('')}`,
  ];
  const sources = Object.keys(bySource).sort((a, b) => SOURCE_ORDER.indexOf(a) - SOURCE_ORDER.indexOf(b));
  for (const src of sources) {
    const r = bySource[src]!;
    const hit = ids.map((id) => pct(r.checks.find((c) => c.id === id)?.hitRate ?? null));
    lines.push(`| ${SOURCE_NAME[src] ?? src} | ${r.nClips} | ${r.nUsed} | ${r.nReps} | ${hit.join(' | ')} |`);
  }
  return lines;
}

/** 오류 종류별 줄: mydeadlift 영상을 파일 이름 접두어 종류로 나눠 같은 계산을 한다 */
function kindTable(spec: Parameters<typeof reviewClips>[0], clips: ReviewClip[], ids: string[]): string[] {
  const mine = clips.filter((c) => c.source === 'mydeadlift');
  if (mine.length === 0) return [];
  const lines = [
    '## 오류 종류별 (mydeadlift)',
    '',
    `| 종류 | 영상 | 사용 | 반복 | ${ids.map((id) => `${id} 걸림`).join(' | ')} |`,
    `|---|---|---|---|${ids.map(() => '---|').join('')}`,
  ];
  for (const p of MYDEADLIFT_PREFIX) {
    const sub = mine.filter((c) => mydeadliftKind.get(c.id) === p.kind);
    if (sub.length === 0) continue;
    const r = reviewClips(spec, sub);
    const hit = ids.map((id) => pct(r.checks.find((c) => c.id === id)?.hitRate ?? null));
    lines.push(`| ${p.kind} | ${r.nClips} | ${r.nUsed} | ${r.nReps} | ${hit.join(' | ')} |`);
  }
  return [...lines, ''];
}

/** 판정이 기대는 근사. 해당 운동·출처에 맞는 것만 적는다 */
function approximations(exercise: string, sources: string[]): string[] {
  const notes: string[] = [];
  if (exercise === 'dumbbellBench' && sources.includes('penn')) {
    notes.push('- Penn bench_press는 바벨 영상인데 덤벨 벤치프레스 설정으로 판정한다.');
    notes.push('- Penn 정면(front) 벤치 영상은 발 쪽 보기(feet)로 가정한다.');
  }
  notes.push('- 반복 시각은 오프라인 나누기 뒤 refineRepTimings로 다듬은 시각이다. 앱도 카운터 시각을 같은 정의로 다듬어 판정한다.');
  return ['## 근사', '', ...notes];
}

function toMarkdown(r: ReviewReport, label: string, bySource: Record<string, ReviewReport>, kinds: string[]): string {
  const s = r.nSkipped;
  const lines = [
    `# 데이터셋 검토: ${label}`,
    '',
    `- 영상 ${r.nClips}개 중 ${r.nUsed}개 사용, 반복 ${r.nReps}회`,
    `- 건너뜀: 관절 없음 ${s.emptyFrames}, 반복 0 ${s.noReps}, 설정에 없는 보기 방향 ${s.viewNotInSpec}`,
    `- 기준 물체 추정 성공률: ${pct(r.referenceOkRate)}`,
    '',
    '| 항목 | 값 낸 비율 | 걸린 영상 | 좋음 걸림 | 나쁨 걸림 | 값 p10 | p50 | p90 |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const c of r.checks) {
    const g = c.byLabel?.good;
    const b = c.byLabel?.bad;
    lines.push(
      `| ${c.label} (${c.id}) | ${pct(c.judgedRate)} | ${pct(c.hitRate)} | ${g ? `${pct(g.hitRate)} (n=${g.n})` : '-'} | ${b ? `${pct(b.hitRate)} (n=${b.n})` : '-'} | ${num(c.values.p10)} | ${num(c.values.p50)} | ${num(c.values.p90)} |`,
    );
  }
  const ids = r.checks.map((c) => c.id);
  lines.push('', ...sourceTable(bySource, ids), '', ...kinds, ...approximations(r.exercise, Object.keys(bySource)));
  return lines.join('\n') + '\n';
}

async function main(): Promise<void> {
  if (pennPred && pennIndex) await loadPenn(pennPred, pennIndex);
  registerBuiltinSpecs();
  mkdirSync(outDir, { recursive: true });
  for (const id of new Set([...mendeleyMap.values(), ...(mydeadliftDir ? [mydeadliftAs] : [])])) {
    if (!specFor(id)) console.error(`경고: 등록되지 않은 운동이라 건너뜁니다: ${id}`);
  }
  for (const [exercise, clips] of byExercise) {
    const spec = specFor(exercise);
    if (!spec) continue;
    const report = reviewClips(spec, clips);
    // 출처별로도 같은 계산을 그 출처 영상만으로 한다
    const bySource: Record<string, ReviewReport> = {};
    for (const src of new Set(clips.map((c) => c.source))) {
      bySource[src] = reviewClips(spec, clips.filter((c) => c.source === src));
    }
    writeFileSync(join(outDir, `review-${exercise}.json`), JSON.stringify({ ...report, bySource }, null, 2));
    writeFileSync(join(outDir, `review-${exercise}.md`), toMarkdown(report, spec.label, bySource, kindTable(spec, clips, report.checks.map((c) => c.id))));
    console.log(`${exercise}: 영상 ${report.nClips}개, 사용 ${report.nUsed}개, 반복 ${report.nReps}회`);
  }
}

main().catch((e) => fail(String(e)));
