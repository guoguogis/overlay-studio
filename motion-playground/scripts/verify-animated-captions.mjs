import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';
import { prepareSfxMix } from './export-sfx.mjs';
import { spawnSync } from 'node:child_process';
const base=process.argv[2]||'http://127.0.0.1:5177';
const out=path.resolve('../docs/captions'); fs.mkdirSync(out,{recursive:true});
const demoPath=path.resolve('public/style-packs/animated-captions-demo.json');
const demo=JSON.parse(fs.readFileSync(demoPath,'utf8'));
const errors=[];
const duration=demo.cards.at(-1).end;
const count=demo.cards.length;
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})});
try {
 const render=await browser.newPage();render.on('pageerror',e=>errors.push(e.message));
 let injection;
 const frame=async t=>{await render.evaluate(t=>window.__setExportT(t),t);await render.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 for(const ratio of ['h','v']) {
  await render.setViewport(ratio==='h'?{width:1920,height:1080}:{width:1080,height:1920});
  if(injection)await render.removeScriptToEvaluateOnNewDocument(injection.identifier);
  injection=await render.evaluateOnNewDocument(doc=>window.__EXPORT_DOC=JSON.stringify(doc),{...demo,ratio});
  await render.goto(`${base}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
  await render.waitForFunction(()=>typeof window.__setExportT==='function');
  for(const card of demo.cards){
   await frame(card.start+.08);
   const early=await render.$eval('.ctrack-zh',e=>e.innerHTML);
   if (['caption-neon','caption-glitch','caption-outline'].includes(card.kind)) {
    const shadow=await render.$eval('.caption-char',e=>getComputedStyle(e).textShadow);
    if(card.kind==='caption-outline') assert.equal(shadow,'none');
    else assert(shadow.includes(card.kind==='caption-neon'?'249, 237, 114':'255, 70, 142'), `${card.kind} effect shadow was overridden: ${shadow}`);
    if(ratio==='h')await render.screenshot({path:path.join(out,`${card.kind}-entry.png`)});
   }
   await frame(card.start+1.2);
   const layout=await render.$eval('.ctrack',e=>{
    const rect=e.getBoundingClientRect(),stage=e.closest('.stage').getBoundingClientRect(),cue=e.querySelector('.ctrack-cue'),r=cue.getBoundingClientRect();
    return {style:e.dataset.captionStyle,font:getComputedStyle(e.querySelector('.ctrack-zh')).fontSize,y:(rect.bottom-stage.top)/stage.height,center:(r.left+r.right)/2-(stage.left+stage.right)/2,overflow:cue.scrollWidth>cue.clientWidth+2,inside:r.left>=stage.left&&r.right<=stage.right&&r.top>=stage.top&&r.bottom<=stage.bottom};
   });
   assert.equal(layout.style,card.kind.slice(8));assert.equal(layout.font,'44px');
   assert(Math.abs(layout.y-.78)<.001,JSON.stringify(layout));assert(Math.abs(layout.center)<1);
   assert(layout.inside&&!layout.overflow,JSON.stringify(layout));
   assert.notEqual(await render.$eval('.ctrack-zh',e=>e.innerHTML),early,card.kind);
   await render.screenshot({path:path.join(out,`${card.kind}-${ratio}.png`)});
   await frame(card.start+.08);assert.equal(await render.$eval('.ctrack-zh',e=>e.innerHTML),early);
   await frame(card.end-.001);assert.equal(await render.$eval('.ctrack',e=>Boolean(e.closest('[data-outro="1"]'))),false);
  }
  await frame(duration);assert.equal(await render.$('.ctrack'),null);
 }
 // Long original subtitles must wrap inside the vertical frame for every style.
 await render.removeScriptToEvaluateOnNewDocument(injection.identifier);
 await render.setViewport({width:1080,height:1920});
 const longDoc={...demo,ratio:'v',cards:demo.cards.map(c=>({...c,params:{...c.params,title:'这是一个较长的字幕原句，需要在普通字号下自动换行，并且完整保留中文、English、数字123与标点。',keyword:'普通字号'}}))};
 injection=await render.evaluateOnNewDocument(doc=>window.__EXPORT_DOC=JSON.stringify(doc),longDoc);
 await render.goto(`${base}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
 for(const card of demo.cards){
  await frame(card.start+2);
  const ok=await render.$eval('.ctrack-cue',e=>{const a=e.getBoundingClientRect(),b=e.closest('.stage').getBoundingClientRect();return a.left>=b.left&&a.right<=b.right&&e.scrollWidth<=e.clientWidth+2;});
  assert(ok,`Long subtitle overflow: ${card.kind}`);
 }
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async d=>{if(d.type()==='confirm'&&d.message().startsWith('导入这份编排会替换当前编排'))await d.accept();else{errors.push(d.message());await d.dismiss();}});
 let hash=5381;for(const c of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : ''))hash=((hash<<5)+hash+c.charCodeAt(0))|0;
 // Test only: a fresh disposable browser profile, not the user's license state.
 await page.evaluateOnNewDocument(h=>{localStorage.setItem('overlayStudioEulaAccepted',h);localStorage.setItem('overlayStudioWelcomed','1');},String(hash>>>0));
 await page.setViewport({width:1920,height:1080});await page.goto(base,{waitUntil:'networkidle0'});
 await page.evaluate(()=>[...document.querySelectorAll('.tb-tab')].find(e=>e.textContent==='效果库').click());
 await page.select('.fx-category select','pack:animated-captions');
 assert.equal(await page.$$eval('.fx-list .fx-item',e=>e.length),count);
 assert.equal(await page.$('.caption-ai-help'),null);
 await page.type('.fx-search input','反转');assert.equal(await page.$$eval('.fx-list .fx-item',e=>e.length),1);
 await page.click('.fx-list .fx-item');
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(e=>/加到.*时长/.test(e.textContent)).click());
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').overlay?.cards?.some(c=>c.kind==='caption-flip'));
 await (await page.$('input[accept=".json,application/json"]')).uploadFile(demoPath);
 await page.waitForSelector('.project-modal');
 await page.evaluate(()=>[...document.querySelectorAll('.project-modal button')].find(e=>e.textContent==='作为新工程打开').click());
 await page.waitForFunction(n=>JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').overlay?.cards?.length===n,{},count);
 await page.reload({waitUntil:'networkidle0'});
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay);
 assert.equal(saved.style,'animated-captions');assert.deepEqual(saved.cards.map(c=>[c.kind,c.start,c.end,c.params.title]),demo.cards.map(c=>[c.kind,c.start,c.end,c.params.title]));
 await page.evaluate(()=>[...document.querySelectorAll('.tb-tab')].find(e=>e.textContent==='效果库').click());
 await page.select('.fx-category select','pack:animated-captions');
 await page.screenshot({path:path.join(out,'animated-captions-library.png')});
 for(const f of ['animated-captions-demo.json','animated-captions-prompt.md'])assert((await fetch(`${base}/style-packs/${f}`)).ok);
 fs.mkdirSync(path.join(out,'animated-pack-mix'),{recursive:true});
 const audio=await prepareSfxMix(demo.cards,duration,path.join(out,'animated-pack-mix'),path.resolve('public/sfx'));
 assert.equal(audio.points.length,count);
 const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',audio.mixFile],{encoding:'utf8'});
 assert.equal(probe.status,0,probe.stderr);assert(Math.abs(Number(JSON.parse(probe.stdout).format.duration)-duration)<.1);
 assert.deepEqual(errors,[]);
 console.log('Passed: 23 cards × 2 ratios, 44px / 78% placement, timeline seeks/end boundaries, semantic library search, removed AI helper, add/import/reload, 23-cue audio mix.');
}finally{await browser.close();}
