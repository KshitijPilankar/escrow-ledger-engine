/**
 * Records a 45-60 second product walkthrough with Playwright's built-in `recordVideo`.
 *
 *   npm run record:demo                                     (from frontend/, app already on :8080)
 *   $env:BASE_URL='http://localhost:8081'; npm run record:demo
 *
 * Output: frontend/recordings/latest-walkthrough.webm, plus .mp4 when ffmpeg is in PATH.
 *
 * The server must have the demo login on (the dev profile does): sign-in goes through the demo accounts on /app/demo, so no
 * password is kept here. The tour only reads (it creates, funds and approves nothing), so it can run repeatedly.
 * Each scene holds until a fixed mark on the clock, which keeps the length steady on slow machines.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const BASE_URL = (process.env.BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')
const SIZE = { width: 1440, height: 900 }
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'recordings')
const TMP_DIR = join(OUT_DIR, '.tmp')
const WEBM = join(OUT_DIR, 'latest-walkthrough.webm')
const MP4 = join(OUT_DIR, 'latest-walkthrough.mp4')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/* ------------------------------------------------------------------ setup */

async function checkServer() {
  const get = (path, method) => fetch(BASE_URL + path, { method, signal: AbortSignal.timeout(5000) })
  let app
  try {
    app = await get('/app/', 'GET')
  } catch {
    throw new Error(`Nothing answers at ${BASE_URL}. Start the Spring Boot app first, or set BASE_URL.`)
  }
  if (!app.ok) throw new Error(`${BASE_URL}/app/ answered ${app.status}. Build the frontend (npm run build) and restart the server.`)
  const demo = await get('/api/auth/demo')
  if (!demo.ok || !(await demo.json()).login) throw new Error(`${BASE_URL} has the demo login switched off, so there is no demo account to sign in with.`)
}

