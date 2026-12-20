// node check.mjs -> tests the film's rules on every frame, draws every frame twice in opposite orders and
// compares the bytes, measures the longest still stretch, then compares the loop point at render quality.
import { execFileSync } from 'node:child_process';
import { launch, openFilm } from './browser.mjs';

const WORKERS = 3; // pages per pass
const MAX_HOLD = 1.2; // seconds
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
    const texts = [...stage.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || el.matches('.hero, .sum, .share'));
    const opacity = (el, top) => { let o = 1; for (let e = el; e !== top; e = e.parentElement) o *= e.style.visibility === 'hidden' ? 0 : Number(getComputedStyle(e).opacity); return o; };
    const box = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    const inside = (r, o) => r.left >= o.left - 0.5 && r.right <= o.right + 0.5 && r.top >= o.top - 0.5 && r.bottom <= o.bottom + 0.5;
    const id = (name) => stage.querySelector(`[data-id="${name}"]`);
    const number = (name) => Number(id(name).textContent.replace(/[^\d]/g, ''));
    const sum = (...names) => names.reduce((n, name) => n + number(name), 0);
    const swaps = [['pill', [...pill.querySelectorAll('.label')]], ...[...stage.querySelectorAll('[data-swap]')].map((el) => [el.dataset.swap, [...el.children]])];
    let smallest = Infinity;
    let budget = 0;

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
        // Text that grows by scale counts at the size it is drawn, before the camera and card stack.
        const size = parseFloat(getComputedStyle(el).fontSize) * (el.dataset.id === 'total' ? new DOMMatrix(el.style.transform).a : 1);
        smallest = Math.min(smallest, size);
        if (size < 20) fail('text under 20px', f, el.textContent);
        if (home !== pill && home !== front) continue;
        if (o > 0.6 && !inside(r, home === pill ? pill.getBoundingClientRect() : cardBox)) fail('clipped text', f, el.textContent);
        // Line boxes are taller than their glyphs, so only overlaps deeper than the spare leading count.
        if (home === front && o > 0.15) {
          for (const [other, q] of seen) {
            if (other.parentElement === el.parentElement && el.parentElement.dataset.swap) continue;
            if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 14) fail('overlapping text', f, `${el.textContent} / ${other.textContent}`);
          }
          seen.push([el, r]);
        }
      }
      const [bar, total] = [id('ours').getBoundingClientRect(), box(id('total'))];
      if (front === id('payoutCard') && Math.min(bar.right, total.right) - Math.max(bar.left, total.left) > 1 && Math.min(bar.bottom, total.bottom) - Math.max(bar.top, total.top) > 24 * (total.height / 96)) fail('bar crosses the amount', f, '');

      for (const [name, labels] of swaps) {
        const o = labels.reduce((n, el) => n + opacity(el, el.parentElement), 0);
        if (Math.abs(o - 1) > 0.001) fail('blank label', f, `${name} ${o.toFixed(3)}`);
      }
      const split = [sum('sum0', 'sum1', 'sum2'), sum('share0', 'share1', 'share2')];
      if (split[0] !== 120000 || split[1] !== 100) fail('split does not add up', f, split);
      if (sum('bank', 'vault') !== 120000) fail('bank and vault do not add up', f, sum('bank', 'vault'));
      if (sum('tile0', 'tile1', 'tile2') !== number('budget')) fail('previews do not add up to the budget', f, number('budget'));
      if (number('rival') !== Math.min(96000, number('total'))) fail('race', f, number('rival'));
      const shares = [0, 1, 2].map((i) => number(`share${i}`)).join('/');
      if (t >= 4.2 && t <= 5.0 && shares !== '34/33/33') fail('opening split', f, shares);
      if (t >= 7.2 && t <= 8.8 && shares !== '30/40/30') fail('final split', f, shares);
      if (t < 4.2 && number('budget') < budget) fail('budget went down', f, number('budget'));
      budget = number('budget');
    }
    return { found, smallest };
  });
  const broken = Object.entries(dom.found);
  for (const [rule, where] of broken) note(false, `${rule}: ${where.length}x, first ${where[0]}, last ${where.at(-1)}`);
  if (!broken.length) note(true, `sums, labels, clipping, overlaps and CSS rules on ${film.frames} frames`);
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
  const [w, h] = [240, 300];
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
  for (const t of [1.6, 5.6, 10.2, 12.2, 15.2, 16.7]) {
    const first = await a.shoot(t);
    await b.shoot(18);
    same(`${t}s in a different order`, first, await b.shoot(t));
  }
}

try {
  const all = Array.from({ length: 570 }, (_, f) => f);
  const [forward, backward] = await Promise.all([pass(painters[0], all), pass(painters[1], [...all].reverse()), rules(), loop()]);
  const differ = all.filter((f) => Buffer.compare(forward[f], backward[f]) !== 0);
  note(!differ.length, `${all.length - differ.length}/570 frames identical when drawn in opposite orders${differ.length ? `, first difference at ${(differ[0] / 30).toFixed(2)}s` : ''}`);
  const still = holds(forward);
  note(still[0][0] <= MAX_HOLD, `longest still stretches: ${still.map(([n, at]) => `${n.toFixed(2)}s from ${at.toFixed(2)}s`).join(', ')}`);
} finally {
  await Promise.all([browser, ...painters].map((b) => b.close()));
}
if (problems.length) process.exitCode = 1; else console.log('All rules hold.');
