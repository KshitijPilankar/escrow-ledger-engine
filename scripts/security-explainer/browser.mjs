// Opens film.html in the same local Chrome the escrow film uses. `shoot(t)` captures second t as a PNG buffer.
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../escrow-explainer/browser.mjs';

export { launch };
export const here = dirname(fileURLToPath(import.meta.url));
export const SIZE = { width: 960, height: 720 };

/** Frames are captured at 2x and scaled down by FFmpeg, which keeps slow text movement smooth. */
export async function openFilm(browser, scale = 2) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.setViewport({ ...SIZE, deviceScaleFactor: scale });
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
