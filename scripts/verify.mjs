import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createConnection } from 'node:net'
import { chromium } from 'playwright'

const out = resolve('screenshots')
const tempDir = await mkdtemp(join(tmpdir(), 'shiplog-browser-'))
const errors = []
let worker
let workerExit
let origin
let browser

function within(promise, ms, label) {
  let timer
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms)
  })]).finally(() => clearTimeout(timer))
}

async function start() {
  // Acceptance uses an isolated PostgreSQL directory. It cannot write to a linked site.
  const env = { ...process.env, PORT: '0', NODE_ENV: 'development', SHIPLOG_PREVIEW: '1', SHIPLOG_DATA_DIR: join(tempDir, 'postgres') }
  for (const name of ['NETLIFY_DB_URL','NETLIFY_DATABASE_URL','DATABASE_URL','OPENAI_API_KEY','OPENAI_BASE_URL','AWS_LAMBDA_FUNCTION_NAME','NETLIFY','CONTEXT']) delete env[name]
  worker = fork(resolve('scripts/local.mjs'), { execArgv: ['--import', 'tsx'], env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
  worker.stdout.pipe(process.stdout)
  worker.stderr.pipe(process.stderr)
  workerExit = new Promise(resolveExit => worker.once('exit', (code, signal) => resolveExit({ code, signal })))
  const ready = await within(Promise.race([
    new Promise((resolveReady, reject) => { worker.once('message', resolveReady); worker.once('error', reject) }),
    workerExit.then(({ code }) => { throw new Error('Preview exited before startup (' + code + ')') })
  ]), 55000, 'Preview startup timed out')
  origin = ready.url
}

async function released(url) {
  const { port, hostname } = new URL(url)
  return new Promise(resolveClosed => {
    const socket = createConnection({ port: Number(port), host: hostname })
    socket.once('error', e => { socket.destroy(); resolveClosed(e.code === 'ECONNREFUSED') })
    socket.once('connect', () => { socket.destroy(); resolveClosed(false) })
  })
}

async function shutdown() {
  try {
    await browser?.close()
  } finally {
    if (worker) {
      if (worker.connected) worker.send('shutdown')
      let ended
      try { ended = await within(workerExit, 15000, 'Preview shutdown timed out') }
      catch (e) { worker.kill(); await workerExit; throw e }
      assert.equal(ended.code, 0, 'Preview did not exit cleanly')
      if (origin) assert.ok(await released(origin), 'Preview port is still listening')
      console.log('Shutdown verified: preview PID ' + worker.pid + ' exited 0; port ' + (origin ? new URL(origin).port : '') + ' released.')
    }
  }
}

async function screenshot(page, file) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].filter(img => img.loading !== 'lazy' || img.complete).map(img => img.decode().catch(() => {})))
  })
  await page.screenshot({ path: join(out, file), animations: 'disabled' })
}

async function readEdition(slug) {
  const response = await fetch(origin + '/api/reviews?' + new URLSearchParams({ slug }))
  assert.equal(response.status, 200)
  return (await response.json()).review
}

