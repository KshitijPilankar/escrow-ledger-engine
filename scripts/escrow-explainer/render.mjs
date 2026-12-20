// node render.mjs                          -> all 660 frames, then mp4 + webm + poster in frontend/public/media/
// node render.mjs --frames 0-59 --out DIR  -> a partial range into DIR, for testing the pipeline
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { here, launch, openFilm } from './browser.mjs';

const { values } = parseArgs({ options: { frames: { type: 'string' }, out: { type: 'string' }, workers: { type: 'string', default: '4' } } });
if (values.frames && !values.out) throw new Error('--frames needs --out, so a partial render never replaces the published film.');

const out = values.out ? resolve(values.out) : join(here, '..', '..', 'frontend', 'public', 'media');
const frames = join(here, 'frames');
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
mkdirSync(out, { recursive: true });

const browser = await launch();
let fps;
try {
  const films = await Promise.all(Array.from({ length: Number(values.workers) }, () => openFilm(browser)));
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
  await browser.close();
}

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
const input = ['-framerate', String(fps), '-i', join(frames, '%04d.png')];
const video = ['-vf', 'scale=960:1200:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-an', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const file = (ext) => join(out, ext === 'webp' ? 'poster.webp' : `escrow-explainer.${ext}`);

ffmpeg(...input, ...video, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-aq-mode', '3', '-movflags', '+faststart', file('mp4'));
const vp9 = ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '12', '-row-mt', '1', '-passlogfile', join(frames, 'vp9')];
ffmpeg(...input, ...video, ...vp9, '-pass', '1', '-f', 'null', '-');
ffmpeg(...input, ...video, ...vp9, '-pass', '2', file('webm'));
// The poster is frame 0, so the page does not jump when playback starts.
ffmpeg('-i', join(frames, '0000.png'), '-vf', 'scale=960:1200:flags=lanczos', '-c:v', 'libwebp', '-q:v', '96', file('webp'));

for (const ext of ['mp4', 'webm', 'webp']) console.log(`${file(ext)}  ${(statSync(file(ext)).size / 1024).toFixed(0)} KB`);
