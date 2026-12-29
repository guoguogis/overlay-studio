import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const browser = await puppeteer.launch({ headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const license = (fs.existsSync(new URL('../public/LICENSE.txt', import.meta.url)) ? fs.readFileSync(new URL('../public/LICENSE.txt', import.meta.url), 'utf8') : '');
  let hash = 5381;
  for (let i = 0; i < license.length; i++) hash = ((hash << 5) + hash + license.charCodeAt(i)) | 0;
  await page.evaluateOnNewDocument((accepted) => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));
  await page.goto(base, { waitUntil: 'networkidle0' });
  const fixture = { version: 1, cards: [{ id: 'swap-test', kind: 'checklist', start: 30, end: 45,
    seg: 'original-group', params: { title: '原始标题', items: '第一项,含说明|第二项|第三项',
      position: 'right', offsetX: -1300, offsetY: 400, scale: 2.4, checked: 1 },
  }] };
  await page.evaluate((overlay) => localStorage.setItem('overlayStudioAutosave', JSON.stringify({ overlay })), fixture);
  await page.reload({ waitUntil: 'networkidle0' });
  const swap = '.panel-right select.kind-select';
  await page.waitForSelector(swap);
  const targets = await page.$eval(swap, (el) => [...el.options].map((o) => o.value));
  assert.equal(await page.$eval('.kind-swap-center input', (el) => el.checked), true);
  await pause(900);
  const savedCard = () => page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards[0]);
  const original = await savedCard();
  await page.type('.panel-right input[type="search"]', 'Karaoke');
  await page.select(swap, 'karaoke-line');
  await pause(950);
  assert.equal(await page.$eval('.panel-right input[type="search"]', (el) => el.value), '');
  let card = await savedCard();
  assert.equal(card.params.centerOnStage, true);
  assert.equal(card.params.offsetX, 0);
  assert.equal(card.params.offsetY, 0);
  assert.equal(card.params.scale, 1);
  assert.equal(card.seg, undefined);
  await page.click('.kind-swap-restore');
  await pause(950);
  card = await savedCard();
  assert.equal(card.kind, original.kind);
  assert.deepEqual(card.params, original.params);
  assert.equal(card.seg, original.seg);
  // Off means retaining the original geometry, and the setting survives reload.
  await page.click('.kind-swap-center input');
  await page.select(swap, 'step-timeline');
  await pause(950);
  card = await savedCard();
  assert.equal(card.params.offsetX, -1300);
  assert.equal(card.params.scale, 2.4);
  await page.reload({ waitUntil: 'networkidle0' });
  assert.equal(await page.$eval('.kind-swap-center input', (el) => el.checked), false);
  await page.click('.kind-swap-restore');
  await pause(950);
  assert.deepEqual((await savedCard()).params, original.params);
  await page.click('.kind-swap-center input');

  let visualChecks = 0;
  for (const ratio of ['h', 'v']) {
    if (ratio === 'v') {
      await page.evaluate(() => {
        const el = [...document.querySelectorAll('.panel-left select')].find((s) => [...s.options].some((o) => o.value === 'v'));
        el.value = 'v'; el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    for (const kind of targets) {
      if (await page.$eval(swap, (el) => el.value) === kind) continue;
      await page.select(swap, kind);
      await pause(850);
      const box = await page.evaluate(() => {
        const stage = document.querySelector('.stage');
        const root = stage.querySelector('[data-card-centered="1"] .hud');
        if (!root) return null;
        const s = stage.getBoundingClientRect(), r = root.getBoundingClientRect();
        return { centeredAnchor: root.classList.contains('hud-anchor'),
          dx: (r.left + r.right - s.left - s.right) / 2,
          dy: (r.top + r.bottom - s.top - s.bottom) / 2,
          width: r.width, height: r.height, text: root.textContent.trim(),
          intersects: r.right > s.left && r.left < s.right && r.bottom > s.top && r.top < s.bottom,
        };
      });
      assert.ok(box && box.intersects && box.width > 0 && box.height > 0 && box.text, `${ratio}/${kind}: ${JSON.stringify(box)}`);
      if (box.centeredAnchor) {
        assert.ok(Math.abs(box.dx) < 2 && Math.abs(box.dy) < 2, `${ratio}/${kind} not centered: ${JSON.stringify(box)}`);
      }
      visualChecks++;
    }
    console.log(`Verified ${ratio}: ${targets.length} swap types`);
  }
  // The same marker/centering rule must reach the actual export renderer.
  await page.select(swap, 'checklist');
  await pause(950);
  const doc = await page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay);
  const out = await browser.newPage();
  await out.setViewport({ width: 1080, height: 1920 });
  await out.goto(`${base}/?export=1&mode=timeline&doc=${encodeURIComponent(JSON.stringify(doc))}`, { waitUntil: 'networkidle0' });
  await out.waitForFunction(() => typeof window.__setExportT === 'function');
  await out.evaluate(() => window.__setExportT(30));
  await out.waitForSelector('[data-card-centered="1"] .hud-anchor');
  await pause(500);
  const centeredExport = await out.$eval('.stage', (stage) => {
    const s = stage.getBoundingClientRect(), r = stage.querySelector('[data-card-centered="1"] .hud-anchor').getBoundingClientRect();
    return Math.abs(r.left + r.right - s.left - s.right) < 4 && Math.abs(r.top + r.bottom - s.top - s.bottom) < 4;
  });
  assert.equal(centeredExport, true);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, visualChecks, restoreAfterReload: true, exportCentered: true }));
} finally {
  await browser.close();
}
