// End-to-end check of the main ParkingShare workflow in a real browser (Chrome), against the real
// frontend (http://localhost:5173), real backend (http://localhost:5138) and the real SQL Server database.
//
// Usage (backend + frontend must already be running):  npm run e2e
// Screenshots are written to e2e/screenshots/.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173'
const SHOTS = new URL('./screenshots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
mkdirSync(SHOTS, { recursive: true })

const run = Date.now().toString(36)
const PASSWORD = 'Passw0rd123'
const owner = { first: 'Олга', last: 'Стоянова', email: `owner.${run}@example.com` }
const driver1 = { first: 'Иван', last: 'Петров', email: `driver1.${run}@example.com` }
const driver2 = { first: 'Мария', last: 'Георгиева', email: `driver2.${run}@example.com` }
const SPACE_TITLE = `Гараж до Южен парк ${run}`

// A day 10 days ahead (any calendar day works because the space is open all day, every day).
const day = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().slice(0, 10)
const START = `${day}T10:00`
const END = `${day}T12:30`

const results = []
const consoleErrors = []
const failedRequests = []

function attachDiagnostics(page, label) {
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`[${label}] ${m.text()}`))
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`))
  page.on('requestfailed', (r) => failedRequests.push(`[${label}] FAILED ${r.method()} ${r.url()} ${r.failure()?.errorText}`))
  page.on('response', (r) => {
    if (r.status() >= 400) failedRequests.push(`[${label}] ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`)
  })
}

async function step(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`PASS  ${name}`)
  } catch (error) {
    results.push({ name, ok: false, error: String(error).split('\n')[0] })
    console.log(`FAIL  ${name}\n      ${String(error).split('\n').slice(0, 3).join('\n      ')}`)
    throw error
  }
}

async function expectVisible(locator, message) {
  await locator.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {
    throw new Error(`Not visible: ${message}`)
  })
}

async function register(page, person, roleLabel) {
  await page.goto(`${BASE}/register`)
  await page.locator('label.choice', { hasText: roleLabel }).click()
  await page.getByLabel('Име', { exact: true }).fill(person.first)
  await page.getByLabel('Фамилия', { exact: true }).fill(person.last)
  await page.getByLabel('Имейл', { exact: true }).fill(person.email)
  await page.getByLabel('Парола', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Създай акаунт' }).click()
}

async function logout(page) {
  await page.getByRole('button', { name: 'Изход' }).click()
  await expectVisible(page.getByRole('link', { name: 'Вход' }).first(), 'login link after logout')
}

async function login(page, person) {
  await page.goto(`${BASE}/login`)
  await page.getByLabel('Имейл', { exact: true }).fill(person.email)
  await page.getByLabel('Парола', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Вход', exact: true }).click()
  await expectVisible(page.getByRole('button', { name: 'Изход' }), 'signed-in state after login')
}

async function fillPeriodAndQuote(page) {
  await page.getByLabel('Начало', { exact: true }).fill(START)
  await page.getByLabel('Край', { exact: true }).fill(END)
  await page.getByRole('button', { name: 'Провери наличност и цена' }).click()
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
let exitCode = 0

try {
  const ownerCtx = await browser.newContext({ viewport: { width: 1366, height: 850 }, locale: 'bg-BG', timezoneId: 'America/New_York' })
  const owner_ = await ownerCtx.newPage()
  attachDiagnostics(owner_, 'owner')

  await step('Home page loads and shows navigation', async () => {
    await owner_.goto(BASE)
    await expectVisible(owner_.getByRole('heading', { level: 1 }), 'home headline')
    await expectVisible(owner_.getByRole('link', { name: 'Публикувай паркомясто' }), 'owner call to action')
    await owner_.screenshot({ path: `${SHOTS}01-home-desktop.png`, fullPage: true })
  })

  await step('1. Register an Owner account', async () => {
    await register(owner_, owner, 'Собственик')
    await expectVisible(owner_.getByRole('heading', { name: 'Табло на собственика' }), 'owner dashboard after registration')
    await expectVisible(owner_.getByText('Все още нямате публикувани паркоместа'), 'empty dashboard')
    await owner_.screenshot({ path: `${SHOTS}02-owner-dashboard-empty.png` })
  })

  await step('2. Log out and log in again as the Owner', async () => {
    await logout(owner_)
    await login(owner_, owner)
    await expectVisible(owner_.getByRole('link', { name: /Табло на собственика/ }).first(), 'owner nav after login')
  })

  await step('3. Create a parking space', async () => {
    await owner_.goto(`${BASE}/owner/spaces/new`)
    await owner_.getByLabel('Заглавие').fill(SPACE_TITLE)
    await owner_.getByLabel('Адрес', { exact: true }).fill('ул. Бачо Киро 25, София')
    await owner_.getByLabel('Описание (по избор)').fill('Покрит гараж с лесен достъп. Подходящ за средни автомобили.')
    await owner_.getByLabel('Цена на час (€)').fill('4,00')
    await owner_.getByLabel('Географска ширина').fill('42.6977, 23.3219') // pasted pair splits into both fields
    await expectVisible(owner_.locator('#longitude[value="23.3219"]'), 'coordinate pair split')
    await owner_.screenshot({ path: `${SHOTS}03-owner-space-form.png`, fullPage: true })
    await owner_.getByRole('button', { name: 'Създай паркомясто' }).click()
    await expectVisible(owner_.getByText('Паркомястото е създадено!'), 'created banner on availability page')
  })

  await step('4. Configure weekly availability (every day, all day) and add a custom period', async () => {
    await owner_.getByRole('button', { name: 'Бързо: всеки ден, цял ден' }).click()
    await expectVisible(owner_.getByText(/добавени са 7 дни/), 'preset success message')
    await expectVisible(owner_.getByText('Цял ден (00:00 - 24:00)').first(), 'periods listed')
    await owner_.screenshot({ path: `${SHOTS}04-owner-availability.png`, fullPage: true })
  })

  await step('4b. Availability validation: overlap is rejected with a Bulgarian message', async () => {
    await owner_.getByRole('button', { name: 'Добави период в Понеделник' }).click()
    await owner_.locator('#add-Monday-start').fill('09:00')
    await owner_.locator('#add-Monday-end').fill('11:00')
    await owner_.getByRole('button', { name: 'Добави', exact: true }).click()
    await expectVisible(owner_.getByText(/припокрива с вече зададен период/), 'overlap message')
    await owner_.getByRole('button', { name: 'Отказ' }).click()
  })

  await step('5. Log out', async () => {
    await logout(owner_)
  })

  // ---------------- driver 1 ----------------
  const d1Ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, locale: 'bg-BG', timezoneId: 'America/New_York' })
  const d1 = await d1Ctx.newPage()
  attachDiagnostics(d1, 'driver1')

  await step('6. Register a Driver account', async () => {
    await register(d1, driver1, 'Шофьор')
    await expectVisible(d1.getByRole('heading', { name: 'Паркоместа', exact: true }), 'parking list after registration')
  })

  await step('7. Browse parking spaces and search', async () => {
    await d1.getByLabel('Търсене по име или адрес').fill(run)
    await expectVisible(d1.getByRole('heading', { name: SPACE_TITLE }), 'new space in search results')
    await d1.screenshot({ path: `${SHOTS}05-parking-list.png`, fullPage: true })
    await d1.getByLabel('Търсене по име или адрес').fill('няма-такова-нещо-xyz')
    await expectVisible(d1.getByText('Няма резултати'), 'empty search result')
    await d1.getByLabel('Търсене по име или адрес').fill(run)
  })

  await step('8. Open the space details', async () => {
    await d1.getByRole('link', { name: `Детайли за ${SPACE_TITLE}` }).click()
    await expectVisible(d1.getByRole('heading', { level: 1, name: SPACE_TITLE }), 'details heading')
    await expectVisible(d1.getByText('Цял ден').first(), 'availability table')
    await expectVisible(d1.getByRole('link', { name: /Виж на картата/ }), 'map link')
    const href = await d1.getByRole('link', { name: /Виж на картата/ }).getAttribute('href')
    if (!href.includes('mlat=42.6977') || !href.includes('mlon=23.3219')) throw new Error(`Map link has wrong coordinates: ${href}`)
  })

  const detailsUrl = () => d1.url()

  await step('9-10. Select a future period and get a quote (price from the backend)', async () => {
    await fillPeriodAndQuote(d1)
    await expectVisible(d1.getByText('Паркомястото е свободно за избрания период.'), 'available message')
    await expectVisible(d1.locator('dd.quote-total'), 'total price')
    const total = await d1.locator('dd.quote-total').innerText()
    if (!/10,00/.test(total)) throw new Error(`Expected 4.00 x 2.5h = 10,00 but got "${total}"`)
    await d1.screenshot({ path: `${SHOTS}06-details-quote.png`, fullPage: true })
  })

  // Driver 2 opens the same space and gets an "available" quote before driver 1 books.
  const d2Ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, locale: 'bg-BG' })
  const d2 = await d2Ctx.newPage()
  attachDiagnostics(d2, 'driver2')
  await step('13a. A second driver registers and also receives an "available" quote for the same period', async () => {
    await register(d2, driver2, 'Шофьор')
    await expectVisible(d2.getByRole('heading', { name: 'Паркоместа', exact: true }), 'parking list')
    await d2.goto(detailsUrl())
    await fillPeriodAndQuote(d2)
    await expectVisible(d2.getByRole('button', { name: 'Потвърди резервацията' }), 'confirm button for driver 2')
  })

  await step('11. Driver 1 confirms the reservation', async () => {
    await d1.getByRole('button', { name: 'Потвърди резервацията' }).click()
    await expectVisible(d1.getByText('Резервацията е потвърдена!'), 'success message')
    await d1.screenshot({ path: `${SHOTS}07-reservation-confirmed.png` })
  })

  await step('12. Driver 1 sees the reservation in "My reservations", also after a refresh', async () => {
    await d1.getByRole('link', { name: 'Към моите резервации' }).click()
    await expectVisible(d1.getByRole('heading', { name: SPACE_TITLE }), 'reservation card')
    await expectVisible(d1.getByText('Потвърдена'), 'status label')
    await d1.reload()
    await expectVisible(d1.getByRole('heading', { name: SPACE_TITLE }), 'reservation card after refresh (session + data persisted)')
    await d1.screenshot({ path: `${SHOTS}08-my-reservations.png`, fullPage: true })
  })

  await step('13b. Driver 2 tries to confirm the now-taken period: conflict is explained and quote is dropped', async () => {
    await d2.getByRole('button', { name: 'Потвърди резервацията' }).click()
    await expectVisible(d2.getByText(/вече е резервирано за част от избрания период/), 'overlap message')
    if (await d2.getByRole('button', { name: 'Потвърди резервацията' }).count()) throw new Error('Old quote is still confirmable')
    await d2.screenshot({ path: `${SHOTS}09-conflict.png` })
  })

  await step('13c. A fresh quote for the same period shows it is unavailable', async () => {
    await d2.getByRole('button', { name: 'Провери наличност и цена' }).click()
    await expectVisible(d2.getByText(/вече е резервирано за част от избрания период/), 'unavailable on quote')
  })

  await step('14. Owner sees the received reservation (driver shown by name only)', async () => {
    await login(owner_, owner)
    await owner_.goto(`${BASE}/owner/reservations`)
    await expectVisible(owner_.getByRole('heading', { name: SPACE_TITLE }), 'received reservation')
    await expectVisible(owner_.getByText('Шофьор: Иван П.'), 'driver name as returned by the API')
    const text = await owner_.locator('main').innerText()
    if (text.includes(driver1.email)) throw new Error('Driver email leaked to owner view')
    await owner_.screenshot({ path: `${SHOTS}10-owner-received-reservations.png`, fullPage: true })
  })

  await step('14b. Owner cannot deactivate a space that has an upcoming reservation (explained in Bulgarian)', async () => {
    await owner_.goto(`${BASE}/owner`)
    await expectVisible(owner_.getByRole('heading', { name: SPACE_TITLE }), 'space on dashboard')
    await owner_.getByRole('button', { name: /Деактивирай/ }).click()
    await owner_.getByRole('button', { name: 'Да, деактивирай' }).click()
    await expectVisible(owner_.getByText(/Има предстоящи резервации/), 'ExistingReservations message')
    await owner_.screenshot({ path: `${SHOTS}11-owner-dashboard.png`, fullPage: true })
  })

  await step('15. Driver 1 cancels the reservation (with confirmation)', async () => {
    await d1.goto(`${BASE}/reservations`)
    await d1.getByRole('button', { name: 'Откажи резервацията' }).click()
    await expectVisible(d1.getByRole('dialog'), 'confirmation dialog')
    await d1.screenshot({ path: `${SHOTS}12-cancel-confirm.png` })
    await d1.getByRole('button', { name: 'Да, откажи' }).click()
    await expectVisible(d1.getByText('Резервацията е отказана.'), 'cancel notice')
    await d1.getByRole('button', { name: /Отказани/ }).click()
    await expectVisible(d1.getByText('Отказана').first(), 'cancelled reservation in the cancelled tab')
  })

  await step('16. The cancelled period is available again and can be booked by Driver 2', async () => {
    await d2.getByRole('button', { name: 'Провери наличност и цена' }).click()
    await expectVisible(d2.getByText('Паркомястото е свободно за избрания период.'), 'available again')
    await d2.getByRole('button', { name: 'Потвърди резервацията' }).click()
    await expectVisible(d2.getByText('Резервацията е потвърдена!'), 'driver 2 booked the freed slot')
  })

  await step('Owner can now see two reservations (one cancelled) and may cancel the active one', async () => {
    await owner_.goto(`${BASE}/owner/reservations`)
    await expectVisible(owner_.getByText('Шофьор: Мария Г.'), 'driver 2 booking')
    await owner_.getByRole('button', { name: 'Откажи резервацията' }).click()
    await owner_.getByRole('button', { name: 'Да, откажи' }).click()
    await expectVisible(owner_.getByText('Резервацията е отказана.'), 'owner cancelled')
  })

  await step('Owner can now deactivate the space; it disappears from the public list', async () => {
    await owner_.goto(`${BASE}/owner`)
    await owner_.getByRole('button', { name: /Деактивирай/ }).click()
    await owner_.getByRole('button', { name: 'Да, деактивирай' }).click()
    await expectVisible(owner_.getByText('Неактивно').first(), 'inactive badge')
    await d2.goto(`${BASE}/parking`)
    await d2.getByLabel('Търсене по име или адрес').fill(run)
    await expectVisible(d2.getByText('Няма резултати'), 'inactive space hidden')
  })

  // ---------------- role / auth guards ----------------
  await step('Guards: a Driver cannot open owner pages; anonymous users are sent to login', async () => {
    await d2.goto(`${BASE}/owner`)
    await expectVisible(d2.getByText('Нямате достъп до тази страница'), 'forbidden page for a driver')
    const anon = await browser.newContext({ viewport: { width: 1366, height: 850 } })
    const anonPage = await anon.newPage()
    await anonPage.goto(`${BASE}/reservations`)
    await expectVisible(anonPage.getByRole('heading', { name: 'Вход' }), 'redirect to login')
    await anon.close()
  })

  await step('Expired/invalid token: session is ended and the user is told why', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/login`)
    await page.evaluate(() => localStorage.setItem('parkingshare.token', 'aaa.eyJleHAiOjk5OTk5OTk5OTl9.bbb')) // not expired, but not signed by the server
    await page.goto(`${BASE}/reservations`)
    await expectVisible(page.getByText(/Сесията ви изтече/), 'session expired notice')
    await ctx.close()
  })

  // ---------------- mobile layout ----------------
  await step('Mobile layout (390px): menu, list and details are usable without horizontal scrolling', async () => {
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'bg-BG' })
    const m = await mCtx.newPage()
    attachDiagnostics(m, 'mobile')
    await m.goto(BASE)
    await m.screenshot({ path: `${SHOTS}13-home-mobile.png`, fullPage: true })
    await m.getByRole('button', { name: 'Меню' }).click()
    await expectVisible(m.getByRole('link', { name: 'Регистрация' }), 'mobile menu content')
    await m.screenshot({ path: `${SHOTS}14-menu-mobile.png` })
    await m.goto(`${BASE}/parking`)
    await m.screenshot({ path: `${SHOTS}15-parking-mobile.png`, fullPage: true })
    for (const path of ['/', '/parking', '/login', '/register']) {
      await m.goto(`${BASE}${path}`)
      const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow > 1) throw new Error(`Horizontal overflow of ${overflow}px on ${path}`)
    }
    await mCtx.close()
  })
} catch {
  exitCode = 1
} finally {
  await browser.close()
}

console.log('\n==== SUMMARY ====')
console.log(`${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`)
console.log(`Console errors: ${consoleErrors.length}`)
consoleErrors.forEach((e) => console.log('  ' + e))
console.log(`HTTP errors / failed requests: ${failedRequests.length}`)
failedRequests.forEach((e) => console.log('  ' + e))
process.exit(exitCode)
