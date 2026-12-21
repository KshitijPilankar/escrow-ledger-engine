// node check.mjs -> tests the film's rules on every frame, draws every frame twice in opposite orders and
// compares the bytes, measures the longest still stretch, then compares the loop point at render quality.
import { execFileSync } from 'node:child_process';
import { launch, openFilm, SIZE } from './browser.mjs';

const WORKERS = 3; // pages per pass
const MAX_HOLD = 1.2; // seconds
const FRAMES = 570;
// One Chrome per job: a single one queues its screenshots and nearly doubles the time.
const [browser, ...painters] = await Promise.all([launch(), launch(), launch()]);
const problems = [];
const note = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) problems.push(text); };

async function rules() {
  const { page, film } = await openFilm(browser, 1);
  const dom = await page.evaluate(() => {
    const found = {};
    const fail = (rule, f, detail) => { (found[rule] ??= []).push(`${(f / 30).toFixed(2)}s ${detail}`); };
    const stage = document.getElementById('stage');
    const pill = document.getElementById('pill');
    const texts = [...stage.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || el.matches('.stat, .hero'));
    const opacity = (el, top) => { let o = 1; for (let e = el; e !== top; e = e.parentElement) o *= e.style.visibility === 'hidden' ? 0 : Number(getComputedStyle(e).opacity); return o; };
    const box = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    const inside = (r, o) => r.left >= o.left - 0.5 && r.right <= o.right + 0.5 && r.top >= o.top - 0.5 && r.bottom <= o.bottom + 0.5;
    const id = (name) => stage.querySelector(`[data-id="${name}"]`);
    const number = (name) => Number(id(name).textContent.replace(/[^\d]/g, ''));
    const swaps = [['pill', [...pill.querySelectorAll('.label')]], ...[...stage.querySelectorAll('[data-swap]')].map((el) => [el.dataset.swap, [...el.children]])];
    let smallest = Infinity;

    for (const el of stage.querySelectorAll('*')) {
      for (const pseudo of [null, '::before', '::after']) {
        const s = getComputedStyle(el, pseudo);
        if (/blur\(/.test(s.filter + s.backdropFilter)) fail('blur', 0, el.className);
        if (s.animationName !== 'none' || parseFloat(s.transitionDuration) > 0) fail('CSS motion', 0, el.className);
      }
    }

    for (let f = 0; f < window.FILM.frames; f++) {
      const t = f / window.FILM.fps;
      window.renderAt(t);
      const front = [...stage.querySelectorAll('.card')].reduce((x, y) => (Number(y.style.zIndex) > Number(x.style.zIndex) ? y : x));
      const cardBox = front.getBoundingClientRect();
      const seen = [];
      for (const el of texts) {
        const home = el.closest('.card') ?? pill;
        if (home !== pill && home.style.visibility === 'hidden') continue;
        if (!el.textContent.trim()) { fail('empty text', f, el.dataset.id); continue; }
        const o = opacity(el, home);
        if (o < 0.02) continue;
        const r = box(el);
        const size = parseFloat(getComputedStyle(el).fontSize);
        smallest = Math.min(smallest, size);
        if (size < 20) fail('text under 20px', f, el.textContent);
        if (home !== pill && home !== front) continue;
        if (o > 0.6 && !inside(r, home === pill ? pill.getBoundingClientRect() : cardBox)) fail('clipped text', f, el.textContent);
        // Line boxes are taller than their glyphs, so only overlaps deeper than the spare leading count.
        if (home === front && o > 0.15) {
          for (const [other, q] of seen) {
            if (other.parentElement === el.parentElement && el.parentElement.dataset.swap) continue;
            if (other.contains(el) || el.contains(other)) continue;
            if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 12) fail('overlapping text', f, `${el.textContent} / ${other.textContent}`);
          }
          seen.push([el, r]);
        }
      }

      for (const [name, labels] of swaps) {
        const o = labels.reduce((n, el) => n + opacity(el, el.parentElement), 0);
        if (Math.abs(o - 1) > 0.001) fail('blank label', f, `${name} ${o.toFixed(3)}`);
      }

      // The story's sums. Each card is drawn at its own local time on every frame, so these hold everywhere.
      if (number('paidN') > 1) fail('paid more than once', f, number('paidN'));
      if (number('paidN') + number('blockedN') > 50) fail('more than 50 requests', f, '');
      if (id('extraN').textContent !== '₹0') fail('extra charge', f, id('extraN').textContent);
      if (t >= 3.8 && t < 4.8 && (number('blockedN') !== 49 || number('paidN') !== 1)) fail('lock outcome', f, `${number('paidN')} paid ${number('blockedN')} blocked`);
      if (number('outVal') !== number('inVal')) fail('ledger drift', f, `${number('outVal')} / ${number('inVal')}`);
      if (number('vaultAmt') !== number('freeAmt')) fail('entry sides differ', f, '');
      if (number('charged') > 45000) fail('charged twice', f, number('charged'));
      if (t >= 11 && t < 14.4 && number('charged') !== 45000) fail('retry total', f, number('charged'));
    }
    return { found, smallest };
  });
  const broken = Object.entries(dom.found);
  for (const [rule, where] of broken) note(false, `${rule}: ${where.length}x, first ${where[0]}, last ${where.at(-1)}`);
  if (!broken.length) note(true, `sums, blank labels, clipping, overlaps, blur and CSS motion on ${film.frames} frames`);
  note(dom.smallest >= 20, `smallest text ${dom.smallest.toFixed(1)}px`);
  await page.close();
}

