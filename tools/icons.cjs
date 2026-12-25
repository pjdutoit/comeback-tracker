// Render public/icon.svg to the PNG sizes the manifest needs.
const { chromium } = require('playwright-core')
const fs = require('fs')
const [, , svgPath, outDir] = process.argv
;(async () => {
  const svg = fs.readFileSync(svgPath, 'utf8')
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<html><body style="margin:0;background:#08090c">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
    await page.screenshot({ path: `${outDir}/icon-${size}.png` })
    await page.close()
  }
  await browser.close()
  console.log('icons done')
})()
