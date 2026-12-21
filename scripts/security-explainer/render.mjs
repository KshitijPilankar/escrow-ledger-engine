// node render.mjs                          -> all 570 frames, then mp4 + webm + poster in frontend/public/media/
// node render.mjs --frames 0-59 --out DIR  -> a partial range into DIR, for testing the pipeline
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { here, launch, openFilm, SIZE } from './browser.mjs';

const { values } = parseArgs({ options: { frames: { type: 'string' }, out: { type: 'string' }, workers: { type: 'string', default: '6' } } });
if (values.frames && !values.out) throw new Error('--frames needs --out, so a partial render never replaces the published film.');

const out = values.out ? resolve(values.out) : join(here, '..', '..', 'frontend', 'public', 'media');
const frames = join(here, 'frames');
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
mkdirSync(out, { recursive: true });

// Two pages per Chrome: a single process queues its screenshots, whatever the number of pages.
const workers = Number(values.workers);
const browsers = await Promise.all(Array.from({ length: Math.ceil(workers / 2) }, () => launch()));
let fps;
try {
  const films = await Promise.all(Array.from({ length: workers }, (_, i) => openFilm(browsers[i % browsers.length])));
  fps = films[0].film.fps;
  const [first, last] = (values.frames ?? `0-${films[0].film.frames - 1}`).split('-').map(Number);
  const total = last - first + 1;
  let next = first;
  let done = 0;
  await Promise.all(films.map(async ({ shoot }) => {
    while (next <= last) {
      const f = next++;
      await writeFile(join(frames, `${String(f - first).padStart(4, '0')}.png`), await shoot(f / fps));
      if (++done % 90 === 0 || done === total) console.log(`${done}/${total} frames`);
    }
  }));
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
const input = ['-framerate', String(fps), '-i', join(frames, '%04d.png')];
const scale = `scale=${SIZE.width}:${SIZE.height}:flags=lanczos`;
const video = ['-vf', `${scale}:out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-an', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const [mp4, webm, poster] = ['security-explainer.mp4', 'security-explainer.webm', 'security-poster.webp'].map((name) => join(out, name));

ffmpeg(...input, ...video, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-aq-mode', '3', '-movflags', '+faststart', mp4);
const vp9 = ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '12', '-row-mt', '1', '-passlogfile', join(frames, 'vp9')];
ffmpeg(...input, ...video, ...vp9, '-pass', '1', '-f', 'null', '-');
ffmpeg(...input, ...video, ...vp9, '-pass', '2', webm);
// The poster is frame 0, so the page does not jump when playback starts.
ffmpeg('-i', join(frames, '0000.png'), '-vf', scale, '-c:v', 'libwebp', '-q:v', '96', poster);

for (const file of [mp4, webm, poster]) console.log(`${file}  ${(statSync(file).size / 1024).toFixed(0)} KB`);
