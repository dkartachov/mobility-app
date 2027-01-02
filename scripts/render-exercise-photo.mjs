/**
 * Renders a 3D engine clip's still frame as the exercise's library photo: a 960x540 PNG drawn the
 * way `src/components/exercise-figure-3d.tsx` draws it, without the highlight. Run it whenever an
 * exercise moves to the 3D engine, or its clip's still frame or camera changes:
 *
 *   node scripts/render-exercise-photo.mjs CAT_COW_3D assets/images/exercises/cat-cow.png
 *
 * The first argument is the clip's export name in `src/data/exercise-animations-3d.ts`. Needs Node
 * 22.18 or newer, which runs TypeScript directly, and Chrome, Edge or Chromium to turn the drawing
 * into a PNG; set CHROME to its path if it isn't found.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZE = { width: 960, height: 540 };

/** The same palettes and outline as `exercise-figure-3d.tsx`. Change them there and here together. */
const PALETTES = {
  classic: {
    background: '#E3EEEC',
    mat: '#D0E6E2',
    near: '#0B776C',
    far: '#7DC4BA',
    shadow: '#0B3B36',
    accent: '#F08A4B',
    strap: '#D9443B',
    scenery: { light: '#C9DDD9', mid: '#B4CFCA', dark: '#A3C2BC' },
    blueBlock: { light: '#5E9CE0', mid: '#3F7EC4', dark: '#2D62A0' },
    phone: { body: '#22302E', screen: '#8FB5AE', reading: '#13211F', band: '#3E4D4B' },
    tape: { strip: '#E9C46A', marks: '#5B4A1E' },
    dumbbell: { handle: '#3E4D4B', weight: '#22302E' },
  },
  light: {
    background: '#EAE4D8',
    mat: '#DDD5C6',
    near: '#1E4D45',
    far: '#7A9E96',
    shadow: '#191917',
    accent: '#C4653F',
    strap: '#B33A2E',
    scenery: { light: '#D8D0C0', mid: '#C8BFAE', dark: '#B7AD9A' },
    blueBlock: { light: '#6298D4', mid: '#457BB8', dark: '#316096' },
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
    blueBlock: { light: '#6BA7E5', mid: '#4B85C4', dark: '#34649A' },
    phone: { body: '#3B3731', screen: '#7D8E86', reading: '#141311', band: '#57524A' },
    tape: { strip: '#C9A452', marks: '#3D3114' },
    dumbbell: { handle: '#57524A', weight: '#3B3731' },
  },
};
const OUTLINE = 4.5;
const DUMBBELL_OUTLINE = 3;
const FINGER_LINE = 1.8;
const FLOOR_LINE = 4;

const args = process.argv.slice(2);
let paletteName = 'classic';
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--palette' && args[i + 1]) {
    paletteName = args[++i];
  } else {
    positional.push(args[i]);
  }
}
const [clipName, output] = positional;
const COLORS = PALETTES[paletteName];
if (!clipName || !output || !COLORS) {
  console.error('Usage: node scripts/render-exercise-photo.mjs [--palette classic|light|dark] <CLIP_NAME_3D> <output.png>');
  process.exit(1);
}

// The app imports with `@/` for `src/`, which Node doesn't know, so this teaches it. Its
// TypeScript is all ES modules, which `package.json` can't say without changing the runtime that
// builds match updates against, so this says it too, rather than Node guessing and warning.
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
const clips = await import(pathToFileURL(join(ROOT, 'src/data/exercise-animations-3d.ts')).href);
const clip = clips[clipName];
if (!clip || clip.view !== '3d') {
  console.error(`No 3D clip called ${clipName} in src/data/exercise-animations-3d.ts.`);
  process.exit(1);
}

// The still frame is where the clip arrives at that keyframe.
let time = 0;
for (let i = 1; i <= clip.stillFrame; i++) time += clip.keyframes[i].ms;