async function exercise(viewport, mobile) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, acceptDownloads: true })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', error => errors.push('Page: ' + error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push('Console: ' + message.text()) })
  try {
    await page.goto(origin, { waitUntil: 'networkidle' })
    await page.getByRole('heading', { name: 'Your year, in print.' }).waitFor()
    await page.locator('.gallery-card').first().waitFor()
    assert.ok(await page.locator('.gallery-card').count() >= 3)
    await screenshot(page, mobile ? '03-mobile.png' : '01-home-desktop.png')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Home overflows viewport')
    await page.getByRole('link', { name: 'Sample edition', exact: true }).click()
    await page.getByRole('heading', { name: 'The Orbital Architect' }).waitFor()
    await page.getByText('Editorial sample', { exact: true }).waitFor()
    assert.equal(await page.getByRole('tab').count(), 4)
    await page.getByRole('tab', { name: /^Chapter 2,/ }).click()
    await page.getByRole('tabpanel').getByRole('heading', { name: 'A pocket-sized sky' }).waitFor()
    await page.getByRole('tab', { name: /^Chapter 2,/ }).press('End')
    assert.equal(await page.getByRole('tab', { name: /^Chapter 4,/ }).getAttribute('aria-selected'), 'true')
    await page.getByRole('link', { name: 'Generator', exact: true }).click()
    const launch = 'Printed a guide to observing the night sky'
    if (!mobile) {
      await page.getByRole('button', { name: /Add personal milestones/ }).click()
      await page.getByLabel('Proudest launch').fill(launch)
      await page.getByLabel('Books read').fill('The Living Mountain')
      await page.getByLabel('Lessons learned').fill('Test a field guide outside before publication')
      await page.getByLabel('GitHub username').fill('@biilmann')
    }
    const [response] = await Promise.all([
      page.waitForResponse(res => res.url().endsWith('/api/generate-review') && res.request().method() === 'POST', { timeout: 60000 }),
      mobile ? page.getByRole('button', { name: 'Generate a yearbook for biilmann' }).click()
        : page.getByRole('button', { name: 'Unwrap My 2026' }).click()
    ])
    const result = await response.json()
    assert.equal(response.status(), 201, 'Generation failed: ' + (result.error ?? response.status()))
    const review = result.review
    assert.equal(review.handle.toLowerCase(), 'biilmann')
    assert.equal(review.narrative.source, 'offline')
    assert.equal(review.narrative.chapters.length, 4)
    assert.equal(review.narrative.signals.length, 3)
    assert.equal(review.stats.months.length, 12)
    assert.equal(review.applauseCount, 0)
    const permalink = origin + '/?card=' + review.slug
    await page.waitForURL(permalink)
    await page.getByRole('heading', { level: 1, name: review.narrative.title }).waitFor()
    await page.getByText('Offline synthesis', { exact: true }).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Yearbook overflows viewport')
    assert.equal(await page.locator('.velocity-chart[role=img]').count(), 1)
    if (!mobile) {
      await screenshot(page, '02-yearbook-card.png')
      await page.getByRole('tab', { name: /^Chapter 4,/ }).click()
      assert.ok((await page.getByRole('tabpanel').innerText()).includes(launch))
    }
    await page.getByRole('button', { name: 'Copy link' }).click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), permalink)
    const [saved] = await Promise.all([
      page.waitForResponse(res => new URL(res.url()).pathname === '/api/reviews' && res.request().method() === 'POST'),
      page.getByRole('button', { name: /Applaud/ }).click()
    ])
    assert.equal(saved.status(), 200)
    assert.equal((await saved.json()).applauseCount, 1)
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'Export PNG' }).click()
    ])
    const png = await download.path()
    const bytes = await readFile(png)
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(bytes.subarray(12, 16).toString(), 'IHDR')
    assert.equal(bytes.readUInt32BE(16), 1200)
    assert.equal(bytes.readUInt32BE(20), 630)
    assert.ok(bytes.length > 30000)
    if (!mobile) await download.saveAs(join(out, '04-collector-export.png'))
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByRole('button', { name: /^Applaud 1$/ }).waitFor()
    assert.equal((await readEdition(review.slug)).applauseCount, 1)
    await page.getByRole('link', { name: 'Community almanac', exact: true }).click()
    await page.locator('.gallery-card').first().waitFor()
    assert.equal(await page.locator('.gallery-card').first().getAttribute('href'), '/?card=' + review.slug)
    await page.getByRole('combobox', { name: 'Sort editions' }).selectOption('applause')
    await page.goBack()
    await page.getByRole('heading', { level: 1, name: review.narrative.title }).waitFor()
    console.log(viewport.width + 'x' + viewport.height + ' passed: sample, chapters, generation, permalink, clipboard, applause, PNG, reload, gallery, back.')
    console.log('GitHub @' + review.handle + ': ' + review.stats.repoCount + ' repositories, ' + review.stats.stars + ' current stars, ' + review.stats.months.reduce((sum, n) => sum + n, 0) + ' ' + review.stats.velocityLabel.toLowerCase() + '.')
    return review.slug
  } finally { await context.close() }
}

try {
  await mkdir(out, { recursive: true })
  await start()
  const channel = process.env.SHIPLOG_BROWSER_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome')
  browser = await chromium.launch({ channel, headless: true })
  const desktop = await exercise({ width: 1440, height: 900 }, false)
  const mobile = await exercise({ width: 390, height: 844 }, true)
  assert.notEqual(desktop, mobile, 'Repeated generation must produce distinct permalinks')
  assert.deepEqual(errors, [])
  console.log('Browser errors: 0 console errors; 0 page errors.')
} finally {
  try { await shutdown() }
  finally {
    if (dirname(resolve(tempDir)) === resolve(tmpdir()) && basename(tempDir).startsWith('shiplog-browser-')) {
      await rm(tempDir, { recursive: true, force: true })
    }
  }
}
