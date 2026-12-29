import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const base=process.argv[2]||'http://127.0.0.1:5177';
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1920,height:1080});
  const license=(fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : '');let hash=5381;
  for(const char of license)hash=((hash<<5)+hash+char.charCodeAt(0))|0;
  await page.evaluateOnNewDocument(accepted=>{localStorage.setItem('overlayStudioEulaAccepted',accepted);localStorage.setItem('overlayStudioWelcomed','1');},String(hash>>>0));
  await page.goto(base,{waitUntil:'networkidle0'});
  const mixed=JSON.parse(fs.readFileSync('../docs/style-packs/mixed-style-demo.json','utf8'));
  const input=await page.$('input[type="file"][accept=".json,application/json"]');
  await input.uploadFile(path.resolve('../docs/style-packs/mixed-style-demo.json'));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').overlay?.cards?.length===6);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards.map(c=>c.kind)),mixed.cards.map(c=>c.kind));
  await page.reload({waitUntil:'networkidle0'});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.style),'editorial');
  async function load(doc){await page.goto(`${base}/?export=1&mode=timeline&doc=${encodeURIComponent(JSON.stringify(doc))}`,{waitUntil:'networkidle0'});await page.waitForFunction(()=>typeof window.__setExportT==='function');}
  async function frame(t){await page.evaluate(t=>window.__setExportT(t),t);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
  await load(mixed);
  for(const c of mixed.cards){await frame(c.start+2);assert.equal(await page.$$eval('.sp-root,.dd-root',es=>es.length),1);assert(await page.$eval('.sp-root,.dd-root',e=>e.textContent.length>0));}
  const src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260"><rect width="400" height="260" fill="#526c83"/><circle cx="270" cy="75" r="42" fill="#f4c867"/><path d="M0 260L140 70L320 260" fill="#a6b998"/></svg>');
  for(const [kind,variant,count] of [['scrap-photo','collage',2],['ui-browser','preview',1],['retro-vhs','tape',1],['variety-nameplate','guest',1],['variety-nameplate','pass',1],['variety-photo','sticker',1],['variety-photo','split',2],['cyber-identity','dossier',1],['cyber-identity','reticle',1]]){
    await load({version:1,cards:[{id:'media',kind,start:3,end:8,params:{variant,img1:src,img2:src}}]});
    await frame(5);
    await page.waitForFunction(()=>[...document.querySelectorAll('img.pack-picture')].every(img=>img.complete&&img.naturalWidth>0));
    assert.equal(await page.$$eval('img.pack-picture',es=>es.length),count);
    assert.equal(await page.$$eval('.pack-photo-placeholder',es=>es.length),0);
  }
  // Full-stage letterbox has the same coverage in both aspect ratios; grain-only stays transparent.
  for(const ratio of ['h','v']){
    await page.setViewport(ratio==='v'?{width:1080,height:1920}:{width:1920,height:1080});
    await load({version:1,ratio,cards:[{id:'frame',kind:'cinema-frame',start:0,end:6,params:{decoration:false,variant:'letterbox'}}]});await frame(2);
    const dimensions=await page.evaluate(()=>{const b=document.querySelector('.bar-top').getBoundingClientRect(),s=document.querySelector('.stage').getBoundingClientRect();return {bar:b.width,stage:s.width,top:b.top,stageTop:s.top};});
    assert(Math.abs(dimensions.bar-dimensions.stage)<1);assert(Math.abs(dimensions.top-dimensions.stageTop)<1);
    assert.equal(await page.$$eval('.cd-frame-caption',es=>es.length),0);
    await load({version:1,ratio,cards:[{id:'frame',kind:'cinema-frame',start:0,end:6,params:{decoration:false,variant:'grain'}}]});await frame(2);
    assert.equal(await page.$$eval('.cd-bar',es=>es.length),0);
    assert.equal(await page.$eval('.cd-frame',e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  }
  assert.deepEqual(errors,[]);
  console.log('Passed: actual mixed-project import/reload, mixed export frames, 9 media variants, horizontal/vertical letterbox and transparent grain.');
} finally {await browser.close();}
