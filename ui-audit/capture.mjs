import { createRequire } from 'node:module'
const require = createRequire('/Users/ray/.nvm/versions/node/v24.13.0/lib/node_modules/')
const { chromium } = require('playwright')

const BASE = 'http://localhost:5173'
const OUT = '/Users/ray/Desktop/Sciflow-api/ui-audit'

const run = async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` })
  const idle = () => page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})

  await page.goto(BASE)
  await idle()
  await page.waitForTimeout(1200)
  await shot('01-home-default-theme')

  // settings modal
  await page.click('.sidebar-settings').catch((e) => console.log('settings btn fail', e.message))
  await page.waitForTimeout(600)
  await shot('02-settings-general')

  // model profiles panel (has custom selects)
  const navButtons = page.locator('.settings-nav button')
  const n = await navButtons.count()
  for (let i = 0; i < n; i++) {
    const label = (await navButtons.nth(i).innerText()).trim()
    console.log('nav', i, JSON.stringify(label))
  }
  if (n > 1) { await navButtons.nth(1).click(); await page.waitForTimeout(400); await shot('03-settings-models') }

  // open a custom select inside settings (provider select)
  const sel = page.locator('.settings-content .custom-select-trigger').first()
  if (await sel.count()) { await sel.click(); await page.waitForTimeout(400); await shot('04-settings-select-open'); await page.keyboard.press('Escape') }

  await page.keyboard.press('Escape')
  const closeBtn = page.locator('.settings-heading > button')
  if (await closeBtn.count()) await closeBtn.click()
  await page.waitForTimeout(400)

  // composer model picker (drop-up at bottom)
  const composer = page.locator('.composer-model-picker .custom-select-trigger')
  if (await composer.count()) { await composer.click(); await page.waitForTimeout(500); await shot('05-composer-model-picker'); await page.keyboard.press('Escape') }

  // document manager
  const fab = page.locator('.document-fab').first()
  if (await fab.count()) { await fab.click(); await page.waitForTimeout(700); await shot('06-document-manager') }

  // group row hover actions inside manager
  const groupRow = page.locator('.group-row').first()
  if (await groupRow.count()) { await groupRow.hover(); await page.waitForTimeout(300); await shot('07-manager-group-hover') }

  await page.keyboard.press('Escape')
  const mgrClose = page.locator('.document-manager-header .icon-button').first()
  if (await mgrClose.count()) await mgrClose.click()
  await page.waitForTimeout(400)

  // favorites drawer
  const favBtn = page.locator('.favorites-button').first()
  if (await favBtn.count()) { await favBtn.click(); await page.waitForTimeout(700); await shot('08-favorites-drawer'); await page.keyboard.press('Escape') }
  await page.waitForTimeout(300)

  // theme variants
  for (const theme of ['vercel', 'github', 'vue']) {
    await page.evaluate((t) => localStorage.setItem('sciflow-theme-v1', t), theme)
    await page.reload()
    await idle()
    await page.waitForTimeout(900)
    await shot(`09-theme-${theme}`)
  }

  // mobile viewport, default theme
  await page.evaluate(() => localStorage.setItem('sciflow-theme-v1', 'codex'))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await idle()
  await page.waitForTimeout(900)
  await shot('10-mobile-home')

  // collect computed diagnostics
  const diag = await page.evaluate(() => {
    const pick = (sel, props) => {
      const el = document.querySelector(sel)
      if (!el) return { sel, missing: true }
      const cs = getComputedStyle(el)
      const out = { sel }
      for (const p of props) out[p] = cs[p]
      return out
    }
    return {
      theme: document.documentElement.dataset.theme,
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      bodyFont: getComputedStyle(document.body).fontFamily,
      svgIcon: (() => { const s = document.querySelector('svg'); if (!s) return null; const r = s.getBoundingClientRect(); return { w: r.width, h: r.height } })(),
      eyebrow: pick('.eyebrow', ['fontSize', 'fontWeight']),
      askDisabled: pick('.ask-button', ['background', 'color']),
      composerDock: pick('.composer-dock', ['background', 'zIndex']),
      fontsLoaded: [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`),
    }
  })
  console.log(JSON.stringify(diag, null, 2))

  await browser.close()
}

run().catch((e) => { console.error(e); process.exit(1) })
