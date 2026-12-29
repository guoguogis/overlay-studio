import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const out = path.resolve('../docs/style-packs');
const catalog = JSON.parse(fs.readFileSync('public/style-packs/catalog.json', 'utf8'));
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const packs=catalog.packs.filter(p=>p.id!=='doodle' && p.id!=='animated-captions' && (!process.argv[3] || process.argv[3].split(',').includes(p.id)));
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  // This is an isolated test profile; allow only the expected demo replacement.
  page.on('dialog', async dialog => {
    if (dialog.type()==='confirm' && dialog.message().startsWith('导入这份编排会替换当前编排')) await dialog.accept();
    else { errors.push(`Unexpected dialog: ${dialog.message()}`); await dialog.dismiss(); }
  });
  await page.setViewport({ width: 1920, height: 1080 });
  const license = (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : '');
  let hash = 5381;
  for (let i = 0; i < license.length; i++) hash = ((hash << 5) + hash + license.charCodeAt(i)) | 0;
  await page.evaluateOnNewDocument(accepted => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));
  await page.goto(base, { waitUntil: 'networkidle0' });
  for (const pack of packs) {
    await page.evaluate(() => [...document.querySelectorAll('.tb-tab')].find(e => e.textContent === '效果库').click());
    await page.waitForSelector('.kind-select'); await page.select('.kind-select', 'pack:'+pack.id);
    assert.equal(await page.$$eval('.fx-list .fx-item', es => es.length), pack.components.length);
    await page.waitForSelector(`.sp-root[data-pack="${pack.id}"]`);
    const first = pack.components[0];
    const variant = first.stylePack.variants[1];
    await page.click('.pp-style-pack .pp-sec-head');
    await page.evaluate(label => [...document.querySelectorAll('.pp-style-pack button')].find(e => e.textContent === label).click(), variant.label);
    await page.waitForFunction(value => document.querySelector('.sp-root')?.dataset.variant === value, {}, variant.value);
    // Semantic search is backed by the same hints used by the AI catalog.
    await page.type('.fx-search input', first.stylePack.semanticHints[0]);
    assert(await page.$$eval('.fx-list .fx-item', es => es.length) > 0);
    await page.evaluate(() => [...document.querySelectorAll('button')].find(e => /加到.*时长/.test(e.textContent)).click());
    await page.waitForFunction(({kind,variant}) => JSON.parse(localStorage.getItem('overlayStudioAutosave') || '{}')?.overlay?.cards?.some(c=>c.kind===kind&&c.params.variant===variant), {}, {kind:first.id,variant:variant.value});
    await page.evaluate(() => [...document.querySelectorAll('.tb-tab')].find(e => e.textContent === '编辑台').click());
    await page.click('.tb-gear');
    await page.evaluate(value=>{const s=[...document.querySelectorAll('.tb-prefs-row')].find(e=>e.textContent.includes('全局风格')).querySelector('select');s.value=value;s.dispatchEvent(new Event('change',{bubbles:true}));},pack.id);
    await page.waitForFunction(style => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.style === style, {}, pack.id);
    await page.reload({ waitUntil: 'networkidle0' });
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay);
    assert.equal(saved.style, pack.id);
    assert(saved.cards.some(c=>c.kind===first.id&&c.params.variant===variant.value));
    if (['variety','cyberpunk'].includes(pack.id)) {
      const demoPath=path.resolve('public/style-packs',`${pack.id}-demo.json`);
      const demo=JSON.parse(fs.readFileSync(demoPath,'utf8'));
      await (await page.$('input[type="file"][accept=".json,application/json"]')).uploadFile(demoPath);
      await page.waitForSelector('.project-modal');
      await page.evaluate(()=>[...document.querySelectorAll('.project-modal button')].find(e=>e.textContent==='作为新工程打开').click());
      await page.waitForFunction(style=>{
        const doc=JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').overlay;
        return doc?.style===style&&doc.cards.length===15;
      },{},pack.id);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards.map(c=>[c.kind,c.params.variant])),demo.cards.map(c=>[c.kind,c.params.variant]));
    }
  }
  const render = await browser.newPage();
  render.on('pageerror', error => errors.push(error.message));
  let injection;
  async function load(doc, ratio = 'h') {
    await render.setViewport(ratio === 'v' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 });
    if (injection) await render.removeScriptToEvaluateOnNewDocument(injection.identifier);
    injection = await render.evaluateOnNewDocument(doc => { window.__EXPORT_DOC = JSON.stringify(doc); }, { ...doc, ratio });
    await render.goto(`${base}/?export=1&mode=timeline`, { waitUntil: 'networkidle0' });
    await render.waitForFunction(() => typeof window.__setExportT === 'function');
  }
  async function frame(t) {
    await render.evaluate(t => window.__setExportT(t), t);
    await render.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  for (const pack of packs) {
    const all = pack.components.flatMap(d => d.stylePack.variants.map(v => ({
      id: `${d.id}-${v.value}`, kind: d.id, start: 5, end: 11, params: { variant: v.value },
    })));
    for (const ratio of ['h', 'v']) {
      await load({ version: 1, style: pack.id, cards: all }, ratio);
      await frame(5.2);
      const early = await render.$$eval('.sp-root', es => es.map(e => e.innerHTML));
      assert.equal(early.length, all.length);
      await frame(7);
      const late = await render.$$eval('.sp-root', es => es.map(e => e.innerHTML));
      assert(late.every((html, i) => html !== early[i]));
      if(pack.id==='tactile-3d') assert(await render.$$eval('.td-extruded', es=>es.every(e=>getComputedStyle(e).textShadow!=='none')),'3D extrusion must survive no-glow');
      if(pack.id==='retro-digital') {
        assert(await render.$eval('.rd-pixel-text', c=>{const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return data.some((v,i)=>i%4===3&&v>0);}), 'Pixel canvas must have painted glyphs');
      }
      const bounds = await render.$$eval('.sp-root', es => es.map(e => {
        const r=e.getBoundingClientRect(), stage=e.closest('.stage').getBoundingClientRect();
        return { kind: e.dataset.component, okay: r.left>=stage.left && r.top>=stage.top && r.right<=stage.right && r.bottom<=stage.bottom,
          overflow: e.scrollWidth > e.clientWidth + 4 || e.scrollHeight > e.clientHeight + 45 };
      }));
      assert(bounds.every(b => b.okay && !b.overflow), JSON.stringify({pack:pack.id,ratio,bounds}));
      await frame(5.2);
      assert.deepEqual(await render.$$eval('.sp-root', es => es.map(e => e.innerHTML)), early);
      await frame(10.98);
      assert(await render.$$eval('.sp-motion', es => es.every(e => Number(e.style.opacity) < .12)));
      await frame(11);
      assert.equal(await render.$$eval('.sp-root', es => es.length), 0);
    }
    if (pack.id==='variety') {
      await load({version:1,style:'cyberpunk',cards:[{id:'count',kind:'variety-countdown',start:5,end:11,params:{number:'3',subtitle:'开始'}}]});
      await frame(5.2); assert.equal(await render.$eval('.vy-countdown strong',e=>e.textContent),'3');
      await frame(7.1); assert.equal(await render.$eval('.vy-countdown strong',e=>e.textContent),'1');
      await frame(8.5); assert.equal(await render.$eval('.vy-countdown strong',e=>e.textContent),'开始');
      assert.equal(await render.$eval('.vy-card',e=>getComputedStyle(e).backgroundColor),'rgb(255, 249, 233)');
      await load({version:1,cards:[{id:'vote',kind:'variety-vote',start:5,end:11,params:{progress:23,items:'赞成|反对'}}]});
      await frame(7); assert.deepEqual(await render.$$eval('.vy-vote-values b',es=>es.map(e=>e.textContent)),['23%','77%']);
    }
    if (pack.id==='cyberpunk') {
      await load({version:1,style:'variety',cards:[{id:'data',kind:'cyber-data',start:5,end:11,params:{items:'A:10|B:85|未提供'}}]});
      await frame(7);
      assert.deepEqual(await render.$$eval('.cyp-data span small',es=>es.map(e=>e.textContent)),['10','85','—']);
      assert.deepEqual(await render.$$eval('.cyp-data-track i',es=>es.map(e=>e.style.width)),['11.7647%','100%','0%']);
      assert.equal(await render.$eval('.cyp-card',e=>getComputedStyle(e).backgroundColor),'rgb(9, 23, 35)');
      await load({version:1,cards:[{id:'network',kind:'cyber-network',start:5,end:11,params:{items:'A|B',variant:'ring'}}]});
      await frame(7); assert.equal(await render.$$eval('.cyp-network path',es=>es.length),2);
    }
    // Each entrance/exit with a nonzero start and per-card speed uses the same deterministic clock.
    for (const entrance of ['fade', 'rise']) {
      await load({ version: 1, cards: [{ id: 'custom', kind: pack.components[0].id, start: 5, end: 8,
        params: { entrance, exit: entrance === 'fade' ? 'shrink' : 'slide', speed: 2,
          color: '#234567', scale: .8, surface: false, decoration: false } }] });
      await frame(5.1);
      const early = await render.$eval('.sp-motion', e => Number(e.style.opacity));
      await frame(6);
      assert(early < await render.$eval('.sp-motion', e => Number(e.style.opacity)));
      assert.equal(await render.$eval('.sp-root', e => getComputedStyle(e).color), 'rgb(35, 69, 103)');
      await frame(7.98);
      assert(await render.$eval('.sp-motion', e => Number(e.style.opacity)) < .12);
    }
    // A usable transparent example and a styled gallery image with every component.
    const cols=pack.components.length>12?5:pack.components.length>9?4:3;
    const rows = Math.ceil(pack.components.length / cols);
    const cards = pack.components.map((d,i) => ({ id: d.id, kind: d.id, start: 0, end: 6,
      params: { ...d.defaults, scale: d.id==="cinema-frame"?.235:cols===5?.37:cols===4?.45:.53, offsetX: (i%cols-(cols-1)/2)*(cols===5?365:cols===4?460:610), offsetY: (Math.floor(i/cols)-(rows-1)/2)*(rows===3?320:430)+35 } }));
    await load({ version: 1, style: pack.id, cards });
    await frame(2);
    assert.equal(await render.$eval('.stage', e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)');
    if (pack.id === 'liquid-glass') {
      const blur = await render.$eval('.lg-main', e => getComputedStyle(e).backdropFilter);
      assert(blur.includes('24px'));
    }
    async function gallery(variantIndex) {
      if (variantIndex) {
        await load({ version: 1, style: pack.id, cards: cards.map((c,i) => ({...c,params:{...c.params,variant:pack.components[i].stylePack.variants[Math.min(variantIndex,pack.components[i].stylePack.variants.length-1)].value}})) });
        await frame(2);
      }
      await render.addStyleTag({ content: `.stage.is-export { background: ${['editorial','scrapbook','ui-notes','tactile-3d','variety'].includes(pack.id) ? ({editorial:'#dfded7',scrapbook:'#cfc4ad','ui-notes':'#d5e0e5','tactile-3d':'#d2c7e5',variety:'#ded5c3'}[pack.id]) : ['kinetic','brutalist','cinematic','cyberpunk'].includes(pack.id) ? '#262a2d' : 'radial-gradient(ellipse at 20% 45%, #226487 0%, transparent 50%), radial-gradient(ellipse at 80% 60%, #4d407f 0%, #131f38 70%)'} !important; }` });
      await render.evaluate(({ name, n, light }) => {
        const label = document.createElement('div');
        label.textContent = `${name}  /  ${n} COMPONENTS`;
        label.style.cssText = `position:fixed;left:132px;top:38px;font:18px sans-serif;letter-spacing:2px;z-index:9999;color:${light?'#51564d':'#e8f1ef'}`;
        document.body.appendChild(label);
      }, { name: pack.name, n: pack.components.length, light: ['editorial','scrapbook','ui-notes','tactile-3d','variety'].includes(pack.id) });
      await render.screenshot({ path: path.join(out, `${pack.id}-${variantIndex?`variants-${variantIndex+1}`:'gallery'}.png`) });
    }
    await gallery(0);
    for(let v=1;v<Math.max(...pack.components.map(c=>c.stylePack.variants.length));v++) await gallery(v);
    await render.goto(`${base}/?export=1&effect=${pack.components[0].id}`, { waitUntil: 'networkidle0' });
    await render.waitForFunction(() => typeof window.__startExport === 'function');
    await render.evaluate(() => window.__startExport());
    await frame(2);
    assert.equal(await render.$eval('.sp-root', e => e.dataset.pack), pack.id);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, components: packs.reduce((n,p)=>n+p.components.length,0), variants: packs.reduce((n,p)=>n+p.components.reduce((s,c)=>s+c.stylePack.variants.length,0),0), ratios: ['h','v'], uiAndSave: true,
    deterministicSeek: true, timelineAndSingleExport: true, galleries: out }, null, 2));
} finally { await browser.close(); }
