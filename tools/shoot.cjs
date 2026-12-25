// Screenshots every screen at iPhone 15 size, with its safe areas. GitHub API calls are served from a
// local clone of the data repo, so no key is needed.
// Usage: node tools/shoot.cjs <url> <data repo dir> <output dir> [ISO time to pretend it is]
const { chromium } = require('playwright-core')
const fs = require('fs')
const path = require('path')

const [, , url, repoDir, outDir, at] = process.argv

async function open() {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  await ctx.addInitScript(() => localStorage.setItem('comeback.config', JSON.stringify({ token: 'test', repo: 'me/comeback' })))
  await ctx.route('https://api.github.com/**', (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''))
    if (p === 'data/food') return route.fulfill({ json: fs.readdirSync(path.join(repoDir, p)).map((name) => ({ name })) })
    const f = path.join(repoDir, p)
    return fs.existsSync(f) ? route.fulfill({ body: fs.readFileSync(f, 'utf8') }) : route.fulfill({ status: 404, body: '{}' })
  })
  const page = await ctx.newPage()
  if (at) await page.clock.setFixedTime(new Date(at))
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } }).catch(() => console.log('no safe-area emulation'))
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
  await page.goto(url)
  return { browser, page, cdp }
}

module.exports = { open }
if (require.main === module) (async () => {
  const { browser, page } = await open()
  const shot = (name, fullPage = true) => page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage })
  const tab = async (name) => { await page.locator('nav').getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(900) }
  await page.waitForTimeout(2500)
  const best = page.getByRole('button', { name: 'Keep going' })
  if (await best.isVisible()) { await shot('New-best', false); await best.click() }
  await page.waitForTimeout(500)
  await shot('Today-top', false)
  for (const name of ['Today', 'Gym', 'Swim', 'Run', 'Body']) { await tab(name); await shot(name) }
  await tab('Gym')
  for (const v of ['Muscles', 'Lifts', 'Log']) { await page.getByRole('button', { name: v, exact: true }).click(); await page.waitForTimeout(500); await shot(`Gym-${v}`) }
  const sheet = async (name) => { await page.waitForTimeout(700); await shot(`Sheet-${name}`, false); await page.getByRole('button', { name: 'Close' }).click(); await page.waitForTimeout(500) }
  await tab('Swim'); await page.getByRole('button', { name: /^50 free/ }).click(); await sheet('event')
  await tab('Body'); await page.getByRole('button', { name: 'Open recap' }).click(); await sheet('recap')
  await page.getByRole('button', { name: /^Settings/ }).click(); await sheet('settings')
  await browser.close()
  console.log('done')
})()
