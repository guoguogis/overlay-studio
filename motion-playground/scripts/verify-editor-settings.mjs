import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

// Run against an isolated dev server: node scripts/verify-editor-settings.mjs http://127.0.0.1:5177
const url = process.argv[2] || 'http://127.0.0.1:5177';
const browser = await puppeteer.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', async (dialog) => { errors.push(dialog.message()); await dialog.dismiss(); });
  const license = (fs.existsSync(new URL('../public/LICENSE.txt', import.meta.url)) ? fs.readFileSync(new URL('../public/LICENSE.txt', import.meta.url), 'utf8') : '');
  let hash = 5381;
  for (let i = 0; i < license.length; i++) hash = ((hash << 5) + hash + license.charCodeAt(i)) | 0;
  const fixture = {
    version: 1,
    cards: [
      { id: 'test-text', kind: 'checklist', start: 351.8, end: 360, params: { title: '测试清单', items: '先调查|再执行|最后复盘', position: 'left', offsetX: 15 } },
      { id: 'test-board', kind: 'info-board', start: 400, end: 3270.1, params: { rows: 'head|测试信息板', times: '0' } },
    ],
  };
  await page.evaluateOnNewDocument((accepted, overlay) => {
    // Test browser has its own temporary profile; never touches the user's draft.
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
    localStorage.setItem('overlayStudioAutosave', JSON.stringify({ overlay }));
  }, String(hash >>> 0), fixture);
  await page.goto(url, { waitUntil: 'networkidle0' });
  const swap = '.panel-right select.kind-select';
  await page.waitForSelector(swap);
  const options = await page.$eval(swap, (s) => [...s.options].map((o) => o.value));
  assert.ok(options.includes('karaoke-line'));
  for (const incompatible of ['info-board', 'chapter-bar', 'caption-track', 'frost-screen', 'proof-shot']) {
    assert.ok(!options.includes(incompatible), incompatible);
  }
  // Searching by a whole group name must not bypass compatibility filtering.
  const search = '.panel-right input[type="search"]';
  await page.type(search, '常驻层');
  assert.deepEqual(await page.$eval(swap, (s) => [...s.options].map((o) => o.value)), ['checklist']);
  await page.$eval(search, (s) => { s.focus(); s.select(); });
  await page.keyboard.press('Backspace');
  // Playback head is at zero, well outside this selected card's interval.
  await page.select(swap, 'karaoke-line');
  await page.waitForSelector('.stage .kl.is-in');
  assert.equal(await page.$eval('.tb-seconds', (e) => e.textContent), '351.8 秒 / 3270.1 秒');
  assert.match(await page.$eval('.tb-cell--time .tb-v', (e) => e.textContent), /5:51.8.*54:30.1/);
  assert.match(await page.$eval('.stage .kl', (e) => e.textContent), /先调查再执行最后复盘/);
  assert.equal(await page.$eval('.stage .kl', (e) => e.classList.contains('hud-anchor--bottom')), true);
  assert.deepEqual(await page.$$eval('.time-fields input', (es) => es.map((e) => e.value)), ['351.8', '360']);
  await page.click('.tb-brand');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyZ');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.querySelector('.panel-right select.kind-select')?.value === 'checklist');
  await page.select(swap, 'step-timeline');
  await page.waitForSelector('.stage .st.is-in');

  await page.click('.tb-gear');
  await page.waitForSelector('.tb-prefs-pop');
  const contrast = await page.evaluate(async () => {
    const { FORMS, PALETTES } = await import('/src/components/TopBar.tsx');
    const luminance = (color) => {
      const rgb = color.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
        const n = v / 255;
        return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      });
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    let min = Infinity;
    for (const form of FORMS) for (const palette of PALETTES) {
      document.documentElement.dataset.form = form.id;
      document.documentElement.dataset.palette = palette.id;
      for (const el of document.querySelectorAll('.tb-prefs-pop select, .tb-prefs-pop option')) {
        const style = getComputedStyle(el);
        const a = luminance(style.color), b = luminance(style.backgroundColor);
        min = Math.min(min, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
    }
    document.documentElement.dataset.form = '';
    document.documentElement.dataset.palette = '';
    return { combinations: FORMS.length * PALETTES.length, min };
  });
  assert.ok(contrast.min >= 4.5, `minimum dropdown contrast ${contrast.min}`);
  const timeFits = await page.$eval('.tb-cell--time', (el) => {
    const time = el.getBoundingClientRect();
    const bar = el.closest('.topbar').getBoundingClientRect();
    return time.top >= bar.top && time.bottom <= bar.bottom && getComputedStyle(el).visibility !== 'hidden';
  });
  assert.equal(timeFits, true, 'both time units fit inside the toolbar');
  if (process.env.SCREENSHOT_PATH) await page.screenshot({ path: process.env.SCREENSHOT_PATH });
  await page.click('.tb-gear');
  // Existing structured cards with no converter remain selected and explain why replacement is unavailable.
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.fx-item')];
    const board = cards.find((e) => e.textContent.includes('InfoBoard'));
    if (!board) throw new Error('InfoBoard sidebar item not found');
    board.click();
  });
  await page.waitForFunction(() => document.querySelector('.panel-right select.kind-select')?.value === 'info-board');
  assert.equal(await page.$eval(swap, (e) => e.disabled), true);
  assert.deepEqual(await page.$eval(swap, (s) => [...s.options].map((o) => o.value)), ['info-board']);
  assert.match(await page.$eval('.panel-right', (e) => e.textContent), /暂无可直接替换/);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, compatibleOptions: options.length, ...contrast }, null, 2));
} finally {
  await browser.close();
}
