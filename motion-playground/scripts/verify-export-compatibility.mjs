import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { exportBrowserOptions, exportBrowserDiagnostics } from './export-browser.mjs';

// Run against an isolated dev server. API interception avoids files and real exports.
// Use the same requested mode for launch and diagnostics, including on Windows.
const browser = await puppeteer.launch({ ...exportBrowserOptions(process.platform, true),
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const errors = [], jobs = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.dismiss());
  const licenseFile = new URL('../public/LICENSE.txt', import.meta.url);
  const license = fs.existsSync(licenseFile) ? fs.readFileSync(licenseFile, 'utf8') : '';
  let hash = 5381;
  for (const char of license) hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  await page.evaluateOnNewDocument((accepted) => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
    if (!localStorage.getItem('overlayStudioAutosave')) localStorage.setItem('overlayStudioAutosave', JSON.stringify({
      overlay: { version: 1, cards: [{ id: 'compat-test', kind: 'checklist', start: 0, end: 3,
        params: { title: '兼容模式测试', items: '文字|透明度|动画' } }] },
    }));
  }, String(hash >>> 0));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname;
    const respond = value => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(value) });
    if (pathname === '/api/export-folder') return respond({ ok: true, dir: '/isolated-test-output' });
    if (pathname === '/api/review-log') return respond({ ok: true });
    if (pathname === '/api/export') {
      jobs.push(JSON.parse(request.postData()));
      return respond({ ok: true, mov: '/isolated-test-output/test.mov' });
    }
    return request.continue();
  });
  const url = process.argv[2] || 'http://127.0.0.1:5177';
  const checkbox = 'input[aria-label="兼容模式"]';
  const open = async () => {
    await page.waitForSelector('.tb-export > button:not(:disabled)');
    await page.click('.tb-export > button');
    await page.click('.tb-export-submenu > summary');
    await page.waitForSelector(checkbox, { visible: true });
  };
  const submit = async () => {
    const count = jobs.length;
    await page.click('.tb-export-confirm');
    await page.waitForSelector('.project-modal button');
    await page.evaluate(() => [...document.querySelectorAll('.project-modal button')].find(e => e.textContent === '保存到此位置').click());
    await page.waitForSelector('.export-result');
    assert.equal(jobs.length, count + 1);
  };
  await page.goto(url, { waitUntil: 'networkidle0' });
  await open();
  assert.equal(await page.$eval(checkbox, el => el.checked), false);
  await page.click(checkbox);
  await page.reload({ waitUntil: 'networkidle0' });
  await open();
  assert.equal(await page.$eval(checkbox, el => el.checked), true, 'saved across reload');
  assert.match(await page.$eval('.export-options', el => el.textContent), /仅 Windows 导出生效/);
  if (process.env.SCREENSHOT_PATH) await page.screenshot({ path: process.env.SCREENSHOT_PATH });
  await submit();
  assert.equal(jobs.at(-1).compatibilityMode, true);
  assert.equal(jobs.at(-1).mode, 'timeline');
  assert.equal(Object.hasOwn(jobs.at(-1).doc, 'compatibilityMode'), false);
  // Library export shares the setting, and turning it off restores false in the job.
  await page.evaluate(() => [...document.querySelectorAll('button')].find(e => e.textContent.trim() === '效果库').click());
  await open();
  await page.click(checkbox);
  await submit();
  assert.equal(jobs.at(-1).doc.cards.length, 1);
  assert.equal(jobs.at(-1).doc.cards[0].id, 'single');
  assert.equal(jobs.at(-1).compatibilityMode, false);
  await page.reload({ waitUntil: 'networkidle0' });
  await open();
  assert.equal(await page.$eval(checkbox, el => el.checked), false);
  // Narrow viewport and alternate theme: checkbox remains usable within the popover.
  await page.click('.tb-export > button');
  await page.setViewport({ width: 390, height: 844 });
  await open();
  await page.evaluate(() => { document.documentElement.dataset.form = 'ios'; document.documentElement.dataset.palette = 'light'; });
  await page.$eval(checkbox, el => el.scrollIntoView({ block: 'center' }));
  const rect = await page.$eval(checkbox, el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
  assert.ok(rect.left >= 0 && rect.right <= 390 && rect.top >= 0 && rect.bottom <= 844, JSON.stringify(rect));
  if (process.env.SCREENSHOT_PATH) await page.screenshot({ path: process.env.SCREENSHOT_PATH.replace(/\.png$/, '-narrow.png') });
  assert.deepEqual(errors, []);
  const renderer = await exportBrowserDiagnostics(browser, true);
  assert.equal(renderer.compatibilityApplied, process.platform === 'win32');
  console.log(JSON.stringify({ passed: true, jobs: jobs.map(({ mode, compatibilityMode }) => ({ mode, compatibilityMode })), renderer, errors }, null, 2));
} finally { await browser.close(); }
