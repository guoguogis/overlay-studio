import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const catalog = JSON.parse(fs.readFileSync('public/style-packs/catalog.json', 'utf8'));
const packs = catalog.packs.map(p => ({ ...p, components: p.components.filter(c => c.stylePack.component.startsWith('semantic-')) })).filter(p => p.components.length);
const out = path.resolve('../docs/style-packs');
const errors = [];
const browser = await puppeteer.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
try {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  let injection;
  async function load(doc, ratio = 'h') {
    await page.setViewport(ratio === 'v' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 });
    if (injection) await page.removeScriptToEvaluateOnNewDocument(injection.identifier);
    injection = await page.evaluateOnNewDocument(doc => { window.__EXPORT_DOC = JSON.stringify(doc); }, { ...doc, ratio });
    await page.goto(base + '/?export=1&mode=timeline', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => typeof window.__setExportT === 'function');
  }
  async function frame(t) {
    await page.evaluate(t => window.__setExportT(t), t);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  for (const pack of packs) {
    const cards = pack.components.flatMap(c => c.stylePack.variants.map(v => ({
      id: c.id + '-' + v.value, kind: c.id, start: 5, end: 11, params: { variant: v.value },
    })));
    for (const ratio of ['h', 'v']) {
      await load({ version: 1, style: pack.id, cards }, ratio);
      await frame(5.2);
      const early = await page.$$eval('.sp-root', es => es.map(e => e.innerHTML));
      assert.equal(early.length, cards.length);
      await frame(7);
      const late = await page.$$eval('.sp-root', es => es.map(e => e.innerHTML));
      assert(late.every((html, i) => html !== early[i]), pack.id + ': all variants animate');
      const bounds = await page.$$eval('.sem-card', es => es.map(e => {
        const r = e.getBoundingClientRect(), s = e.closest('.stage').getBoundingClientRect();
        return { kind: e.closest('.sp-root').dataset.component,
          okay: r.left >= s.left && r.top >= s.top && r.right <= s.right && r.bottom <= s.bottom,
          overflow: e.scrollWidth > e.clientWidth + 4 };
      }));
      assert(bounds.every(b => b.okay && !b.overflow), JSON.stringify({ pack: pack.id, ratio, bounds }));
      if (pack.id === 'liquid-glass') assert((await page.$eval('.sem-card', e => getComputedStyle(e).backdropFilter)).includes('blur'));
      await frame(5.2);
      assert.deepEqual(await page.$$eval('.sp-root', es => es.map(e => e.innerHTML)), early);
      await frame(10.98);
      assert(await page.$$eval('.sp-motion', es => es.every(e => Number(e.style.opacity) < .12)));
      await frame(11);
      assert.equal(await page.$$eval('.sp-root', es => es.length), 0);
    }
    const cols = 4, rows = Math.ceil(pack.components.length / cols);
    await load({ version: 1, style: pack.id, cards: pack.components.map((c,i) => ({
      id: c.id, kind: c.id, start: 0, end: 6, params: {
        scale: .45, offsetX: (i % cols - 1.5) * 460,
        offsetY: (Math.floor(i / cols) - (rows - 1) / 2) * 320,
      },
    })) });
    await frame(2);
    await page.addStyleTag({ content: '.stage.is-export { background: radial-gradient(ellipse at 20% 45%, #45687a, #342e48) !important; }' });
    await page.screenshot({ path: path.join(out, 'semantic-' + pack.id + '-gallery.png') });
    console.log('Verified ' + pack.id + ': ' + pack.components.length + ' new cards, both variants and ratios');
  }
  // Isolated browser profile: validate library filtering and new-card selection without touching user projects.
  const ui = await browser.newPage();
  ui.on('pageerror', e => errors.push(e.message));
  const license = (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : '');
  let hash = 5381;
  for (let i = 0; i < license.length; i++) hash = ((hash << 5) + hash + license.charCodeAt(i)) | 0;
  await ui.evaluateOnNewDocument(hash => {
    localStorage.setItem('overlayStudioEulaAccepted', hash);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));
  await ui.goto(base, { waitUntil: 'networkidle0' });
  await ui.evaluate(() => [...document.querySelectorAll('.tb-tab')].find(e => e.textContent === '效果库').click());
  for (const pack of packs) {
    await ui.select('.fx-category select', `pack:${pack.id}`);
    assert.equal(await ui.$$eval('.fx-list .fx-item', es => es.length), 15);
    await ui.evaluate(name => [...document.querySelectorAll('.fx-list .fx-item')].find(e => e.textContent.includes(name)).click(), pack.components.at(-1).name);
    await ui.waitForSelector('.sem-card');
    assert.equal(await ui.$eval('.sp-root:has(.sem-card)', e => e.dataset.pack), pack.id);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({passed:true,cards:packs.reduce((n,p)=>n+p.components.length,0),variants:packs.reduce((n,p)=>n+p.components.reduce((a,c)=>a+c.stylePack.variants.length,0),0),ratios:['h','v'],backwardSeek:true,librarySelection:true}));
} finally {
  await browser.close();
}
