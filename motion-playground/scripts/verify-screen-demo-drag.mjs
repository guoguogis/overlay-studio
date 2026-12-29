import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
// 用独立测试视频,不要依赖开发者私有 demo 文件。例:
// node scripts/verify-screen-demo-drag.mjs http://127.0.0.1:5177 --video /path/test.mp4
const videoAt = process.argv.indexOf('--video');
const videoFile = videoAt >= 0 ? process.argv[videoAt + 1] : undefined;
if (!videoFile || !fs.existsSync(videoFile)) throw new Error('请用 --video <H264 MP4 测试视频路径> 提供拖拽测试素材');
const videoBytes = fs.readFileSync(videoFile);
const browser = await puppeteer.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const near = (a, b, label) => assert(Math.abs(a - b) < 2, `${label}: ${a} != ${b}`);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });
  // 只在本次浏览器会话响应测试视频,不上传、不写用户素材目录。
  await page.setRequestInterception(true);
  page.on('request', request => request.url().includes('/_media/drag-test.mp4')
    ? request.respond({ status: 200, contentType: 'video/mp4', body: videoBytes })
    : request.continue());
  let hash = 5381;
  for (const char of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : '')) hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  await page.evaluateOnNewDocument(accepted => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));
  const bounds = selector => page.$eval(selector, el => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const settle = () => page.waitForFunction(() => !document.querySelector('.stage').getAnimations({ subtree: true })
    .some(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity));
  const readSaved = () => page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards[0].params);

  const allCases = [['h', 'br', false], ['h', 'bl', false], ['h', 'br', true], ['h', 'bl', true], ['4:3', 'br', true], ['4:3', 'bl', true], ['v', 'br', true]];
  const cases = process.argv.includes('--library-only')
    ? []
    : process.argv.includes('--43-only')
      ? allCases.filter(([ratio]) => ratio === '4:3')
      : allCases;
  for (const [ratio, corner, video] of cases) {
    console.log(`Testing ${ratio}/${corner}/${video ? 'video' : 'ring'}`);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.stage');
    const seed = await page.evaluateOnNewDocument(({ ratio, corner, video }) => localStorage.setItem('overlayStudioAutosave', JSON.stringify({
      videoUrl: video ? '/_media/drag-test.mp4' : undefined,
      overlay: { version: 1, ratio, cards: [{ id: 'drag-test', kind: 'screen-demo', start: 0, end: 10,
        params: { corner, offsetX: 70, offsetY: 35, showRing: true } }] },
    })), { ratio, corner, video });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.removeScriptToEvaluateOnNewDocument(seed.identifier);
    const selector = video ? '.stage-video[data-camera-draggable]' : '.sd-ring';
    await page.waitForSelector(selector, { visible: true });
    await settle();
    const start = await bounds(selector);
    const windowBefore = await bounds('.sd-win');
    const stage = await bounds('.stage');
    const logicalWidth = ratio === 'v' ? 1080 : ratio === '4:3' ? 1440 : 1920;
    const scale = stage.w / logicalWidth;
    const dx = corner === 'br' ? -65 : 65;
    const dy = -45;
    for (let i = 0; i < 2; i++) {
      const rect = await bounds(selector);
      const x = rect.x + rect.w / 2, y = rect.y + rect.h / 2;
      assert(await page.evaluate(({ selector, x, y }) => document.querySelector(selector) === document.elementFromPoint(x, y), { selector, x, y }), 'camera must receive mouse hits');
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 8 });
      await page.mouse.up();
      await page.waitForFunction(({ expected }) => {
        const params = JSON.parse(localStorage.getItem('overlayStudioAutosave') || '{}').overlay?.cards[0]?.params;
        return params?.camOffsetX === expected;
      }, {}, { expected: Math.round(dx / scale) * (i + 1) }).catch(async error => { throw new Error(`${error.message}; expected=${Math.round(dx / scale) * (i + 1)}; saved=${JSON.stringify(await readSaved())}; scale=${scale}`); });
    }
    const end = await bounds(selector);
    near(end.x - start.x, 2 * dx, 'horizontal mouse tracking');
    near(end.y - start.y, 2 * dy, 'vertical mouse tracking');
    const windowAfter = await bounds('.sd-win');
    near(windowBefore.x, windowAfter.x, 'recording window stays fixed');
    near(windowBefore.y, windowAfter.y, 'recording window stays fixed');
    const params = await readSaved();
    assert.equal(params.offsetX, 70);
    assert.equal(params.offsetY, 35);
    near(await page.$eval('[data-control="camOffsetX"] input', el => Number(el.value)), params.camOffsetX, 'panel reflects drag');
    if (video && ratio !== 'v') {
      const ring = await bounds('.sd-ring');
      near(ring.x, end.x, 'ring/video x alignment');
      near(ring.y, end.y, 'ring/video y alignment');
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(selector, { visible: true });
    await settle();
    const restored = await bounds(selector);
    near(restored.x, end.x, 'restored x');
    near(restored.y, end.y, 'restored y');

    // Check the actual export view after its entrance animation, including nonzero window offsets.
    const query = new URLSearchParams({ export: '1', effect: 'screen-demo', ratio, p: JSON.stringify({ ...params, camSrc: '/_media/drag-test.mp4' }) });
    await page.goto(`${base}/?${query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__startExport === 'function');
    await page.evaluate(() => window.__startExport());
    await page.waitForSelector('.sd-cam');
    // Export clocks are controlled by the renderer. Seek the camera's real CSS animation explicitly.
    await page.waitForFunction(() => document.querySelector('.sd-cam').getAnimations().length > 0);
    await page.$eval('.sd-cam', el => {
      for (const animation of el.getAnimations()) { animation.pause(); animation.currentTime = 2000; }
    });
    const exported = await bounds('.sd-cam');
    near(exported.x, (restored.x - stage.x) / scale, 'export x matches preview');
    near(exported.y, (restored.y - stage.y) / scale, 'export y matches preview');
    console.log(`PASS ${ratio}/${corner}/${video ? 'video' : 'ring'}: drag, save, reload, export`);
  }
  if (!process.argv.includes('--43-only')) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.stage');
  const seed = await page.evaluateOnNewDocument(() => localStorage.setItem('overlayStudioAutosave', JSON.stringify({
    videoUrl: '/_media/drag-test.mp4', overlay: { version: 1, ratio: 'h', cards: [] },
  })));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.removeScriptToEvaluateOnNewDocument(seed.identifier);
  await page.waitForSelector('.tb-tab');
  await page.evaluate(() => [...document.querySelectorAll('.tb-tab')].find(el => el.textContent === '效果库').click());
  await page.evaluate(() => [...document.querySelectorAll('.fx-item')].find(el => el.querySelector('.fx-name-en')?.textContent.trim() === 'ScreenDemo').click());
  await page.waitForSelector('.stage-video[data-camera-draggable]');
  await settle();
  const before = await bounds('.stage-video');
  const winBefore = await bounds('.sd-win');
  const stageBefore = await bounds('.stage');
  const offsetBefore = await page.$eval('[data-control="camOffsetX"] input', el => Number(el.value));
  await page.mouse.move(before.x + before.w / 2, before.y + before.h / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.w / 2 - 100, before.y + before.h / 2 - 70, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(expected => Number(document.querySelector('[data-control="camOffsetX"] input').value) === expected, {}, Math.round(offsetBefore - 100 / (stageBefore.w / 1920)));
  await settle();
  const after = await bounds('.stage-video');
  near(after.x, before.x - 100, 'library camera x');
  near(after.y, before.y - 70, 'library camera y');
  const winAfter = await bounds('.sd-win');
  near(winBefore.x, winAfter.x, 'library window stays fixed');
  near(winBefore.y, winAfter.y, 'library window stays fixed');
  assert(await page.$eval('[data-control="camOffsetX"] input', el => Number(el.value) < 0));
  console.log('PASS library: video drag, parameter update, independent window');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
