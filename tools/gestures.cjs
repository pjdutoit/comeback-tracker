// Drives the app with real touch events and checks what screenshots can't show: swipes, sheets,
// logging (saved, offline, wrong key, two writers at once) and Strava.
// Usage: STRAVA=<file.json> node tools/gestures.cjs <url> <data repo dir> <output dir> [ISO time]
const { open } = require('./shoot.cjs')

;(async () => {
  const app = await open()
  const { browser, page, cdp, ctx, gh, st } = app
  let bad = 0
  const check = (name, ok, got = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `got: ${got}`) }
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] })
  const drag = async (x0, y0, x1, y1, { steps = 8, hold = 12, release = true } = {}) => {
    await touch('touchStart', x0, y0)
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await page.waitForTimeout(hold) }
    if (release) await touch('touchEnd')
  }
  const wait = (ms) => page.waitForTimeout(ms)
  const js = (f, a) => page.evaluate(f, a)
  const tab = (name) => page.locator('nav').getByRole('button', { name, exact: true })
  const current = () => page.locator('nav [aria-current=page]').innerText()
  const still = () => js(() => !document.querySelector('main > div').style.transform && document.querySelectorAll('main > div > div').length === 1)
  const sheetOpen = () => js(() => !!document.querySelector('dialog.sheet[open]'))
  const btn = (name) => page.getByRole('button', { name })
  const dismissBest = async () => { const b = btn('Keep going'); if (await b.isVisible()) { await b.click(); await wait(200); return true } }

  await wait(3000)
  if (await dismissBest()) { await page.reload(); await wait(3000); check('new best plays only once', !(await btn('Keep going').isVisible())) }

  // ---- swiping between pages
  await drag(330, 560, 90, 565); await wait(600)
  check('swipe left: Today to Gym', (await current()) === 'Gym' && (await still()), await current())
  for (const n of ['Swim', 'Run', 'Body']) { await drag(330, 250, 90, 255); await wait(600); check(`swipe left to ${n}`, (await current()) === n && (await still()), await current()) }
  await drag(330, 250, 90, 255); await wait(600)
  check('nothing after the last page', (await current()) === 'Body' && (await still()))
  await drag(90, 250, 330, 255); await wait(600)
  check('swipe right goes back', (await current()) === 'Run' && (await still()))
  await drag(300, 250, 230, 250, { hold: 60 }); await wait(600)
  check('short swipe springs back', (await current()) === 'Run' && (await still()))
  await drag(300, 250, 200, 250, { release: false })
  check('both pages show while dragging', (await js(() => document.querySelectorAll('main > div > div').length)) === 2)
  await touch('touchCancel'); await wait(600)
  await drag(330, 250, 60, 250, { hold: 5 }); await wait(90); await drag(200, 250, 320, 250); await wait(700)
  check('can be caught mid-flight', (await still()), await current())
  await drag(10, 300, 200, 300, { release: false })
  check('left edge is left to iOS', await still()); await touch('touchCancel'); await wait(400)
  await tab('Run').tap(); await wait(400)
  await drag(200, 700, 200, 400); await wait(500)
  const y = await js(() => scrollY)
  check('vertical drag scrolls', y > 100 && (await still()), y)
  await tab('Today').tap(); await wait(500); await tab('Run').tap(); await wait(500)
  check('tab remembers its scroll', Math.abs((await js(() => scrollY)) - y) < 3)
  await tab('Today').tap(); for (const n of ['Gym', 'Swim', 'Run', 'Body']) await tab(n).tap()
  await wait(500); check('fast taps land on the last tab', (await current()) === 'Body')

  // ---- day strip
  await tab('Today').tap(); await wait(500)
  const day = () => page.locator('.day[aria-current=date]').getAttribute('aria-label')
  const now = await day()
  await page.locator('.day[aria-current=date] + .day').tap(); await wait(500)
  check('tap tomorrow', (await day()) !== now && /Tomorrow/.test(await page.locator('header').innerText()))
  await btn('Back to today').tap(); await wait(400); check('back to today', (await day()) === now)
  const sy = (await page.locator('.days').boundingBox()).y + 30
  await drag(300, sy, 120, sy); await wait(700)
  check('sliding the strip does not change page', (await current()) === 'Today' && (await still()))

  // ---- sheets
  const settings = page.getByRole('button', { name: /^Settings/ })
  await settings.tap(); await wait(600)
  const box = await page.locator('.sheet-panel').boundingBox()
  await drag(200, box.y + 20, 200, box.y + 340); await wait(500)
  check('pull down closes the sheet', !(await sheetOpen()) && (await js(() => !history.state?.sheet)))
  await settings.tap(); await wait(600); await page.goBack(); await wait(500)
  check('back closes the sheet, not the app', !(await sheetOpen()) && (await page.locator('nav').isVisible()))

  // ---- effort slider + logging a swim
  await tab('Swim').tap(); await wait(400)
  const logSwim = () => page.locator('main').getByRole('button', { name: /^Log (a|today's) swim/ })
  await logSwim().tap(); await wait(600)
  await page.getByLabel('Distance in km').fill('2,4')
  await btn('More distance').tap()
  check('decimal comma works', (await page.getByLabel('Distance in km').inputValue()) === '2.5')
  const s = page.getByRole('slider'); await s.scrollIntoViewIfNeeded(); const b = await s.boundingBox()
  await drag(b.x + b.width / 2, b.y + 28, b.x + b.width - 60, b.y + 40); await wait(500)
  const e1 = Number(await s.getAttribute('aria-valuenow'))
  check('slider follows the finger, sheet stays', e1 >= 8 && (await sheetOpen()), e1)
  await s.press('ArrowLeft'); check('slider works with keys', Number(await s.getAttribute('aria-valuenow')) === e1 - 1)
  await page.getByLabel('Session').fill('Test swim')
  gh.mode = 'race'
  await btn('Save swim').tap(); await wait(1500)
  const swims = () => JSON.parse(gh.read('data/swim.json')).swims.filter((x) => x.session === 'Test swim')
  check('saved after another project saved first', swims().length === 1 && swims()[0].km === 2.5 && swims()[0].effort === e1 - 1, JSON.stringify(swims()))
  check('one commit with JSON and log.md', gh.commits.length === 1 && /Test swim, 2\.5 km[\s\S]*Effort \d\/10/.test(gh.read('swimming/log.md')))
  check('sheet closed and button changed', !(await sheetOpen()) && (await page.locator('main').getByRole('button', { name: /^Effort/ }).isVisible()))
  await dismissBest()

  // ---- changing the effort later
  await page.locator('main').getByRole('button', { name: /^Effort/ }).tap(); await wait(600)
  await page.getByRole('slider').press('ArrowLeft'); await btn('Save effort').tap(); await wait(1200)
  check('effort can be changed', swims()[0].effort === e1 - 2 && swims().length === 1, JSON.stringify(swims()))

  // ---- gym: draft survives a restart, offline entry is sent later, exactly once
  await tab('Gym').tap(); await wait(400)
  const logGym = () => page.locator('main').getByRole('button', { name: /^Log (a|today's) session/ })
  await logGym().tap(); await wait(600)
  await btn('Upper A').tap()
  await page.getByRole('button', { name: /^Pull-ups/ }).tap()
  await page.getByLabel('Set 1 reps').fill('10')
  await btn('Same').first().tap()
  await page.reload(); await wait(3000)
  await logGym().tap(); await wait(600)
  check('half-filled session survives a restart', await btn('Save 1 exercise').isVisible())
  gh.mode = 'offline'
  await btn('Save 1 exercise').tap(); await wait(800)
  check('offline: kept on the phone', await page.getByText('Kept on your phone').isVisible())
  await btn('OK').tap(); await wait(900); await dismissBest()
  const gyms = () => JSON.parse(gh.read('data/gym.json')).sessions.filter((x) => x.id)
  check('offline: shows in the app already', (await page.locator('main').getByRole('button', { name: "Rate today's session" }).isVisible()) && !gyms().length)
  gh.mode = null
  await js(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(2500)
  check('sent once when back online', gyms().length === 1 && gyms()[0].exercises[0].sets[0].x === 2, JSON.stringify(gyms()))
  await js(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1500)
  check('not sent again', gyms().length === 1 && !JSON.parse(await js(() => localStorage['comeback.outbox'])).length)
  await dismissBest()

  // ---- a key that can only read
  gh.mode = 'readonly'
  await tab('Run').tap(); await wait(400)
  await page.locator('main').getByRole('button', { name: /^(Rate|Log|Save)/ }).first().tap(); await wait(600)
  if (await btn('Save effort').isVisible()) { await page.getByRole('slider').press('ArrowRight'); await btn('Save effort').tap(); await wait(900); check('read-only key is explained', await page.getByText(/can read but not save/).isVisible()) }
  await btn('Close').tap(); await wait(500); await settings.tap(); await wait(600)
  check('settings shows the fix', await page.getByText('Let the app save').isVisible())
  gh.mode = null; await btn('Sync now').tap(); await wait(2500)
  check('goes through after fixing the key', !(await page.getByText('Let the app save').isVisible()) && JSON.parse(gh.read('data/run.json')).runs.some((r) => r.effort))
  await btn('Close').tap(); await wait(500)

  // ---- layout
  const views = [['Today'], ['Gym'], ['Gym', 'Muscles'], ['Gym', 'Lifts'], ['Swim'], ['Run'], ['Run', 'Progress'], ['Run', 'Runs'], ['Body']]
  for (const [n, v] of views) {
    await tab(n).tap(); await wait(400); if (v) { await page.getByRole('button', { name: v, exact: true }).tap(); await wait(300) }
    const r = await js(() => ({
      wide: document.documentElement.scrollWidth > innerWidth,
      small: [...document.querySelectorAll('main button, nav button')].filter((x) => x.getBoundingClientRect().height < 36).map((x) => x.textContent || x.ariaLabel),
      tiny: [...document.querySelectorAll('main *')].filter((x) => x.childNodes[0]?.nodeType === 3 && parseFloat(getComputedStyle(x).fontSize) < 13).length,
      odd: document.querySelector('main').innerText.match(/NaN|undefined|Infinity|\[object/g),
    }))
    check(`layout: ${n}${v ? ` ${v}` : ''}`, !r.wide && !r.small.length && !r.tiny && !r.odd, JSON.stringify(r))
  }

  // ---- Strava
  if (st) {
    check('Strava runs are cached with efforts', await js(() => JSON.parse(localStorage['comeback.strava.runs']).every((r) => r.efforts)))
    await js(() => localStorage.setItem('comeback.strava', JSON.stringify({ clientId: '1', clientSecret: 'x', state: 'abc' })))
    await page.goto(page.url() + '?state=abc&code=xyz&scope=read'); await wait(3000)
    check('coming back from Strava connects', await js(() => !!JSON.parse(localStorage['comeback.strava']).refresh && !location.search))
    const other = await browser.newContext(); const p2 = await other.newPage()
    await p2.goto(process.argv[2] + '?state=abc&code=xyz123'); await p2.waitForTimeout(600)
    check('separate browser window shows the code', await p2.getByText('xyz123').isVisible()); await other.close()
  }
  await browser.close()
  console.log(bad ? `${bad} failed` : 'all passed')
  process.exit(bad ? 1 : 0)
})()
