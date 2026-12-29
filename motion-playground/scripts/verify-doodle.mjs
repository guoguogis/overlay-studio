import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const out = path.resolve('../docs/doodle');
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1920, height: 1080 });
  const license = (fs.existsSync(new URL('../public/LICENSE.txt', import.meta.url)) ? fs.readFileSync(new URL('../public/LICENSE.txt', import.meta.url), 'utf8') : '');
  let hash = 5381;
  for (let i = 0; i < license.length; i++) hash = ((hash << 5) + hash + license.charCodeAt(i)) | 0;
  await page.evaluateOnNewDocument(accepted => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));
  await page.goto(base, { waitUntil: 'networkidle0' });
  const defs = await page.evaluate(async () => {
    const { EFFECTS } = await import('/src/effects/registry.ts');
    return EFFECTS.filter(e => e.stylePack?.id === 'doodle' && !e.stylePack?.component?.startsWith('semantic-')).map(({Component, ...def}) => def);
  });
  assert.equal(defs.length, 9);
  assert.equal(defs.flatMap(d => d.stylePack.variants).length, 27);
  for (const def of defs) {
    assert.equal(new Set(def.controls.map(c => c.key)).size, def.controls.length);
    assert(def.stylePack.variants.some(v => v.value === def.defaults.variant));
  }
  fs.writeFileSync(path.join(out, 'style-pack.json'), JSON.stringify({
    id: 'doodle', name: 'Doodle Storytelling｜手绘故事风', schemaVersion: 1,
    components: defs.map(d => ({ kind: d.id, name: d.name, ...d.stylePack, defaults: d.defaults, controls: d.controls })),
  }, null, 2));
  const gallery = { version: 1, style: 'doodle', theme: 'dark', cards: defs.map((d, i) => ({
    id: `doodle-${i}`, kind: d.id, start: 0, end: 9,
    params: { ...d.defaults, scale: .63, offsetX: (i % 3 - 1) * 600, offsetY: (Math.floor(i / 3) - 1) * 340 },
  })) };
  fs.writeFileSync(path.join(out, 'doodle-gallery.json'), JSON.stringify(gallery, null, 2));
  fs.writeFileSync(path.join(out, 'doodle-story.json'), JSON.stringify({ ...gallery, cards: defs.map((d, i) => ({
    id: `story-${i+1}`, kind: d.id, start: i*6, end: (i+1)*6, params: d.defaults,
  })) }, null, 2));

  await page.evaluate(() => [...document.querySelectorAll('.tb-tab')].find(e => e.textContent === '效果库').click());
  await page.select('.fx-category select', 'pack:doodle');
  assert.equal(await page.$$eval('.fx-list .fx-item', es => es.length), 15);
  assert.equal(await page.$eval('.dd-root', e => e.dataset.doodleComponent), 'stickman');
  // Real variant control, then add the selected variant to the timeline.
  await page.click('.pp-style-pack .pp-sec-head');
  await page.evaluate(() => [...document.querySelectorAll('.pp-style-pack button')].find(e => e.textContent === '手绘人物').click());
  await page.waitForFunction(() => document.querySelector('.dd-root')?.dataset.variant === 'character');
  await page.evaluate(() => [...document.querySelectorAll('button')].find(e => /加到.*时长/.test(e.textContent)).click());
  await page.waitForFunction(() => localStorage.getItem('overlayStudioAutosave'));
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay);
  assert.equal(saved.cards.at(-1).kind, 'doodle-stickman');
  assert.equal(saved.cards.at(-1).params.variant, 'character');
  await page.click('.tb-gear');
  await page.evaluate(()=>{const s=[...document.querySelectorAll('.tb-prefs-row')].find(e=>e.textContent.includes('全局风格')).querySelector('select');s.value='doodle';s.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.style === 'doodle');
  await page.reload({ waitUntil: 'networkidle0' });
  assert.equal(await page.$eval('.stage', e => e.dataset.style), 'doodle');

  const render = await browser.newPage();
  render.on('pageerror', e => errors.push(e.message));
  await render.setViewport({ width: 1920, height: 1080 });
  async function load(doc) {
    await render.goto(`${base}/?export=1&mode=timeline&doc=${encodeURIComponent(JSON.stringify(doc))}`, { waitUntil: 'networkidle0' });
    await render.waitForFunction(() => typeof window.__setExportT === 'function');
  }
  async function frame(t) {
    await render.evaluate(t => window.__setExportT(t), t);
    await render.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  await load(gallery);
  await frame(2.1);
  assert.equal(await render.$$eval('.dd-root', es => es.length), 9);
  assert.equal(await render.$eval('.dd-root', e => getComputedStyle(e).color), 'rgb(38, 56, 75)');
  assert.equal(await render.$eval('.stage', e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)');
  const boxes = await render.$$eval('.dd-root', es => es.map(e => { const r=e.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; }));
  assert(boxes.every(([l,t,r,b]) => l>=0 && t>=0 && r<=1920 && b<=1080));
  await render.screenshot({ path: path.join(out, 'doodle-gallery.png') });
  for (const variantIndex of [1, 2]) {
    await load({ ...gallery, cards: gallery.cards.map((c, i) => ({ ...c,
      params: { ...c.params, variant: defs[i].stylePack.variants[variantIndex].value } })) });
    await frame(2.1);
    await render.screenshot({ path: path.join(out, `doodle-variants-${variantIndex+1}.png`) });
  }

  const allVariants = { version: 1, style: 'doodle', cards: defs.flatMap(d => d.stylePack.variants.map(v => ({
    id: `${d.id}-${v.value}`, kind: d.id, start: 0, end: 6,
    params: { variant: v.value, exit: 'erase' },
  }))) };
  await load(allVariants);
  await frame(.3);
  const before = await render.$$eval('.dd-root', es => es.map(e => e.innerHTML));
  assert.equal(before.length, 27);
  await frame(2.1);
  const after = await render.$$eval('.dd-root', es => es.map(e => e.innerHTML));
  assert(after.every((s,i) => s !== before[i]));
  await frame(.3);
  assert.deepEqual(await render.$$eval('.dd-root', es => es.map(e => e.innerHTML)), before);
  await frame(5.95);
  assert(await render.$$eval('.dd-root path[pathLength]', es => es.every(e => Number(e.getAttribute('stroke-dashoffset')) > .5)));
  // Arbitrary card start, custom palette/layout and both alternative entrances.
  for (const entrance of ['pop', 'fade']) {
    await load({ version: 1, cards: [{ id: 'custom', kind: 'doodle-speech', start: 5, end: 12,
      params: { ...defs.find(d => d.id === 'doodle-speech').defaults, entrance, rotation: 12,
        color: '#204060', accentColor: '#cc3344', opacity: .7, scale: .8, paper: false } }] });
    await frame(5.2);
    const first = await render.$eval('.dd-root > div', e => e.style.opacity);
    await frame(7);
    assert(Number(first) < Number(await render.$eval('.dd-root > div', e => e.style.opacity)));
    assert.equal(await render.$eval('.dd-root', e => getComputedStyle(e).color), 'rgb(32, 64, 96)');
  }
  // Actual single-card export clock also drives the same renderer.
  await render.goto(`${base}/?export=1&effect=doodle-process`, { waitUntil: 'networkidle0' });
  await render.waitForFunction(() => typeof window.__startExport === 'function');
  await render.evaluate(() => window.__startExport());
  await frame(2);
  assert.equal(await render.$eval('.dd-root', e => e.dataset.doodleComponent), 'process');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, components: 9, variants: 27, UI: true,
    saved: true, seekDeterministic: true, timelineExport: true, singleExport: true, out }, null, 2));
} finally { await browser.close(); }
