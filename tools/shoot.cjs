// Screenshot each tab at phone size. GitHub API calls are served from the local comeback clone,
// plus a fake meal day for today (only in this harness, never committed).
const { chromium } = require('playwright-core')
const fs = require('fs')
const path = require('path')

const [, , url, repoDir, outDir, withMeals] = process.argv
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(new Date())
const fakeDay = {
  date: today,
  meals: [
    { time: '07:30', name: 'Breakfast', items: 'Oats 80 g, banana, 3 eggs, Greek yoghurt 200 g', kcal: 820, protein: 52, carbs: 98, fat: 22, estimate: true },
    { time: '13:00', name: 'Lunch', items: 'Chicken breast 200 g, rice 250 g cooked, veg', kcal: 690, protein: 58, carbs: 82, fat: 9 },
    { time: '16:30', name: 'Pre-gym', items: 'Protein shake + apple', kcal: 230, protein: 26, carbs: 24, fat: 2 },
  ],
  water: 5,
  creatine: true,
}

;(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  await ctx.addInitScript(() => {
    localStorage.setItem('comeback.config', JSON.stringify({ token: 'test', repo: 'me/comeback' }))
  })
  await ctx.route('https://api.github.com/**', async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''))
    if (p === 'data/food') {
      const names = fs.readdirSync(path.join(repoDir, 'data/food'))
      if (withMeals) names.push(`${today}.json`)
      return route.fulfill({ json: names.map((name) => ({ name })) })
    }
    if (withMeals && p === `data/food/${today}.json`) return route.fulfill({ body: JSON.stringify(fakeDay) })
    const f = path.join(repoDir, p)
    if (fs.existsSync(f)) return route.fulfill({ body: fs.readFileSync(f, 'utf8') })
    return route.fulfill({ status: 404, body: '{}' })
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
  await page.goto(url)
  for (const tab of ['Fuel', 'Gym', 'Swim', 'Run', 'Progress']) {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: path.join(outDir, `${tab}.png`), fullPage: true })
  }
  await browser.close()
  console.log('done')
})()