/** Draws every frame once, in the given order, shared between a few pages. */
async function pass(painter, order) {
  const shots = [];
  const queue = [...order];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const { page, shoot } = await openFilm(painter, 1);
    for (let f = queue.shift(); f !== undefined; f = queue.shift()) shots[f] = Buffer.from(await shoot(f / 30));
    await page.close();
  }));
  return shots;
}

/** Longest run of frames in which nothing visibly changes, on a quarter-size grey copy of the film. */
function holds(shots) {
  const [w, h] = [SIZE.width / 4, SIZE.height / 4];
  const grey = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'png', '-i', '-', '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { input: Buffer.concat(shots), maxBuffer: 2 ** 28 });
  if (grey.length !== shots.length * w * h) throw new Error('ffmpeg dropped frames');
  const runs = [];
  let start = 0;
  for (let f = 1; f <= shots.length; f++) {
    let changed = f === shots.length ? Infinity : 0;
    for (let i = 0; changed < 12 && i < w * h; i++) if (Math.abs(grey[f * w * h + i] - grey[(f - 1) * w * h + i]) > 3) changed++;
    if (changed >= 12) { runs.push([(f - start) / 30, start / 30]); start = f; }
  }
  return runs.sort((a, b) => b[0] - a[0]).slice(0, 4);
}

async function loop() {
  const [a, b] = await Promise.all([openFilm(browser), openFilm(browser)]);
  const same = (name, x, y) => note(Buffer.compare(x, y) === 0, `${name} pixel-identical at 2x`);
  const zero = await a.shoot(0);
  same('0.0s and 19.0s', zero, await b.shoot(19));
  await b.shoot(0);
  await b.page.evaluate(() => window.renderEnd());
  same('0.0s and the unwrapped end of the film', zero, await b.page.screenshot({ type: 'png', optimizeForSpeed: true }));
  for (const t of [1.0, 2.8, 5.6, 8.2, 10.6, 13.2, 15.6, 17.5]) {
    const first = await a.shoot(t);
    await b.shoot(18);
    same(`${t}s in a different order`, first, await b.shoot(t));
  }
}

try {
  const all = Array.from({ length: FRAMES }, (_, f) => f);
  const [forward, backward] = await Promise.all([pass(painters[0], all), pass(painters[1], [...all].reverse()), rules(), loop()]);
  const differ = all.filter((f) => Buffer.compare(forward[f], backward[f]) !== 0);
  note(!differ.length, `${all.length - differ.length}/${FRAMES} frames identical when drawn in opposite orders${differ.length ? `, first difference at ${(differ[0] / 30).toFixed(2)}s` : ''}`);
  const still = holds(forward);
  note(still[0][0] <= MAX_HOLD, `longest still stretches: ${still.map(([n, at]) => `${n.toFixed(2)}s from ${at.toFixed(2)}s`).join(', ')}`);
} finally {
  await Promise.all([browser, ...painters].map((b) => b.close()));
}
if (problems.length) process.exitCode = 1; else console.log('All rules hold.');
