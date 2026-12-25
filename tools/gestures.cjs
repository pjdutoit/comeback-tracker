// Drives the app with real touch events and checks the interactions that screenshots can't show.
// Usage: node tools/gestures.cjs <url> <data repo dir> <output dir> [ISO time]
const { open } = require('./shoot.cjs')

;(async () => {
  const { browser, page, cdp } = await open()
  let bad = 0
  const check = (name, ok, got = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `got: ${got}`) }
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const drag = async (x0, y0, x1, y1, { steps = 8, hold = 12, release = true } = {}) => {
    await touch('touchStart', x0, y0)
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await page.waitForTimeout(hold) }
    if (release) await touch('touchEnd')
  }
  const wait = (ms) => page.waitForTimeout(ms)
  const h1 = () => page.locator('header').innerText()
  const tab = (name) => page.locator('nav').getByRole('button', { name, exact: true })
  const sheetOpen = () => page.evaluate(() => !!document.querySelector('dialog.sheet[open]'))

  // new best shows once
  await wait(2500)
  const best = page.getByRole('button', { name: 'Keep going' })
  if (await best.isVisible()) {
    await best.click()
    await page.reload(); await wait(2500)
    check('new best plays only once', !(await best.isVisible()))
  } else console.log('--   no new best in this data')

  // day swipe
  const start = await h1()
  await drag(320, 500, 120, 505); await wait(700)
  const next = await h1()
  check('swipe left opens tomorrow', next !== start && /Tomorrow/.test(next), next)
  await drag(90, 500, 300, 505); await wait(700)
  check('swipe right comes back', (await h1()) === start, await h1())
  await drag(200, 500, 160, 500, { hold: 60 }); await wait(600)
  check('short swipe springs back', (await h1()) === start && (await page.evaluate(() => !document.querySelector('.overflow-x-clip > div').style.transform)))
  // a cancelled touch, so the browser's own back swipe doesn't leave the page
  await drag(10, 500, 200, 500, { release: false })
  check('left edge is left to iOS', await page.evaluate(() => !document.querySelector('.overflow-x-clip > div').style.transform))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await wait(600)
  await drag(200, 700, 200, 400); await wait(500)
  check('vertical drag scrolls', (await page.evaluate(() => scrollY)) > 100, await page.evaluate(() => scrollY))

  // tabs keep their scroll position, and fast taps end on the last one
  const y = await page.evaluate(() => scrollY)
  await tab('Run').tap(); await wait(500)
  check('new tab starts at the top', (await page.evaluate(() => scrollY)) === 0)
  await tab('Today').tap(); await wait(500)
  check('tab remembers its scroll', Math.abs((await page.evaluate(() => scrollY)) - y) < 3, await page.evaluate(() => scrollY))
  for (const n of ['Gym', 'Swim', 'Run', 'Body']) await tab(n).tap()
  await wait(500)
  check('fast taps land on the last tab', (await page.locator('nav [aria-current=page]').innerText()) === 'Body')

  // sheets
  const settings = page.getByRole('button', { name: /^Settings/ })
  await tab('Body').tap(); await wait(600)
  await settings.tap(); await wait(600)
  check('settings opens', await sheetOpen())
  const box = await page.locator('.sheet-panel').boundingBox()
  await drag(200, box.y + 20, 200, box.y + 320); await wait(500)
  check('pull down closes the sheet', !(await sheetOpen()))
  check('and cleans up the history', await page.evaluate(() => !history.state?.sheet))
  await settings.tap(); await wait(600)
  await drag(200, box.y + 20, 200, box.y + 60, { hold: 60 }); await wait(500)
  check('small pull springs back', (await sheetOpen()) && (await page.evaluate(() => !document.querySelector('.sheet-panel').style.transform)))
  await page.goBack(); await wait(500)
  check('back closes the sheet, not the app', !(await sheetOpen()) && (await page.locator('nav').isVisible()))
  await settings.tap(); await wait(100)
  await page.mouse.click(200, 90); await wait(60)
  await wait(600)
  check('closing while it is still opening works', !(await sheetOpen()))

  // layout
  for (const n of ['Today', 'Gym', 'Swim', 'Run', 'Body']) {
    await tab(n).tap(); await wait(500)
    const r = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth > innerWidth,
      small: [...document.querySelectorAll('main button, nav button')].filter((b) => b.getBoundingClientRect().height < 36).map((b) => b.textContent || b.ariaLabel),
      tiny: [...document.querySelectorAll('main *')].filter((e) => e.childNodes[0]?.nodeType === 3 && parseFloat(getComputedStyle(e).fontSize) < 13).length,
    }))
    check(`${n}: no sideways scroll, small buttons or tiny text`, !r.wide && !r.small.length && !r.tiny, JSON.stringify(r))
  }

  await browser.close()
  console.log(bad ? `${bad} failed` : 'all passed')
  process.exit(bad ? 1 : 0)
})()
