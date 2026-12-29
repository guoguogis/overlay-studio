import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer';

// Run against an isolated studio server: node scripts/verify-playback-shortcuts.mjs <url>
const url = process.argv[2] || 'http://127.0.0.1:5177';
const mediaUrl = '/_media/playback-shortcut-fixture.mp4';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'overlay-shortcut-'));
const browser = await puppeteer.launch({ headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
try {
  const clip = path.join(temp, 'clip.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=96x64:r=12:d=25',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip]);
  const videoBytes = fs.readFileSync(clip);
  const page = await browser.newPage();
  await page.setViewport({ width: 1680, height: 1000 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', req => {
    if (new URL(req.url()).pathname !== mediaUrl) return req.continue();
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers().range ?? '');
    if (!range) return req.respond({ status: 200, contentType: 'video/mp4', body: videoBytes });
    const start = Number(range[1]);
    const end = Math.min(Number(range[2] || videoBytes.length - 1), videoBytes.length - 1);
    return req.respond({ status: 206, contentType: 'video/mp4', headers: {
      'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${videoBytes.length}`,
    }, body: videoBytes.subarray(start, end + 1) });
  });
  const license = new URL('../public/LICENSE.txt', import.meta.url);
  let hash = 5381;
  for (const ch of fs.existsSync(license) ? fs.readFileSync(license, 'utf8') : '') hash = (hash * 33 + ch.charCodeAt(0)) | 0;
  await page.evaluateOnNewDocument((accepted, videoUrl) => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
    const metric = { duration: 10000, value: 1000, decimals: 1, suffix: '%' };
    localStorage.setItem('overlayStudioLibraryDiffs', JSON.stringify({
      'metric-focus': metric, 'demo-tour': { videoSrc: videoUrl, clipStart: 2 },
    }));
    const overlay = { version: 1, cards: [
      { id: 'card', kind: 'metric-focus', start: 0, end: 12, params: metric },
      { id: 'later', kind: 'metric-focus', start: 12, end: 25, params: metric },
      { id: 'board', kind: 'info-board', start: 12, end: 25, params: { rows: 'count||1000|%', times: '3' } },
    ] };
    localStorage.setItem('overlayStudioAutosave', JSON.stringify({ videoUrl, overlay }));
  }, String(hash >>> 0), mediaUrl);
  await page.goto(url, { waitUntil: 'networkidle0' });
  assert.deepEqual(errors, [], 'the editor opens with the fixture');

  const video = '.stage-video';
  const scale = '[data-control="scale"] input[type="range"]';
  const position = '[data-control="offsetX"] input[type="number"]';
  const clickButton = async label => {
    const handle = await page.waitForFunction(text => [...document.querySelectorAll('.tb-btn, .tb-tab')]
      .find(button => button.textContent.trim() === text), {}, label);
    await handle.asElement().click();
  };
  const openLayout = async () => {
    const head = await page.waitForFunction(() => [...document.querySelectorAll('button.pp-sec-head')]
      .find(el => el.textContent.includes('落位与大小')));
    if (await head.evaluate(el => el.getAttribute('aria-expanded') !== 'true')) await head.asElement().click();
  };
  const paused = () => page.$eval(video, v => v.paused);
  const time = () => page.$eval(video, v => v.currentTime);
  const space = () => page.keyboard.press('Space');
  const waitPlaying = () => page.waitForFunction(sel => !document.querySelector(sel)?.paused && document.querySelector(sel)?.currentTime > 0.1, {}, video);
  const settle = () => new Promise(resolve => setTimeout(resolve, 250));
  const selectEffect = async name => {
    await page.$eval('.fx-search input', el => el.select());
    await page.keyboard.type(name);
    const found = await page.waitForFunction(label => [...document.querySelectorAll('.fx-item')]
      .find(el => el.textContent.includes(label)), {}, name);
    await found.asElement().click();
  };

  await clickButton('效果库');
  await selectEffect('MetricFocus');
  await page.waitForSelector('.mf-value');
  await openLayout();
  await waitPlaying();
  await page.click(scale);
  await page.keyboard.press('ArrowRight');
  await space();
  assert.equal(await paused(), true, 'first Space after adjusting card size pauses the library video');
  const frame = await time();
  await settle();
  const reading = () => page.$eval('.mf-value', el => el.textContent);
  const frozenValue = await reading();
  const barTransform = () => page.$eval('.mf-bar', el => getComputedStyle(el).transform);
  const frozenBar = await barTransform();
  await settle();
  assert.equal(await time(), frame, 'background video stays on its frame');
  assert.equal(await reading(), frozenValue, 'card counter freezes with the video');
  assert.equal(await barTransform(), frozenBar, 'the card transition stays on the same frame');
  assert.equal(await page.$eval(scale, el => el === document.activeElement), true, 'slider keeps keyboard focus');
  const size = await page.$eval(scale, el => Number(el.value));
  await page.keyboard.press('ArrowRight');
  assert.ok((await page.$eval(scale, el => Number(el.value))) > size);

  await page.click(position);
  await page.$eval(position, el => el.select());
  await page.keyboard.type('73');
  await space();
  assert.equal(await page.$eval(position, el => el.value), '73');
  assert.ok((await time()) >= frame, 'resume keeps the current frame');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('overlayStudioLibraryDiffs'))['metric-focus']?.offsetX === 73);
  await page.waitForFunction((sel, t) => document.querySelector(sel).currentTime > t + 0.05, {}, video, frame);
  await page.waitForFunction(prev => document.querySelector('.mf-value').textContent !== prev, {}, frozenValue);
  await clickButton('⏸ 暂停');
  assert.equal(await paused(), true, 'toolbar uses the same pause action');
  await page.focus('.fx-search input');
  await space();
  assert.equal(await page.$eval('.fx-search input', el => el.value), 'MetricFocus ');
  assert.equal(await paused(), true, 'typing a space leaves playback paused');
  await clickButton('↺ 重放动画');
  assert.ok((await time()) < frame, 'explicit replay restarts at the beginning');
  await waitPlaying();

  await selectEffect('ChapterBar');
  await page.waitForFunction(() => {
    const bar = document.querySelector('.cbar.is-in');
    return bar && Math.abs(new DOMMatrix(getComputedStyle(bar).transform).m42) < 0.1;
  });
  await clickButton('⏸ 暂停');
  await openLayout();
  await page.click(position);
  await page.$eval(position, el => el.select());
  await page.keyboard.type('192');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.cbar')).transform).m41 - 192) < 0.1);
  assert.equal(await paused(), true, 'moving a paused card updates its actual canvas position');

  await selectEffect('DemoTour');
  const embedded = '.stage video[data-fx-clip="2"]';
  await page.waitForFunction(sel => document.querySelector(sel)?.currentTime > 2.6, {}, embedded);
  await clickButton('⏸ 暂停');
  const innerTime = await page.$eval(embedded, el => el.currentTime);
  await settle();
  assert.equal(await page.$eval(embedded, el => el.currentTime), innerTime, 'embedded media freezes too');
  await clickButton('↺ 重放动画');
  await page.waitForFunction((sel, old) => {
    const v = document.querySelector(sel);
    return v && !v.paused && v.currentTime >= 2 && v.currentTime < old - 0.25;
  }, {}, embedded, innerTime);
  assert.ok((await time()) < 0.6, 'background rewinds while embedded media returns to its own in point');

  await clickButton('编辑台');
  await openLayout();
  await page.click(scale);
  await space();
  await waitPlaying();
  await page.keyboard.down('Space');
  await page.keyboard.down('Space'); // native key repeat
  await page.keyboard.up('Space');
  assert.equal(await paused(), true, 'holding Space produces one timeline toggle');
  const editorFrame = await time();
  const editorValue = await reading();
  const editorBar = await barTransform();
  await settle();
  assert.equal(await reading(), editorValue, 'timeline counter holds the paused frame');
  assert.equal(await barTransform(), editorBar, 'timeline CSS holds the paused frame');
  await space();
  await page.waitForFunction((sel, t) => document.querySelector(sel).currentTime > t + 0.05, {}, video, editorFrame);
  await page.waitForFunction(old => document.querySelector('.mf-value').textContent !== old, {}, editorValue);
  await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.mf-bar')).transform).m11 > 0.999);
  const visibleBar = await page.$('.mf-bar');
  const beforeStep = await time();
  await page.click('.tlb-info');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((sel, t) => document.querySelector(sel).currentTime >= t + 0.45, {}, video, beforeStep);
  assert.ok(await visibleBar.evaluate(el => el.isConnected && new DOMMatrix(getComputedStyle(el).transform).m11 > 0.999),
    'seeking during playback preserves the current card and its completed entrance');
  await space();
  const track = await page.$eval('.tlb-inner', el => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width * 0.61, y: r.y + 2 };
  });
  await page.mouse.click(track.x, track.y);
  await page.waitForSelector('[data-card-shell="later"] .mf-value');
  const targetTime = await time();
  const expected = 1000 * (1 - 2 ** (-(targetTime - 12)));
  assert.ok(Math.abs(parseFloat((await reading()).replaceAll(',', '')) - expected) < 0.2, 'scrub uses elapsed time since the second card started');
  const rowValue = await page.$eval('.ibd-count b', el => Number(el.textContent.replaceAll(',', '')));
  const expectedRow = 1000 * (1 - 2 ** (-10 * (targetTime - 15) / 1.4));
  assert.ok(Math.abs(rowValue - expectedRow) < 1, 'the delayed counter starts when its own row lights up');
  await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.mf-bar')).transform).m11 > 0.99);
  const seekValue = await reading();
  await settle();
  assert.equal(await reading(), seekValue, 'the selected frame stays still after a seek');
  await clickButton('效果库');
  await page.waitForFunction(sel => document.querySelector(sel)?.currentTime >= 2.1, {}, embedded);
  await settle();
  assert.ok(await page.$eval(embedded, el => el.currentTime < 3.5), 'returning to the library keeps the clip on its own clock');
  assert.deepEqual(errors, []);
  console.log('通过：效果库与编辑台播放、冻结、续播、键盘焦点、暂停调位、跨卡定位，以及含起剪点的卡内视频重放。');
} finally {
  await browser.close();
  fs.rmSync(temp, { recursive: true, force: true });
}
