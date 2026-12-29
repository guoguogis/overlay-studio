import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://localhost:5177/';
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'overlay-style-presets-'));
const browser = await puppeteer.launch({ headless: true, args: ['--window-position=-32000,-32000'] });
const page = await browser.newPage(), errors = [];
await page.setViewport({ width: 1600, height: 1000 });
page.on('pageerror', e => errors.push(e.message));
page.on('dialog', d => d.type() === 'prompt' ? d.accept('回归样式') : d.dismiss());
await page.setRequestInterception(true);
page.on('request', r => {
  if (r.url().endsWith('/LICENSE.txt')) return r.respond({ status: 404, body: '' });
  // No filesystem writes or export jobs during this isolated UI regression.
  if (!['GET', 'HEAD'].includes(r.method()) && r.url().includes('/api/')) return r.abort();
  return r.continue();
});
const legacy = {
  'ring-metric': [{ name: '旧预设', params: { value: 23, max: 100, decimals: 1, accent: 'alert', scale: 1.4, __t: 9 } }],
  'clip-parade': [{ name: '旧素材预设', params: { clip1: 7, clip2: 8, clip3: 9, buildAt: 0, paradeAt: 6, img1: '/demo/old.mp4', x1: 200, speed: 2 } }],
};
await page.evaluateOnNewDocument(presets => {
  localStorage.setItem('overlayStudioWelcomed', '1');
  localStorage.setItem('overlayStudioLearnTipCount', '4');
  if (!localStorage.getItem('fx-presets-v1')) localStorage.setItem('fx-presets-v1', JSON.stringify(presets));
}, legacy);
const pause = ms => new Promise(r => setTimeout(r, ms));
const expand = async () => {
  await page.evaluate(() => { for (const b of document.querySelectorAll('.panel-right .pp-sec-head[aria-expanded="false"]')) b.click(); });
  await pause(50);
};
const tab = async name => { await page.evaluate(name => [...document.querySelectorAll('.tb-tab')].find(e => e.textContent === name).click(), name); await pause(50); };
const choose = async name => {
  await tab('效果库');
  await page.evaluate(name => [...document.querySelectorAll('.fx-library-row .fx-item')].find(e => e.querySelector('.fx-name')?.textContent.trim() === name).click(), name);
  await pause(60); await expand();
};
const set = async (key, value) => {
  await page.evaluate(({ key, value }) => {
    const el = document.querySelector(`[data-control="${key}"] input,[data-control="${key}"] textarea,[data-control="${key}"] select`);
    if (!el && key === 'accent') {
      const label = { green: '达成绿', blue: '数据蓝', alert: '否定红' }[value];
      [...document.querySelectorAll('[data-control="accent"] .seg-btn')].find(b => b.textContent === label).click();
      return;
    }
    if (!el) throw new Error('Missing input: ' + key);
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }, { key, value: String(value) });
  await pause(40);
};
const get = key => key === 'accent'
  ? page.$eval('[data-control="accent"] .is-on', e => ({ '达成绿': 'green', '数据蓝': 'blue', '否定红': 'alert' }[e.textContent]))
  : page.$eval(`[data-control="${key}"] input,[data-control="${key}"] textarea,[data-control="${key}"] select`, e => e.value);
const button = async text => { await page.evaluate(text => [...document.querySelectorAll('.panel-right button')].find(e => e.textContent.includes(text)).click(), text); await pause(60); };
const save = async () => { await page.click('.preset-line button[title="保存当前外观与布局"]'); await pause(60); };
const apply = async name => { await page.select('.preset-line select', name); await pause(60); };

try {
  await page.goto(base, { waitUntil: 'networkidle0' });
  await choose('指标环');
  await set('value', 23); await set('accent', 'green'); await save();
  const savedRing = await page.evaluate(() => JSON.parse(localStorage.getItem('fx-presets-v1'))['ring-metric'].find(p => p.name === '回归样式').params);
  assert(!('value' in savedRing)); assert(!('max' in savedRing));
  await set('value', 81); await set('max', 200); await set('accent', 'blue');
  await apply('回归样式');
  assert.equal(await get('value'), '81'); assert.equal(await get('max'), '200'); assert.equal(await get('accent'), 'green');
  await button('撤销上次样式操作');
  assert.equal(await get('accent'), 'blue'); assert.equal(await get('value'), '81');
  await apply('旧预设');
  assert.equal(await get('value'), '81'); assert.equal(await get('max'), '200'); assert.equal(await get('accent'), 'alert');
  await button('恢复默认');
  assert.equal(await get('value'), '81'); assert.equal(await get('max'), '200'); assert.equal(await get('accent'), 'blue');
  console.log('PASS ring: save, legacy apply, restore default, local undo preserve data');

  await choose('弹跳强调');
  await set('font', 'Arial'); await set('captionSize', 60); await set('__smallTextSize_subtitle', 30); await save();
  await set('font', 'Georgia'); await set('captionSize', 44); await set('__smallTextSize_subtitle', 22);
  await set('title', '保留本次字幕'); await set('captionSpeed', 1.5);
  await apply('回归样式');
  assert.equal(await get('font'), 'Arial'); assert.equal(await get('captionSize'), '60');
  assert.equal(await get('__smallTextSize_subtitle'), '30'); assert.equal(await get('title'), '保留本次字幕');
  assert.equal(await get('captionSpeed'), '1.5');
  await button('恢复默认');
  assert.equal(await get('font'), ''); assert.equal(await get('__smallTextSize_subtitle'), '24');
  assert.equal(await get('title'), '保留本次字幕'); assert.equal(await get('captionSpeed'), '1.5');
  console.log('PASS captions: font and annotation sizes roundtrip, text and speed preserved');

  await choose('素材墙收队');
  await set('clip1', 17); await set('clip2', 29); await set('clip3', 42); await set('paradeAt', 12);
  await apply('旧素材预设');
  for (const [key, expected] of Object.entries({ clip1: '17', clip2: '29', clip3: '42', paradeAt: '12', x1: '200', speed: '1' })) assert.equal(await get(key), expected, key);
  await save();
  const savedClips = await page.evaluate(() => JSON.parse(localStorage.getItem('fx-presets-v1'))['clip-parade'].find(p => p.name === '回归样式').params);
  for (const key of ['img1', 'clip1', 'clip2', 'clip3', 'paradeAt', 'speed']) assert(!(key in savedClips), key);
  console.log('PASS clips: legacy media/times filtered while layout changes');

  await choose('指标环'); await button('加到'); await tab('编辑台'); await expand();
  await set('value', 82); // Apply immediately, inside the normal slider history grouping window.
  await apply('旧预设');
  assert.equal(await get('value'), '82'); assert.equal(await get('accent'), 'alert');
  await page.evaluate(() => { document.activeElement?.blur(); });
  await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control'); await pause(80); await expand();
  assert.equal(await get('value'), '82'); assert.equal(await get('accent'), 'blue');
  await apply('回归样式');
  assert.equal(await get('accent'), 'green');
  await button('撤销上次样式操作');
  assert.equal(await get('accent'), 'blue'); assert.equal(await get('value'), '82');
  await page.$eval('.preset-line', e => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: path.join(out, 'preset-panel.png') });
  assert.deepEqual(errors, []);
  console.log('PASS editor: one undo restores style without undoing the preceding data edit');
  console.log('Screenshot: ' + out);
} finally { await browser.close(); }
