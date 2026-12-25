/**
 * Batch-renders Warm Studio (light) and Nocturnal Calm (dark) library tile PNGs for every exercise
 * with a 3D clip, and writes `src/data/exercise-photos-studio.ts` so `ExerciseTile` can switch
 * tile photos cleanly when Studio UI is active.
 *
 *   node scripts/render-studio-photos.mjs
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZE = { width: 960, height: 540 };

const PALETTES = {
  light: {
    background: '#EAE4D8',
    mat: '#DDD5C6',
    near: '#1E4D45',
    far: '#7A9E96',
    shadow: '#191917',
    accent: '#C4653F',
    strap: '#B33A2E',
    scenery: { light: '#D8D0C0', mid: '#C8BFAE', dark: '#B7AD9A' },
    phone: { body: '#262522', screen: '#9AA89F', reading: '#191917', band: '#494640' },
    tape: { strip: '#D9B662', marks: '#5B4A1E' },
    dumbbell: { handle: '#494640', weight: '#262522' },
  },
  dark: {
    background: '#1D1B18',
    mat: '#272420',
    near: '#73A396',
    far: '#456159',
    shadow: '#0A0908',
    accent: '#D99B43',
    strap: '#E06C61',
    scenery: { light: '#35312B', mid: '#2C2823', dark: '#23201C' },
    phone: { body: '#3B3731', screen: '#7D8E86', reading: '#141311', band: '#57524A' },
    tape: { strip: '#C9A452', marks: '#3D3114' },
    dumbbell: { handle: '#57524A', weight: '#3B3731' },
  },
};

const OUTLINE = 4.5;
const DUMBBELL_OUTLINE = 3;
const FINGER_LINE = 1.8;
const FLOOR_LINE = 4;

const browser =
  process.env.CHROME ??
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((p) => existsSync(p));
if (!browser) {
  console.error('No Chrome or Chromium found.');
  process.exit(1);
}

const src = pathToFileURL(join(ROOT, 'src') + '/').href;
const hooks = `export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) return next(new URL(specifier.slice(2) + '.ts', ${JSON.stringify(src)}).href, context);
  return next(specifier, context);
}
export async function load(url, context, next) {
  if (url.startsWith(${JSON.stringify(src)}) && url.endsWith('.ts')) return next(url, { ...context, format: 'module-typescript' });
  return next(url, context);
}`;
register(`data:text/javascript,${encodeURIComponent(hooks)}`);

const rig = await import(pathToFileURL(join(ROOT, 'src/lib/rig3d.ts')).href);
const clipsJson = JSON.parse(readFileSync(join(ROOT, 'src/data/exercise-animations-3d.json'), 'utf8'));
const exercisesSource = readFileSync(join(ROOT, 'src/data/exercises.ts'), 'utf8');

// Extract { id, clipName } pairs for exercises that reference a *_3D clip.
const entries = [];
const blockRe = /id:\s*'([^']+)'[\s\S]*?animation:\s*([A-Z0-9_]+_3D)\b/g;
// Split by exercise object boundaries to avoid matching across entries.
for (const block of exercisesSource.split(/\n  \{\n/)) {
  const idMatch = block.match(/id:\s*'([^']+)'/);
  const animMatch = block.match(/animation:\s*([A-Z0-9_]+_3D)\b/);
  if (idMatch && animMatch && clipsJson[animMatch[1]]) {
    entries.push({ id: idMatch[1], clipName: animMatch[1] });
  }
}
void blockRe;

console.log(`Found ${entries.length} exercises with 3D clips.`);

const lightDir = join(ROOT, 'assets/images/exercises-studio');
const darkDir = join(ROOT, 'assets/images/exercises-dark');
mkdirSync(lightDir, { recursive: true });
mkdirSync(darkDir, { recursive: true });

function buildHtml(clip, COLORS) {
  let time = 0;
  for (let i = 1; i <= clip.stillFrame; i++) time += clip.keyframes[i].ms;
  const stage = rig.stageClip(clip);
  const frame = rig.frameAt({ ...clip, highlight: undefined }, stage.view, time);

  let body = `<rect x="-100000" y="-100000" width="200000" height="200000" fill="${COLORS.background}"/>`;
  body += `<path d="${stage.mat}" fill="${COLORS.mat}" stroke="${COLORS.mat}" stroke-width="10" stroke-linejoin="round"/>`;
  if (frame.floor) body += `<path d="${frame.floor}" fill="none" stroke="${COLORS.scenery.mid}" stroke-width="${FLOOR_LINE}" stroke-linecap="round"/>`;
  body += `<path d="${frame.shadow}" fill="${COLORS.shadow}" opacity="0.14"/>`;
  for (const face of stage.scenery) {
    body += `<path d="${face.d}" fill="${COLORS.scenery[face.tone]}" stroke="${COLORS.scenery[face.tone]}" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (stage.tape.strip) {
    body += `<path d="${stage.tape.strip}" fill="${COLORS.tape.strip}" stroke="${COLORS.tape.strip}" stroke-width="1" stroke-linejoin="round"/>`;
    body += `<path d="${stage.tape.marks}" stroke="${COLORS.tape.marks}" stroke-width="1.5"/>`;
  }
  const trailed = rig.trailedPart(clip.trail);
  const { phone } = frame;
  const phoneSvg =
    `<path d="${phone.body}" fill="${COLORS.phone.body}" stroke="${COLORS.background}" stroke-width="2" stroke-linejoin="round"/><path d="${phone.screen}" fill="${COLORS.phone.screen}"/>` +
    `<path d="${phone.reading}" fill="none" stroke="${COLORS.phone.reading}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dumbbellSvg = (half) =>
    `<path d="${half.handle}" fill="${COLORS.dumbbell.handle}" stroke="${COLORS.background}" stroke-width="${DUMBBELL_OUTLINE}"/>` +
    `<path d="${half.weight}" fill="${COLORS.dumbbell.weight}" stroke="${COLORS.background}" stroke-width="${DUMBBELL_OUTLINE}" stroke-linejoin="round"/>`;
  for (const [index, slot] of frame.slots.entries()) {
    if (frame.bandBehind && index === frame.bandSlot) {
      body += `<path d="${frame.bandBehind}" fill="none" stroke="${COLORS.strap}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    const dumbbell = !slot.hand && (slot.part === 'rightArm' || slot.part === 'leftArm') ? frame.dumbbells[slot.part] : null;
    if (stage.trail && slot.part === trailed && !slot.hand) {
      body += `<path d="${stage.trail}" fill="none" stroke="${COLORS.accent}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round" opacity="0.8"/>`;
    }
    if (phone.part === slot.part && !slot.hand && !phone.over) body += phoneSvg;
    if (dumbbell && !dumbbell.raised) body += dumbbellSvg(dumbbell.under);
    body += `<path d="${slot.outline}" fill="none" stroke="${COLORS.background}" stroke-width="${2 * OUTLINE}" stroke-linejoin="round"/>`;
    body += slot.accent
      ? `<path d="${slot.d}" fill="${COLORS.accent}"/>`
      : `<path d="${slot.d}" fill="${COLORS.far}"/><path d="${slot.d}" fill="${COLORS.near}" fill-opacity="${slot.shade}"/>`;
    if (slot.fingers) body += `<path d="${slot.fingers}" fill="none" stroke="${COLORS.background}" stroke-width="${FINGER_LINE}" stroke-linecap="round"/>`;
    if (dumbbell && dumbbell.raised) {
      body += dumbbellSvg(dumbbell.under);
      body += slot.accent
        ? `<path d="${dumbbell.cover}" fill="${COLORS.accent}"/>`
        : `<path d="${dumbbell.cover}" fill="${COLORS.far}"/><path d="${dumbbell.cover}" fill="${COLORS.near}" fill-opacity="${slot.shade}"/>`;
    }
    if (dumbbell) body += dumbbellSvg(dumbbell.over);
    if (phone.part === slot.part && !slot.hand && phone.over) {
      if (phone.band) body += `<path d="${phone.band}" fill="none" stroke="${COLORS.phone.band}" stroke-width="5" stroke-linecap="round"/>`;
      body += phoneSvg;
    }
  }
  if (frame.strap) {
    body += `<path d="${frame.strap}" fill="none" stroke="${COLORS.strap}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  return `<!doctype html><html><body style="margin:0;background:${COLORS.background}">
<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE.width}" height="${SIZE.height}" viewBox="${stage.viewBox}" style="display:block">${body}</svg>
</body></html>`;
}

const jobs = [];
for (const { id, clipName } of entries) {
  const clip = clipsJson[clipName];
  jobs.push({ id, mode: 'light', html: buildHtml(clip, PALETTES.light), out: join(lightDir, `${id}.png`) });
  jobs.push({ id, mode: 'dark', html: buildHtml(clip, PALETTES.dark), out: join(darkDir, `${id}.png`) });
}

const work = mkdtempSync(join(tmpdir(), 'studio-photos-'));
const CONCURRENCY = 6;
let nextIndex = 0;
let done = 0;

async function worker(workerId) {
  const profileDir = join(work, `profile-${workerId}`);
  while (true) {
    const idx = nextIndex++;
    if (idx >= jobs.length) break;
    const job = jobs[idx];
    const htmlPath = join(work, `${idx}.html`);
    writeFileSync(htmlPath, job.html);
    await execFileAsync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--user-data-dir=${profileDir}`,
      `--window-size=${SIZE.width},${SIZE.height}`,
      `--screenshot=${resolve(job.out)}`,
      pathToFileURL(htmlPath).href,
    ]);
    done++;
    if (done % 20 === 0 || done === jobs.length) {
      console.log(`Rendered ${done}/${jobs.length} tile photos...`);
    }
  }
}

try {
  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i)));
} finally {
  rmSync(work, { recursive: true, force: true });
}

const lines = [
  "import type { ImageSource } from 'expo-image';",
  '',
  '/** Generated by `node scripts/render-studio-photos.mjs` for the experimental Studio UI. */',
  'export const STUDIO_EXERCISE_PHOTOS: Record<string, { light: ImageSource; dark: ImageSource }> = {',
  ...entries.map(
    ({ id }) =>
      `  '${id}': { light: require('@/assets/images/exercises-studio/${id}.png'), dark: require('@/assets/images/exercises-dark/${id}.png') },`
  ),
  '};',
  '',
];
writeFileSync(join(ROOT, 'src/data/exercise-photos-studio.ts'), lines.join('\n'));
console.log(`Wrote src/data/exercise-photos-studio.ts (${entries.length} exercises).`);
