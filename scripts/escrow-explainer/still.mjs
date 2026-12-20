// node still.mjs                 -> the 9 key stills and out/contact_sheet.jpg
// node still.mjs 2.6 10.9 19.2   -> only those moments, as stills/<t>.png
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { here, launch, openFilm } from './browser.mjs';

const KEY = [1.5, 3.4, 5.4, 7.8, 10.2, 12.2, 14.0, 15.8, 20.2];
const asked = process.argv.slice(2).map(Number);
const times = asked.length ? asked : KEY;

const stills = join(here, 'stills');
const out = join(here, 'out');
mkdirSync(stills, { recursive: true });
mkdirSync(out, { recursive: true });

const browser = await launch();
try {
  const queue = [...times];
  await Promise.all(Array.from({ length: Math.min(3, times.length) }, async () => {
    const { shoot } = await openFilm(browser);
    for (let t = queue.shift(); t !== undefined; t = queue.shift()) await shoot(t, { path: join(stills, `${t.toFixed(2)}.png`) });
  }));
} finally {
  await browser.close();
}

if (!asked.length) {
  const sheet = join(out, 'contact_sheet.jpg');
  const inputs = times.flatMap((t) => ['-i', join(stills, `${t.toFixed(2)}.png`)]);
  const scaled = times.map((_, i) => `[${i}]scale=720:900:flags=lanczos[s${i}]`).join(';');
  const layout = times.map((_, i) => `${(i % 3) * 732}_${Math.floor(i / 3) * 912}`).join('|');
  const filter = `${scaled};${times.map((_, i) => `[s${i}]`).join('')}xstack=inputs=9:layout=${layout}:fill=0x2A2A36,pad=iw+24:ih+24:12:12:0x2A2A36`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-frames:v', '1', '-q:v', '2', sheet], { stdio: 'inherit' });
  console.log(sheet);
}
