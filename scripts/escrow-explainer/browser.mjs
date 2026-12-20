// Opens film.html in a local Chrome and returns a `shoot(t)` that captures second t as a PNG buffer.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

export const here = dirname(fileURLToPath(import.meta.url));

/** CHROME_PATH wins, then the newest build in Puppeteer's cache, then an installed Chrome. */
function findChrome() {
  const cache = join(homedir(), '.cache', 'puppeteer', 'chrome-headless-shell');
  const cached = existsSync(cache)
    ? readdirSync(cache)
        .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
        .flatMap((v) => readdirSync(join(cache, v)).map((d) => join(cache, v, d)))
        .flatMap((d) => [join(d, 'chrome-headless-shell.exe'), join(d, 'chrome-headless-shell')])
    : [];
  const found = [
    process.env.CHROME_PATH,
    ...cached,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
  ].find((p) => p && existsSync(p));
  if (!found) throw new Error('No Chrome found. Set CHROME_PATH to a Chrome or Chromium executable.');
  return found;
}

export const launch = () =>
  puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--hide-scrollbars'],
  });

/** Frames are captured at 2x and scaled down by FFmpeg, which keeps slow text movement smooth. */
export async function openFilm(browser, scale = 2) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.setViewport({ width: 960, height: 1200, deviceScaleFactor: scale });
  await page.goto(pathToFileURL(join(here, 'film.html')).href);
  await page.evaluate(() => window.ready);
  const film = await page.evaluate(() => window.FILM);
  const shoot = async (t, options = {}) => {
    await page.evaluate((s) => {
      // Rebuild the stage's layers each time. Chrome otherwise reuses text it rasterised for an earlier
      // frame at a slightly different sub-pixel offset, which makes a frame depend on render order.
      const stage = document.getElementById('stage');
      stage.style.display = 'none';
      void document.body.offsetHeight;
      stage.style.display = '';
      window.renderAt(s);
    }, t);
    return page.screenshot({ type: 'png', optimizeForSpeed: true, ...options });
  };
  return { page, film, shoot };
}
