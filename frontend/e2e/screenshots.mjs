// Captures documentation screenshots of the main pages using the DEMO data set
// (backend: dotnet run --project ParkingShare.API -- --seed-demo).
//
//   $env:DEMO_PASSWORD = "<password printed by --seed-demo / Demo:Password>"
//   $env:SCREENSHOT_DIR = "C:\path\to\folder"      # optional, default: e2e/screenshots/docs (git-ignored)
//   npm run screenshots
//
// Requires the backend (http://localhost:5138), SQL Server and the frontend dev server to be running.
// Passwords are typed into fields but never visible in a screenshot (only empty forms are captured).
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173'
const API = process.env.E2E_API_URL ?? 'http://localhost:5138'
const PASSWORD = process.env.DEMO_PASSWORD
if (!PASSWORD) {
  console.error('Set DEMO_PASSWORD to the demo account password first.')
  process.exit(2)
}
const OUT = (process.env.SCREENSHOT_DIR ?? new URL('./screenshots/docs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).replace(/\\/g, '/')
const DESKTOP = `${OUT}/desktop`
const MOBILE = `${OUT}/mobile`
mkdirSync(DESKTOP, { recursive: true })
mkdirSync(MOBILE, { recursive: true })

const DRIVER = 'demo.driver@parkingshare.example'
const OWNER = 'demo.owner@parkingshare.example'

const consoleErrors = []
const overflow = []
const httpErrors = []

function watch(page, label) {
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`[${label}] ${m.text()}`))
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror ${e.message}`))
  page.on('response', (r) => r.status() >= 400 && httpErrors.push(`[${label}] ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`))
}

async function login(page, email) {
  await page.goto(`${BASE}/login`)
  await page.getByLabel('Имейл', { exact: true }).fill(email)
  await page.getByLabel('Парола', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Вход', exact: true }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login')) // signed in (the logout button may be inside the mobile menu)
}

async function shot(page, dir, name, { full = true } = {}) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(250)
  const width = page.viewportSize().width
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (extra > 1) overflow.push(`${width}px ${name}: +${extra}px horizontal overflow`)
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: full })
  console.log(`saved ${dir.split('/').pop()}/${name}.png`)
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--lang=bg-BG'] })
// A random day 10-60 days ahead, so the script can be re-run without hitting an already booked slot.
const day = new Date(Date.now() + (10 + Math.floor(Math.random() * 50)) * 24 * 3600 * 1000).toISOString().slice(0, 10)
const ONLY = process.env.ONLY // 'desktop' or 'mobile' to capture just one set

async function session(viewport, email, dir, label) {
  const ctx = await browser.newContext({ viewport, locale: 'bg-BG', isMobile: viewport.width < 600, hasTouch: viewport.width < 600 })
  const page = await ctx.newPage()
  watch(page, label)
  if (email) await login(page, email)
  return { ctx, page, dir }
}

async function openSpace(page, title) {
  await page.goto(`${BASE}/parking`)
  await page.getByRole('link', { name: `Детайли за ${title}` }).click()
  await page.getByRole('heading', { level: 1, name: title }).waitFor()
}

async function ownerSpaceId(page, title) {
  await page.goto(`${BASE}/owner`)
  const card = page.locator('article', { hasText: title })
  await card.waitFor()
  const href = await card.getByRole('link', { name: /Наличност/ }).getAttribute('href')
  return href
}

try {
  // ---------- desktop 1920x1080 ----------
  const VP = { width: 1920, height: 1080 }
  if (ONLY !== 'mobile') {
    const anon = await session(VP, null, DESKTOP, 'desktop-anon')
    const p = anon.page
    await p.goto(BASE); await shot(p, DESKTOP, '01-home')
    await p.goto(`${BASE}/parking`); await shot(p, DESKTOP, '02-parking-list')
    await openSpace(p, 'Паркомясто до НДК'); await shot(p, DESKTOP, '03-parking-details-availability')
    await p.goto(`${BASE}/login`); await shot(p, DESKTOP, '04-login')
    await p.goto(`${BASE}/register`); await shot(p, DESKTOP, '05-register')
    await anon.ctx.close()
  }
  if (ONLY !== 'mobile') {
    const drv = await session(VP, DRIVER, DESKTOP, 'desktop-driver')
    const p = drv.page
    await openSpace(p, 'Паркомясто край Южен парк') // open every day, 07:00-22:00
    await p.getByLabel('Начало', { exact: true }).fill(`${day}T10:00`)
    await p.getByLabel('Край', { exact: true }).fill(`${day}T12:30`)
    await p.getByRole('button', { name: 'Провери наличност и цена' }).click()
    await p.getByText('Паркомястото е свободно за избрания период.').waitFor()
    await shot(p, DESKTOP, '06-reservation-quote')
    await p.getByRole('button', { name: 'Потвърди резервацията' }).click()
    await p.getByText('Резервацията е потвърдена!').waitFor()
    await shot(p, DESKTOP, '07-reservation-success', { full: false })
    await p.goto(`${BASE}/reservations`); await shot(p, DESKTOP, '08-my-reservations')
    await drv.ctx.close()
  }
  if (ONLY !== 'mobile') {
    const own = await session(VP, OWNER, DESKTOP, 'desktop-owner')
    const p = own.page
    await p.goto(`${BASE}/owner`); await shot(p, DESKTOP, '09-owner-dashboard')
    await p.goto(`${BASE}/owner/spaces/new`)
    await p.locator('summary').click()
    await shot(p, DESKTOP, '10-parking-space-create')
    const avail = await ownerSpaceId(p, 'Паркомясто в Младост 1')
    await p.goto(`${BASE}${avail}`); await shot(p, DESKTOP, '11-availability-editor')
    await p.goto(`${BASE}/owner/reservations`); await shot(p, DESKTOP, '12-owner-reservations')
    await own.ctx.close()
  }
  if (ONLY !== 'mobile') {
    const sw = await session(VP, null, DESKTOP, 'desktop-swagger')
    await sw.page.goto(`${API}/swagger`)
    await sw.page.locator('.opblock-tag-section').first().waitFor()
    await shot(sw.page, DESKTOP, '13-swagger-api', { full: false })
    await sw.ctx.close()
  }

  // ---------- mobile 390x844 ----------
  const MV = { width: 390, height: 844 }
  if (ONLY !== 'desktop') {
    const anon = await session(MV, null, MOBILE, 'mobile-anon')
    const p = anon.page
    await p.goto(BASE); await shot(p, MOBILE, '01-home')
    await p.getByRole('button', { name: 'Меню' }).click(); await shot(p, MOBILE, '02-menu', { full: false })
    await p.goto(`${BASE}/parking`); await shot(p, MOBILE, '03-parking-list')
    await openSpace(p, 'Паркомясто до НДК'); await shot(p, MOBILE, '04-parking-details')
    await p.goto(`${BASE}/login`); await shot(p, MOBILE, '05-login')
    await p.goto(`${BASE}/register`); await shot(p, MOBILE, '06-register')
    await anon.ctx.close()
  }
  if (ONLY !== 'desktop') {
    const drv = await session(MV, DRIVER, MOBILE, 'mobile-driver')
    await drv.page.goto(`${BASE}/reservations`); await shot(drv.page, MOBILE, '07-my-reservations')
    await drv.ctx.close()
  }
  if (ONLY !== 'desktop') {
    const own = await session(MV, OWNER, MOBILE, 'mobile-owner')
    const p = own.page
    await p.goto(`${BASE}/owner`); await shot(p, MOBILE, '08-owner-dashboard')
    await p.goto(`${BASE}/owner/spaces/new`); await shot(p, MOBILE, '09-parking-space-create')
    const avail = await ownerSpaceId(p, 'Паркомясто в Младост 1')
    await p.goto(`${BASE}${avail}`); await shot(p, MOBILE, '10-availability-editor')
    await p.goto(`${BASE}/owner/reservations`); await shot(p, MOBILE, '11-owner-reservations')
    await own.ctx.close()
  }
} finally {
  await browser.close()
}

console.log(`\nOutput folder: ${OUT}`)
console.log(`Horizontal overflow findings: ${overflow.length}`)
overflow.forEach((o) => console.log('  ' + o))
console.log(`Console errors: ${consoleErrors.length}`)
consoleErrors.forEach((e) => console.log('  ' + e))
console.log(`HTTP errors: ${httpErrors.length}`)
httpErrors.forEach((e) => console.log('  ' + e))