async function launch() {
  try {
    return await chromium.launch()
  } catch (err) {
    if (/Executable doesn't exist/i.test(String(err))) throw new Error('Playwright has no Chromium yet. Run: npx playwright install chromium')
    throw err
  }
}

/** Headless video has no mouse pointer, so draw one that follows the real mouse events. */
function drawCursor() {
  const add = () => {
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s'
    el.innerHTML =
      '<svg width="24" height="24" viewBox="0 0 24 24" style="display:block;transform-origin:4px 3px;transition:transform .12s;filter:drop-shadow(0 1px 3px rgba(0,0,0,.5))"><path d="M4 3v16l4.4-4.1 2.9 6.3 2.9-1.3-2.9-6.2H17.5z" fill="#fff" stroke="#111116" stroke-width="1.3" stroke-linejoin="round"/></svg>'
    document.documentElement.appendChild(el)
    const svg = el.firstElementChild
    const on = (type, fn) => window.addEventListener(type, fn, { capture: true, passive: true })
    on('mousemove', (e) => {
      el.style.opacity = '1'
      el.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 3}px)`
    })
    on('mousedown', () => (svg.style.transform = 'scale(.8)'))
    on('mouseup', () => (svg.style.transform = ''))
  }
  if (document.documentElement) add()
  else document.addEventListener('DOMContentLoaded', add, { once: true })
}

/** Opens the video on the hero's obsidian instead of a blank cream page while the app boots. */
function darkUntilMounted() {
  const cover = new CSSStyleSheet()
  cover.replaceSync('html, body { background: #171721 !important }')
  document.adoptedStyleSheets = [cover]
  const observer = new MutationObserver(() => {
    if (!document.querySelector('h1')) return
    observer.disconnect()
    document.adoptedStyleSheets = []
  })
  observer.observe(document, { childList: true, subtree: true })
}

/** True once the element shows up; false when this database has nothing to draw there. */
const appears = (locator) =>
  locator.waitFor({ timeout: 4000 }).then(
    () => true,
    () => false,
  )

/* ------------------------------------------------------------------ camera moves */

function director(page) {
  const started = Date.now()
  let mouse = { x: SIZE.width / 2, y: SIZE.height * 0.6 }

  const elapsed = () => (Date.now() - started) / 1000

  /** Ends a scene: holds the shot until the given second of the video. */
  async function holdUntil(second, scene) {
    const late = elapsed() - second
    if (late > 0.5) console.warn(`  ! ${scene} ran ${late.toFixed(1)} s over its mark`)
    else await sleep(Math.max(0, -late * 1000))
    console.log(`  ${elapsed().toFixed(1).padStart(5)} s  ${scene}`)
  }

  async function glide(x, y, ms = 550) {
    const from = { ...mouse }
    const begin = Date.now()
    for (let t = 0; t < 1; ) {
      t = Math.min(1, (Date.now() - begin) / ms)
      const k = easeInOut(t)
      await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k)
      await sleep(12)
    }
    mouse = { x, y }
  }

  async function glideTo(locator, ms) {
    await locator.waitFor({ state: 'visible' })
    const box = await locator.boundingBox()
    await glide(box.x + box.width / 2, box.y + box.height / 2, ms)
  }

  async function click(locator, ms) {
    await glideTo(locator, ms)
    await sleep(120)
    await locator.click()
  }

  /** Eased scroll that brings an element to `offset` px below the top of the window. */
  async function scrollTo(locator, { offset = 90, ms = 1200 } = {}) {
    await locator.evaluate(
      (el, { offset, ms }) =>
        new Promise((done) => {
          const from = window.scrollY
          const to = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, from + el.getBoundingClientRect().top - offset))
          const begin = performance.now()
          const step = (now) => {
            const t = Math.min(1, Math.max(0, (now - begin) / ms))
            const k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
            window.scrollTo({ top: from + (to - from) * k, behavior: 'instant' })
            if (t < 1) requestAnimationFrame(step)
            else done()
          }
          requestAnimationFrame(step)
        }),
      { offset, ms },
    )
  }

  return { holdUntil, glide, glideTo, click, scrollTo }
}

/* ------------------------------------------------------------------ the tour */

async function tour(page) {
  const { holdUntil, glide, glideTo, click, scrollTo } = director(page)
  const main = page.locator('main')

  /** Opens a module from the sidebar and waits for its heading, so a broken page fails the run. */
  async function openModule(path, heading) {
    await click(page.locator(`aside nav a[href$="${path}"]`))
    await page.waitForURL(`**/app${path}`)
    await main.getByRole('heading', { level: 1, name: heading }).waitFor()
  }

  // Marketing site
  await page.goto(`${BASE_URL}/app/?tour=off`)
  await page.getByRole('heading', { level: 1 }).waitFor()
  await holdUntil(4, 'Home: hero')

  await scrollTo(page.locator('#product'), { offset: 0, ms: 1500 })
  await click(page.locator('#product').getByRole('button', { name: 'Automatic release' }))
  await sleep(1600)
  await click(page.locator('#product').getByRole('button', { name: 'Clear money trail' }))
  await holdUntil(11, 'Home: product accordion')

  await scrollTo(page.locator('#security').getByRole('heading', { level: 2 }), { offset: 95, ms: 1700 })
  await holdUntil(15.5, 'Home: security cards')

  // Sign in from the header with a demo account
  await click(page.getByRole('banner').getByRole('link', { name: 'Sign in' }))
  await page.waitForURL('**/app/login')
  await click(page.getByRole('link', { name: 'Try live demo' }))
  await page.waitForURL('**/app/demo')
  await sleep(700)
  await click(page.getByRole('radio', { name: /Aarav Mehta/ }))
  await click(page.getByRole('button', { name: 'Open Client demo' }))
  await page.waitForURL('**/app/dashboard')
  await main.getByRole('heading', { level: 1, name: /Aarav/ }).waitFor()
  await holdUntil(21.5, 'Sign in with a demo account, Overview KPIs')

  // Overview
  const chart = main.locator('section', { has: page.locator('#cashflow-title') }).locator('.recharts-wrapper').first()
  if (await appears(chart)) {
    const box = await chart.boundingBox()
    const y = box.y + box.height * 0.45
    await glide(box.x + box.width * 0.35, y, 600)
    await glide(box.x + box.width * 0.93, y, 1900)
  }
  await holdUntil(25.5, 'Overview: cashflow chart')

  await page.keyboard.press('Control+k')
  const palette = page.getByRole('dialog')
  await palette.waitFor()
  await sleep(700)
  await page.keyboard.type('kaveri', { delay: 80 })
  await sleep(900)
  await page.keyboard.press('Escape')
  await palette.waitFor({ state: 'hidden' })
  await holdUntil(29, 'Overview: Ctrl+K palette')

  // Modules
  await openModule('/contracts', 'Contracts')
  const card = main.getByRole('heading', { level: 4 }).nth(1)
  await sleep(1300)
  if (await appears(card)) await scrollTo(card, { offset: 220, ms: 1300 })
  await holdUntil(33.5, 'Contracts')

  await openModule('/payments', 'Payments & receipts')
  await page.locator('#history-title').waitFor()
  await sleep(900)
  const receipts = main.getByRole('button', { name: /^View receipt/ })
  if (await receipts.count()) {
    await scrollTo(page.locator('#receipts-title'), { offset: 110, ms: 1000 })
    await click(receipts.first())
    const receipt = page.getByRole('dialog')
    await receipt.waitFor()
    await sleep(2000)
    await page.keyboard.press('Escape')
    await receipt.waitFor({ state: 'hidden' })
  } else {
    console.warn('  ! No settled milestone in this database, so there is no receipt to open')
  }
  await holdUntil(41, 'Payments and receipt')

  await openModule('/disputes', 'Disputes')
  await holdUntil(44.5, 'Disputes')

  await openModule('/inspector', 'Ledger Inspector')
  await sleep(1200)
  await click(main.getByRole('tab', { name: 'Money trail' }))
  await sleep(1300)
  await click(main.getByRole('tab', { name: 'Audit trail' }))
  const bars = main.locator('section', { has: page.locator('#activity-title') })
  const busyDays = bars.locator('.recharts-bar-rectangle').filter({ visible: true })
  if (await appears(busyDays.first())) {
    await sleep(700) // let the bars finish growing
    await glideTo(busyDays.first(), 600)
  }
  await holdUntil(52, 'Ledger Inspector: accounts, money trail, audit trail')

  await openModule('/settings', 'Settings')
  await sleep(500)
  for (const [name, dark, pause] of [
    [/Alabaster Light/, false, 1500],
    [/Obsidian Dark/, true, 0],
  ]) {
    await click(main.getByRole('radio', { name }))
    await page.waitForFunction((want) => document.documentElement.classList.contains('dark') === want, dark)
    await sleep(pause)
  }
  await holdUntil(58, 'Settings: Light, then back to Dark')
}

/* ------------------------------------------------------------------ output */

function convertToMp4() {
  rmSync(MP4, { force: true }) // never leave an .mp4 from an older run beside a newer .webm
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) {
    console.log('ffmpeg is not in PATH, so only the .webm was saved.')
    return
  }
  const args = ['-y', '-v', 'error', '-i', WEBM, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', MP4]
  const run = spawnSync('ffmpeg', args, { encoding: 'utf8' })
  if (run.status === 0) return
  rmSync(MP4, { force: true })
  console.warn(`ffmpeg could not write the .mp4; the .webm is fine.\n${run.stderr ?? ''}`)
}

async function main() {
  await checkServer()
  rmSync(TMP_DIR, { recursive: true, force: true })
  mkdirSync(TMP_DIR, { recursive: true })

  console.log(`Recording ${BASE_URL}/app/ at ${SIZE.width}x${SIZE.height}`)
  const browser = await launch()
  try {
    const context = await browser.newContext({
      viewport: SIZE,
      recordVideo: { dir: TMP_DIR, size: SIZE },
      reducedMotion: 'no-preference',
      locale: 'en-IN',
    })
    context.setDefaultTimeout(15_000)
    await context.addInitScript(drawCursor)
    await context.addInitScript(darkUntilMounted)
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))

    await tour(page)
    await context.close() // the video file is complete only once the context is closed
    // Reached only when the whole tour passed, so a failed run keeps the previous good recording.
    renameSync(await page.video().path(), WEBM)
    if (errors.length) console.warn(`Page errors during the tour:\n  ${errors.join('\n  ')}`)
  } finally {
    await browser.close()
    rmSync(TMP_DIR, { recursive: true, force: true })
  }

  convertToMp4()
  for (const file of [WEBM, MP4].filter(existsSync)) {
    const { size } = statSync(file)
    if (!size) throw new Error(`${file} is empty`)
    console.log(`Saved ${file} (${(size / 1_048_576).toFixed(1)} MB)`)
  }
}

main().catch((err) => {
  console.error(`\nRecording failed: ${err.message}`)
  process.exitCode = 1
})
