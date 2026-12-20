// node still.mjs                 -> the 9 key stills and out/contact_sheet.jpg
// node still.mjs --transitions   -> out/transitions.jpg: each change, left to right, at the width the page shows it
// node still.mjs 2.6 10.9 19.2   -> only those moments, as stills/<t>.png
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { here, launch, openFilm } from './browser.mjs';

const KEY = [1.6, 3.4, 5.6, 7.6, 10.2, 12.2, 15.2, 17.2, 18.7];
// One row per change: card, drag, card, lock, card, race, resolve, loop.
const CHANGES = [
  [4.27, 4.37, 4.5, 4.67], [5.0, 5.7, 6.3, 7.4], [8.87, 8.97, 9.1, 9.27], [9.87, 10.2, 10.5, 10.97],
  [13.87, 13.97, 14.1, 14.27], [14.6, 14.9, 15.17, 15.7], [16.5, 16.63, 16.73, 17.0], [18.47, 18.57, 18.7, 18.87],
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

function sheet(name, columns, width) {
  const height = width * 1.25;
  const file = join(out, name);
  const inputs = times.flatMap((t) => ['-i', still(t)]);
  const scaled = times.map((_, i) => `[${i}]scale=${width}:${height}:flags=lanczos[s${i}]`).join(';');
  const layout = times.map((_, i) => `${(i % columns) * (width + 12)}_${Math.floor(i / columns) * (height + 12)}`).join('|');
  const filter = `${scaled};${times.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${times.length}:layout=${layout}:fill=0x2A2A36,pad=iw+24:ih+24:12:12:0x2A2A36`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-frames:v', '1', '-q:v', '2', file], { stdio: 'inherit' });
  console.log(file);
}

if (transitions) sheet('transitions.jpg', 4, 440);
else if (!asked.length) sheet('contact_sheet.jpg', 3, 720);