const stage = rig.stageClip(clip);
// The photo is a plain picture of the pose: the highlight on the parts the exercise works is for
// the animation, so every part is shaded as usual here.
const frame = rig.frameAt({ ...clip, highlight: undefined }, stage.view, time);
let body = `<rect x="-100000" y="-100000" width="200000" height="200000" fill="${COLORS.background}"/>`;
body += `<path d="${stage.mat}" fill="${COLORS.mat}" stroke="${COLORS.mat}" stroke-width="10" stroke-linejoin="round"/>`;
if (frame.floor) body += `<path d="${frame.floor}" fill="none" stroke="${COLORS.scenery.mid}" stroke-width="${FLOOR_LINE}" stroke-linecap="round"/>`;
body += `<path d="${frame.shadow}" fill="${COLORS.shadow}" opacity="0.14"/>`;
const scenerySvg = (face) => {
  const fill = (face.color === 'blue' ? COLORS.blueBlock : COLORS.scenery)[face.tone];
  return `<path d="${face.d}" fill="${fill}" stroke="${fill}" stroke-width="2" stroke-linejoin="round"/>`;
};
const depthScenery = stage.scenery.filter((face) => face.depthSort);
for (const face of stage.scenery) {
  if (!face.depthSort || frame.sceneryAfter === -1) body += scenerySvg(face);
}
if (stage.tape.strip) {
  body += `<path d="${stage.tape.strip}" fill="${COLORS.tape.strip}" stroke="${COLORS.tape.strip}" stroke-width="1" stroke-linejoin="round"/>`;
  body += `<path d="${stage.tape.marks}" stroke="${COLORS.tape.marks}" stroke-width="1.5"/>`;
}
// The trail goes just under the part of the body it traces, and the phone with the part it's on,
// as the app draws them.
const trailed = rig.trailedPart(clip.trail);
const { phone } = frame;
const phoneSvg =
  `<path d="${phone.body}" fill="${COLORS.phone.body}" stroke="${COLORS.background}" stroke-width="2" stroke-linejoin="round"/><path d="${phone.screen}" fill="${COLORS.phone.screen}"/>` +
  `<path d="${phone.reading}" fill="none" stroke="${COLORS.phone.reading}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
// A dumbbell's far half goes under the arm holding it and its near half over it.
const dumbbellSvg = (half) =>
  `<path d="${half.handle}" fill="${COLORS.dumbbell.handle}" stroke="${COLORS.background}" stroke-width="${DUMBBELL_OUTLINE}"/>` +
  `<path d="${half.weight}" fill="${COLORS.dumbbell.weight}" stroke="${COLORS.background}" stroke-width="${DUMBBELL_OUTLINE}" stroke-linejoin="round"/>`;
for (const [index, slot] of frame.slots.entries()) {
  // The back of a band goes under the slot the frame says: a mini band just under the legs, so it
  // shows only between them and stays over the body and arms behind them.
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
  // A far half in front of the upper arm goes over the arm, with the forearm and hand drawn again over it.
  if (dumbbell && dumbbell.raised) {
    body += dumbbellSvg(dumbbell.under);
    body += slot.accent
      ? `<path d="${dumbbell.cover}" fill="${COLORS.accent}"/>`
      : `<path d="${dumbbell.cover}" fill="${COLORS.far}"/><path d="${dumbbell.cover}" fill="${COLORS.near}" fill-opacity="${slot.shade}"/>`;
  }
  if (dumbbell) body += dumbbellSvg(dumbbell.over);
  if (phone.part === slot.part && !slot.hand && phone.over) {
    // The strap goes behind the phone, like an armband, so it doesn't hide the reading.
    if (phone.band) body += `<path d="${phone.band}" fill="none" stroke="${COLORS.phone.band}" stroke-width="5" stroke-linecap="round"/>`;
    body += phoneSvg;
  }
  if (depthScenery.length > 0 && frame.sceneryAfter === index) {
    for (const face of depthScenery) body += scenerySvg(face);
  }
}
if (frame.strap) {
  body += `<path d="${frame.strap}" fill="none" stroke="${COLORS.strap}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`;
}
const page = `<!doctype html><html><body style="margin:0;background:${COLORS.background}">
<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE.width}" height="${SIZE.height}" viewBox="${stage.viewBox}" style="display:block">${body}</svg>
</body></html>`;

const browser =
  process.env.CHROME ??
  [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find((path) => existsSync(path));
if (!browser) {
  console.error('No Chrome, Edge or Chromium found. Set CHROME to its path.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'exercise-photo-'));
try {
  const html = join(work, 'photo.html');
  writeFileSync(html, page);
  const target = resolve(output);
  execFileSync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--user-data-dir=${join(work, 'profile')}`,
    `--window-size=${SIZE.width},${SIZE.height}`,
    `--screenshot=${target}`,
    pathToFileURL(html).href,
  ], { stdio: 'ignore' });
  if (!existsSync(target)) throw new Error(`The browser didn't write ${target}.`);
  console.log(`Wrote ${output}: ${clipName} at ${time}ms, its still frame.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
