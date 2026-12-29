import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const browser = await puppeteer.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1800, height: 1200 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });

  let hash = 5381;
  for (const char of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : ''))
    hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  await page.evaluateOnNewDocument(accepted => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));

  const doc = {
    version: 1,
    cards: [{ id: 'ratio-test', kind: 'screen-demo', start: 0, end: 5, params: { showRing: true } }],
  };
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.stage');
  const seed = await page.evaluateOnNewDocument(overlay => localStorage.setItem('overlayStudioAutosave', JSON.stringify({ overlay })), doc);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.removeScriptToEvaluateOnNewDocument(seed.identifier);

  await page.waitForSelector('button[title="偏好设置(全局)"]');
  await page.click('button[title="偏好设置(全局)"]');
  const ratioSelect = await page.waitForSelector('select[title="画幅会保存进编排，并同步用于导出"]');
  assert(await ratioSelect.evaluate(el => [...el.options].some(option => option.value === '4:3')),
    '4:3 option is missing');
  await ratioSelect.select('4:3');
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('overlayStudioAutosave') || '{}');
    return saved.overlay?.ratio === '4:3';
  });

  const inspectStage = async () => {
    await page.waitForSelector('.stage');
    return page.$eval('.stage', stage => {
      const css = getComputedStyle(stage);
      return {
        ratio: stage.dataset.ratio,
        width: parseFloat(css.width),
        height: parseFloat(css.height),
        tokenW: css.getPropertyValue('--stage-w').trim(),
        tokenH: css.getPropertyValue('--stage-h').trim(),
      };
    });
  };
  assert.deepEqual(await inspectStage(), {
    ratio: '4:3', width: 1440, height: 1080, tokenW: '1440px', tokenH: '1080px',
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.stage[data-ratio="4:3"]');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.ratio), '4:3');

  const exportDoc = { ...doc, ratio: '4:3' };
  const timelineQuery = new URLSearchParams({ export: '1', mode: 'timeline', doc: JSON.stringify(exportDoc) });
  await page.goto(`${base}/?${timelineQuery}`, { waitUntil: 'domcontentloaded' });
  assert.deepEqual(await inspectStage(), {
    ratio: '4:3', width: 1440, height: 1080, tokenW: '1440px', tokenH: '1080px',
  });

  const singleQuery = new URLSearchParams({ export: '1', ratio: '4:3', effect: 'screen-demo', p: '{}' });
  await page.goto(`${base}/?${singleQuery}`, { waitUntil: 'domcontentloaded' });
  assert.deepEqual(await inspectStage(), {
    ratio: '4:3', width: 1440, height: 1080, tokenW: '1440px', tokenH: '1080px',
  });

  assert.deepEqual(errors, []);
  console.log('PASS 4:3 option, persistence, 1440x1080 preview, timeline export and single export');
} finally {
  await browser.close();
}
