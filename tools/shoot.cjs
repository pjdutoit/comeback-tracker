// Screenshots every screen at iPhone 15 size, with its safe areas. GitHub API calls are served from a
// local clone of the data repo, so no key is needed.
// Saving works too, but only in memory: the clone is never changed. With STRAVA=<file.json> ({ list, detail, streams }
// in the shape of Strava's API) the app is also connected to a fake Strava.
// Usage: node tools/shoot.cjs <url> <data repo dir> <output dir> [ISO time to pretend it is]
const { chromium } = require('playwright-core')
const fs = require('fs')
const path = require('path')

const [, , url, repoDir, outDir, at] = process.argv

/** A stand-in for the GitHub API that remembers what was saved. `mode` can be set to 'readonly', 'offline' or 'race'. */
function fakeGitHub() {
  const files = {}
  const gh = { files, commits: [], mode: null, head: 'c0', trees: {} }
  gh.read = (p) => files[p] ?? (fs.existsSync(path.join(repoDir, p)) ? fs.readFileSync(path.join(repoDir, p), 'utf8') : null)
  gh.handle = (route) => {
    const req = route.request()
    const p = decodeURIComponent(new URL(req.url()).pathname).replace(/^\/repos\/[^/]+\/[^/]+/, '')
    const body = req.postDataJSON?.()
    if (gh.mode === 'offline') return route.abort()
    if (req.method() !== 'GET' && gh.mode === 'readonly') return route.fulfill({ status: 403, json: { message: 'Resource not accessible by personal access token' } })
    if (p === '') return route.fulfill({ json: { default_branch: 'main' } })
    if (p === '/git/trees') { const sha = `t${Object.keys(gh.trees).length + 1}`; gh.trees[sha] = body.tree; return route.fulfill({ status: 201, json: { sha } }) }
    if (p === '/git/commits') { gh.next = { sha: `c${gh.commits.length + 1}${Math.random()}`, ...body }; return route.fulfill({ status: 201, json: gh.next }) }
    if (p.startsWith('/git/commits/')) return route.fulfill({ json: { tree: { sha: 't0' } } })
    if (p.startsWith('/git/ref/')) return route.fulfill({ json: { object: { sha: gh.head } } })
    if (p.startsWith('/git/refs/')) {
      if (gh.mode === 'race') { gh.mode = null; gh.head = 'someone-else'; return route.fulfill({ status: 422, json: {} }) }
      if (gh.next.parents[0] !== gh.head) return route.fulfill({ status: 422, json: {} })
      for (const t of gh.trees[gh.next.tree]) files[t.path] = t.content
      gh.commits.push(gh.next); gh.head = gh.next.sha
      return route.fulfill({ json: {} })
    }
    const file = p.replace(/^\/contents\//, '')
    if (file === 'data/food') return route.fulfill({ json: fs.readdirSync(path.join(repoDir, file)).map((name) => ({ name })) })
    const text = gh.read(file)
    return text == null ? route.fulfill({ status: 404, body: '{}' }) : route.fulfill({ body: text })
  }
  return gh
}

async function open({ strava = !!process.env.STRAVA } = {}) {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  await ctx.addInitScript(() => localStorage.setItem('comeback.config', JSON.stringify({ token: 'test', repo: 'me/comeback' })))
  const gh = fakeGitHub()
  await ctx.route('https://api.github.com/**', gh.handle)
  const st = process.env.STRAVA && JSON.parse(fs.readFileSync(process.env.STRAVA, 'utf8'))
  if (strava) await ctx.addInitScript(() => localStorage.setItem('comeback.strava', JSON.stringify({ clientId: '1', clientSecret: 'x', refresh: 'r', access: 'a', expires: 4e9 })))
  await ctx.route('https://www.strava.com/**', (route) => {
    const p = new URL(route.request().url()).pathname.replace('/api/v3', '')
    const id = p.match(/^\/activities\/(\d+)/)?.[1]
    if (!st) return route.abort()
    if (p === '/oauth/token') return route.fulfill({ json: { access_token: 'a', refresh_token: 'r', expires_at: 4e9 } })
    return route.fulfill({ json: id ? (p.endsWith('/streams') ? st.streams : st.detail)[id] : st.list })
  })
  const page = await ctx.newPage()
  if (at) await page.clock.setFixedTime(new Date(at))
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } }).catch(() => console.log('no safe-area emulation'))
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
  await page.goto(url)
  return { browser, page, cdp, ctx, gh, st }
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
  await tab('Run'); await page.getByRole('button', { name: 'Progress', exact: true }).click(); await page.waitForTimeout(500); await shot('Run-Progress')
  await tab('Swim'); await page.getByRole('button', { name: /^50 free/ }).click(); await sheet('event')
  await page.getByRole('button', { name: /(program|'s swim)$/ }).click(); await sheet('program')
  for (const k of ['Gym', 'Swim', 'Run']) { await tab(k); await page.locator('main').getByRole('button', { name: /^(Log |Rate|Save|Effort)/ }).first().click(); await sheet(`log-${k}`) }
  await tab('Body'); await page.getByRole('button', { name: 'Open recap' }).click(); await sheet('recap')
  await page.getByRole('button', { name: /^Settings/ }).click(); await sheet('settings')
  await browser.close()
  console.log('done')
})()
