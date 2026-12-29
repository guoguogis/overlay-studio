import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const source = process.argv[3];
if (!source) {
  console.error('用法: node scripts/verify-card-drag.mjs <编辑台地址> <编排 JSON 路径>');
  process.exit(1);
}
const sourceDoc = JSON.parse(fs.readFileSync(source, 'utf8'));
const examples = [...new Map(sourceDoc.cards.map(card => [
  `${card.kind}:${card.params?.variant ?? 'default'}`,
  card,
])).values()];
const browser = await puppeteer.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => {
    errors.push(`Unexpected dialog: ${dialog.message()}`);
    await dialog.dismiss();
  });

  const license = (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : '');
  let hash = 5381;
  for (let i = 0; i < license.length; i++) hash = ((hash << 5) + hash + license.charCodeAt(i)) | 0;
  await page.evaluateOnNewDocument(accepted => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));

  const results = [];
  for (const example of examples) {
    console.log(`Testing drag: ${example.kind}:${example.params?.variant ?? 'default'}`);
    const card = {
      ...example,
      id: `drag-${example.kind}-${example.params?.variant ?? 'default'}`,
      start: 0,
      end: 10,
      seg: undefined,
      params: { ...example.params, offsetX: 0, offsetY: 0 },
    };
    await page.goto(base, { waitUntil: 'networkidle0' });
    await page.evaluate(overlay => {
      localStorage.setItem('overlayStudioAutosave', JSON.stringify({ overlay }));
    }, { ...sourceDoc, cards: [card] });
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('.stage');
    await page.evaluate(() => {
      const tab = [...document.querySelectorAll('.tb-tab')].find(element => element.textContent === '编辑台');
      if (tab) tab.click();
    });
    await page.waitForFunction(kind => {
      const saved = JSON.parse(localStorage.getItem('overlayStudioAutosave') || '{}');
      return saved.overlay?.cards?.[0]?.kind === kind;
    }, {}, example.kind);

    const selector = '.stage [data-card-shell] .hud, .stage [data-card-shell] .slot > *';
    await page.waitForSelector(selector, { visible: true, timeout: 5000 });
    const before = await page.$eval(selector, element => {
      const r = element.getBoundingClientRect();
      const candidates = [
        [r.left + r.width / 2, r.top + r.height / 2],
        [r.left + Math.min(24, r.width / 4), r.top + Math.min(24, r.height / 4)],
        [r.right - Math.min(24, r.width / 4), r.bottom - Math.min(24, r.height / 4)],
      ];
      const point = candidates.find(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        return hit && (element === hit || element.contains(hit));
      });
      if (!point) return { draggable: false, left: r.left, top: r.top, width: r.width, height: r.height };
      return { draggable: true, x: point[0], y: point[1], left: r.left, top: r.top, width: r.width, height: r.height };
    });
    assert(before.draggable, `${example.kind}: rendered card has no mouse-hit area`);
    assert(before.width > 0 && before.height > 0, `${example.kind}: rendered card has empty bounds`);

    await page.mouse.move(before.x, before.y);
    await page.mouse.down();
    await page.mouse.move(before.x + 90, before.y + 55, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction(kind => {
      const saved = JSON.parse(localStorage.getItem('overlayStudioAutosave') || '{}');
      const moved = saved.overlay?.cards?.find(card => card.kind === kind);
      return Math.abs(Number(moved?.params?.offsetX) || 0) > 1 && Math.abs(Number(moved?.params?.offsetY) || 0) > 1;
    }, {}, example.kind);

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards[0]);
    const after = await page.$eval(selector, element => {
      const r = element.getBoundingClientRect();
      return { left: r.left, top: r.top };
    });
    assert(after.left > before.left + 50, `${example.kind}: horizontal visual position did not move`);
    assert(after.top > before.top + 25, `${example.kind}: vertical visual position did not move`);
    if (!await page.$('[data-control="offsetX"] input')) {
      await page.evaluate(() => [...document.querySelectorAll('.pp-sec-head')]
        .find(element => element.textContent?.includes('落位与大小'))?.click());
    }
    assert(Math.abs(await page.$eval('[data-control="offsetX"] input', input => Number(input.value)) - saved.params.offsetX) <= 5);
    assert(Math.abs(await page.$eval('[data-control="offsetY"] input', input => Number(input.value)) - saved.params.offsetY) <= 5);
    results.push({ kind: example.kind, variant: example.params?.variant, offsetX: saved.params.offsetX, offsetY: saved.params.offsetY });
  }

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, source, tested: results.length, results }, null, 2));
} finally {
  await browser.close();
}
