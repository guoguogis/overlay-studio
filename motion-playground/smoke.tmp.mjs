/** 线上冒烟 2：卡选中是否生效、键盘让位是否正常（库模式 Shadow DOM） */
import puppeteer from 'puppeteer'

const BASE = 'https://www.novicestown.com/juwei'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 120000, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 1500, height: 950 })

const q = (sel) => page.evaluate((s) => {
  const find = (root) => {
    const hit = root.querySelector(s)
    if (hit) return hit
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) { const i = find(el.shadowRoot); if (i) return i }
    }
    return null
  }
  const el = find(document)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}, sel)

const pickInfo = () => page.evaluate(() => {
  const find = (root, s) => {
    const hit = root.querySelector(s)
    if (hit) return hit
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) { const i = find(el.shadowRoot, s); if (i) return i }
    }
    return null
  }
  const card = find(document, '.tlb-card')
  const right = find(document, '.panel-right')
  const play = find(document, 'button[aria-keyshortcuts="Space"]')
  return {
    cardClass: card ? card.className : null,
    rightTitle: right ? (right.querySelector('.panel-title') || {}).textContent : null,
    play: play ? play.textContent.trim() : null,
  }
})

async function waitFor(sel, timeout = 45_000) {
  const end = Date.now() + timeout
  while (Date.now() < end) { const b = await q(sel); if (b) return b; await sleep(400) }
  return null
}

await page.goto(`${BASE}/tools/overlay`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
await sleep(2500)
if (await page.$('input[type="password"]')) {
  const inputs = await page.$$('input')
  await inputs[0].click({ clickCount: 3 }); await inputs[0].type('guoguogis', { delay: 10 })
  await inputs[1].click({ clickCount: 3 }); await inputs[1].type('guoguogis', { delay: 10 })
  await page.keyboard.press('Enter')
  await sleep(4000)
  if (!/tools\/overlay/.test(page.url())) {
    await page.goto(`${BASE}/tools/overlay`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await sleep(2500)
  }
}
const card = await waitFor('article.ovl-project')
await page.mouse.click(card.x, card.y)
await sleep(5000)

// 1) 点时间线卡片 → 选中态与右侧参数面板
const tlb = await waitFor('.tlb-card')
console.log('BEFORE_PICK=', JSON.stringify(await pickInfo()))
if (tlb) { await page.mouse.click(tlb.x, tlb.y); await sleep(800) }
console.log('AFTER_PICK=', JSON.stringify(await pickInfo()))

// 2) 键盘让位：打开导出弹窗，在文件夹输入框里敲空格，看播放按钮会不会被顺带触发
await page.keyboard.press('Escape')
await sleep(300)
const exp = await waitFor('.tb-btn--primary')
await page.mouse.click(exp.x, exp.y)
await sleep(900)
const input = await page.evaluate(() => {
  const find = (root, s) => {
    const hit = root.querySelector(s)
    if (hit) return hit
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) { const i = find(el.shadowRoot, s); if (i) return i }
    }
    return null
  }
  const el = find(document, 'dialog.tb-export-pop[open] input.tb-export-folder-input, dialog.tb-export-pop[open] input[type="text"]')
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
})
console.log('SPACE_INPUT_FOUND=', !!input)
if (input) {
  await page.mouse.click(input.x, input.y)
  await page.keyboard.type('abc def', { delay: 40 })
  await sleep(900)
}
console.log('AFTER_TYPING=', JSON.stringify(await pickInfo()))
await browser.close()
