// Draws the icon (a C made of lane-rope floats) and renders the PNG sizes the manifest needs.
// Usage: node tools/icons.cjs public
const { chromium } = require('playwright-core')
const fs = require('fs')
const [, , outDir] = process.argv

const N = 13
const floats = Array.from({ length: N }, (_, i) => {
  const deg = -48 - (i * 264) / (N - 1)
  const fill = i >= N - 3 ? '#ff4b33' : '#f4f8f6'
  return `  <rect x="228" y="70" width="56" height="60" rx="17" fill="${fill}" transform="rotate(${(deg + 90).toFixed(1)} 256 256)"/>`
}).join('\n')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0b4a63"/>
${floats}
</svg>
`
;(async () => {
  fs.writeFileSync(`${outDir}/icon.svg`, svg)
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}</body></html>`)
    await page.screenshot({ path: `${outDir}/icon-${size}.png` })
    await page.close()
  }
  await browser.close()
  console.log('icons done')
})()
