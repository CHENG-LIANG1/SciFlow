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
  await page.waitForTimeout(1000)

  // real document manager via header button
  await page.getByText('Manage documents').first().click()
  await page.waitForTimeout(800)
  await shot('11-document-manager')

  // hover first document row preview action -> floating tooltip
  const row = page.locator('.manager-document-row').first()
  if (await row.count()) {
    await row.hover()
    await page.waitForTimeout(300)
    const eye = row.locator('.row-action').first()
    if (await eye.count()) { await eye.hover(); await page.waitForTimeout(500) }
    await shot('12-manager-row-tooltip')
  }

  // open group select (native select) visual + filter tabs already visible
  await page.keyboard.press('Escape')
  const mgrClose = page.locator('.document-manager-header .icon-button').first()
  if (await mgrClose.count()) await mgrClose.click()
  await page.waitForTimeout(400)

  // inject a realistic conversation to expose answer-panel cascade in dark theme
  await page.evaluate(() => {
    const canvas = document.querySelector('.research-canvas')
    canvas.classList.add('has-conversation')
    const thread = document.createElement('div')
    thread.className = 'conversation-thread'
    thread.innerHTML = `
      <div class="user-message"><div><p>请总结两篇论文在方法上的主要差异。</p></div><span class="user-avatar">U</span></div>
      <article class="answer-panel">
        <header class="answer-heading"><span><svg><path d="M4 4h16v16H4z"/></svg></span>
          <div><small>ANSWER · 2 SOURCES</small><h2>基于 2 篇文档的回答</h2></div>
        </header>
        <details class="reasoning-trace" open>
          <summary><span class="reasoning-summary-icon"><svg><path d="M4 4h16v16H4z"/></svg></span><span><strong>检索与推理过程</strong><small>检索 → 重排 → 生成</small></span><em>3 步</em><svg><path d="M6 9l6 6 6-6"/></svg></summary>
          <div class="reasoning-body"><ol><li><i><svg><path d="M4 4h16v16H4z"/></svg></i><div><strong>检索相关片段</strong><p>从 2 篇文档中召回 12 个候选段落</p></div></li></ol></div>
        </details>
        <div class="answer-text markdown-content">
          <h2>方法差异</h2>
          <p>第一篇采用<strong>稠密检索</strong>，第二篇使用稀疏检索。<code>top_k=8</code> 是关键参数。</p>
          <blockquote><p>“我们在所有基准上都观察到一致的提升。”</p></blockquote>
          <table><thead><tr><th>方法</th><th>召回率</th></tr></thead><tbody><tr><td>Dense</td><td>0.81</td></tr><tr><td>Sparse</td><td>0.74</td></tr></tbody></table>
        </div>
        <div class="sources"><span>来源</span><button class="source-chip"><svg><path d="M4 4h16v16H4z"/></svg>2312.07559v2.pdf · 第 3 页</button></div>
      </article>
      <div class="notice notice-error">生成回答时出错：上游模型超时，请重试。</div>`
    canvas.appendChild(thread)
    thread.scrollIntoView()
  })
  await page.waitForTimeout(600)
  await shot('13-injected-answer-dark')

  await browser.close()
}

run().catch((e) => { console.error(e); process.exit(1) })
