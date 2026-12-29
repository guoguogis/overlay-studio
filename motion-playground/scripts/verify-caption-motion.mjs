import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';
import { prepareSfxMix } from './export-sfx.mjs';
import { spawnSync } from 'node:child_process';

const base=process.argv[2] || 'http://127.0.0.1:5177';
const out=path.resolve('../docs/captions');
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})});
const errors=[];
const demo=JSON.parse(fs.readFileSync(path.join(out,'three-styles-demo.json'),'utf8'));
try {
  const render=await browser.newPage();
  render.on('pageerror',e=>errors.push(e.message));
  let injection;
  for (const ratio of ['h','v']) {
    await render.setViewport(ratio==='h'?{width:1920,height:1080}:{width:1080,height:1920});
    if(injection) await render.removeScriptToEvaluateOnNewDocument(injection.identifier);
    injection=await render.evaluateOnNewDocument(doc=>{window.__EXPORT_DOC=JSON.stringify(doc)}, {...demo,ratio});
    await render.goto(`${base}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
    const frame=async t=>{
      await render.evaluate(t=>window.__setExportT(t),t);
      await render.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    };
    for(let i=0;i<3;i++) {
      await frame(i*6+.1);
      const early=await render.$eval('.ctrack-zh',e=>e.innerHTML);
      await frame(i*6+1);
      assert.notEqual(await render.$eval('.ctrack-zh',e=>e.innerHTML),early);
      const bounds=await render.$eval('.ctrack-cue',e=>{
        const a=e.getBoundingClientRect(),b=e.closest('.stage').getBoundingClientRect();
        return {okay:a.left>=b.left && a.right<=b.right && a.top>=b.top && a.bottom<=b.bottom && e.scrollWidth<=e.clientWidth+2,box:a.toJSON(),stage:b.toJSON(),scroll:e.scrollWidth,client:e.clientWidth};
      });
      await render.screenshot({path:path.join(out,`${demo.cards[i].params.captionStyle}-${ratio}.png`),omitBackground:true});
      assert(bounds.okay,`Subtitle overflows ${ratio} ${i}: ${JSON.stringify(bounds)}`);
      await frame(i*6+.1);
      assert.equal(await render.$eval('.ctrack-zh',e=>e.innerHTML),early,'Backwards seeking changed a frame');
      await frame(i*6+2.9);
      assert.equal(await render.$('.ctrack'),null,'Cue gap must be transparent');
    }
  }
  // Integration tests run in a disposable profile, with the license screen mocked
  // as in verify-style-packs.mjs. They do not change the user's acceptance or data.
  const page=await browser.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  let hash=5381;for(const c of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : '')) hash=((hash<<5)+hash+c.charCodeAt(0))|0;
  await page.evaluateOnNewDocument(accepted=>{
    localStorage.setItem('overlayStudioEulaAccepted',accepted);
    localStorage.setItem('overlayStudioWelcomed','1');
  },String(hash>>>0));
  await page.setViewport({width:1920,height:1080});
  await page.goto(base,{waitUntil:'networkidle0'});
  await page.evaluate(()=>[...document.querySelectorAll('.tb-tab')].find(e=>e.textContent.includes('编辑台')).click());
  await (await page.$('input[accept=".srt"]')).uploadFile(path.join(out,'import-test.srt'));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').srt?.length>0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards.length),0,'SRT must not create subtitle effects');
  await (await page.$('input[accept=".json,application/json"]')).uploadFile(path.join(out,'three-styles-demo.json'));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').overlay?.cards.length===3);
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards);
  await (await page.$('input[accept=".srt"]')).uploadFile(path.join(out,'import-test.srt'));
  await page.reload({waitUntil:'networkidle0'});
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards),before,'SRT must not modify existing caption cards');
  assert.equal(await page.$('.caption-tools'),null,'Legacy subtitle track must not expose animation presets');
  await page.evaluate(()=>{
    window.__audioEvents=[];
    window.Audio=class {
      constructor(src){this.src=src;}
      play(){window.__audioEvents.push(['play',this.src,this.volume]);return Promise.resolve();}
      pause(){window.__audioEvents.push(['pause',this.src]);}
    };
    [...document.querySelectorAll('.tb-btn')].find(e=>e.textContent.includes('播放')).click();
  });
  await page.waitForFunction(()=>window.__audioEvents.some(e=>e[0]==='play'));
  await page.evaluate(()=>[...document.querySelectorAll('.tb-btn')].find(e=>e.textContent.includes('暂停')).click());
  await page.waitForFunction(()=>window.__audioEvents.some(e=>e[0]==='pause'));
  const plays=await page.evaluate(()=>window.__audioEvents.filter(e=>e[0]==='play').length);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>window.__audioEvents.filter(e=>e[0]==='play').length),plays,'Scrubbing played sound');
  await page.screenshot({path:path.join(out,'editor.png')});
  // 字幕音效用音效库里的 pop / type / whoosh-soft(本仓不附带音效文件,本机要先放进 public/sfx/)
  for(const file of ['pop','type','whoosh-soft']) {
    const r=await fetch(`${base}/sfx/${file}.mp3`);assert(r.ok,`${file} missing`);
    assert((await r.arrayBuffer()).byteLength>1000);
  }
  const audio=await prepareSfxMix(demo.cards,18,out,path.resolve('public/sfx'));
  assert.equal(audio.points.length,6);
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',audio.mixFile],{encoding:'utf8'});
  assert.equal(probe.status,0,probe.stderr);
  assert(Math.abs(Number(JSON.parse(probe.stdout).format.duration)-18)<.1);
  assert.deepEqual(errors,[]);
  console.log('Passed: 3 styles × 2 ratios, deterministic seeks, cue gaps, SRT reference-only import/reload, 6 audio assets, and 6-cue audio mix.');
} finally {await browser.close();}
