// node still.mjs                 -> the 9 key stills and out/contact_sheet.jpg
// node still.mjs --transitions   -> out/transitions.jpg: each change, left to right, at the width the page shows it
// node still.mjs 2.6 10.9 18.2   -> only those moments, as stills/<t>.png
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { here, launch, openFilm } from './browser.mjs';

const KEY = [1.0, 2.8, 5.6, 8.2, 10.6, 13.2, 15.6, 17.5, 18.7];
// One row per change: lock snaps, card, ledger balances, card, connection drops, receipt replays, card, seal resolves, loop.
const CHANGES = [
  [1.0, 1.12, 1.24, 1.5], [4.85, 5.0, 5.15, 5.4], [8.7, 8.86, 8.96, 9.3], [9.7, 9.85, 10.0, 10.2],
  [11.5, 11.8, 12.4, 12.65], [12.9, 13.2, 13.5, 13.8], [14.5, 14.65, 14.8, 15.0], [16.6, 16.75, 16.95, 17.3],
  [18.45, 18.6, 18.75, 18.95],
].flat();

const args = process.argv.slice(2);
const transitions = args[0] === '--transitions';
const asked = transitions ? [] : args.map(Number);
const times = transitions ? CHANGES : asked.length ? asked : KEY;

const stills = join(here, 'stills');
const out = join(here, 'out');
mkdirSync(stills, { recursive: true });
mkdirSync(out, { recursive: true });
const still = (t) => join(stills, `${t.toFixed(2)}.png`);

const browser = await launch();
try {
  const queue = [...times];
  await Promise.all(Array.from({ length: Math.min(3, times.length) }, async () => {
    const { shoot } = await openFilm(browser);
    for (let t = queue.shift(); t !== undefined; t = queue.shift()) await shoot(t, { path: still(t) });
  }));
} finally {
  await browser.close();
}

/** Tiles at 540px wide: the size the film plays at on /app/security. */
function sheet(name, columns, width) {
  const height = (width * 3) / 4;
  const file = join(out, name);
  const inputs = times.flatMap((t) => ['-i', still(t)]);
  const scaled = times.map((_, i) => `[${i}]scale=${width}:${height}:flags=lanczos[s${i}]`).join(';');
  const layout = times.map((_, i) => `${(i % columns) * (width + 12)}_${Math.floor(i / columns) * (height + 12)}`).join('|');
  const filter = `${scaled};${times.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${times.length}:layout=${layout}:fill=0x2A2A36,pad=iw+24:ih+24:12:12:0x2A2A36`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-frames:v', '1', '-q:v', '2', file], { stdio: 'inherit' });
  console.log(file);
}

if (transitions) sheet('transitions.jpg', 4, 540);
else if (!asked.length) sheet('contact_sheet.jpg', 3, 540);
