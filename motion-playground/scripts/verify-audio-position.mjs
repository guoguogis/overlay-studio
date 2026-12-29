import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import puppeteer from 'puppeteer';
import {SFX_SOUNDS} from '../src/audio/library.mjs';
import {prepareSfxMix} from './export-sfx.mjs';
const base='http://127.0.0.1:5177';
const out=path.resolve('../docs/captions/audio-position');fs.mkdirSync(out,{recursive:true});
const doc={version:1,style:'animated-captions',cards:[
 {id:'a',kind:'caption-bounce',start:0,end:1,params:{title:'第一张字幕',keyword:'字幕',captionSound:'pop',captionVolume:.25}},
 {id:'b',kind:'stat-proof',start:1,end:2,params:{title:'一项成果',sfx:'ding',sfxVolume:.3}},
 {id:'c',kind:'caption-glitch',start:2,end:3,params:{title:'第三张字幕',keyword:'字幕',captionSound:'auto'}},
]};
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),args:['--autoplay-policy=no-user-gesture-required']});
try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let hash=5381;for(const c of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : ''))hash=((hash<<5)+hash+c.charCodeAt(0))|0;
 await page.evaluateOnNewDocument(({doc,hash})=>{
  // Disposable test profile only; never touches the user's browser or project.
  localStorage.setItem('overlayStudioEulaAccepted',hash);localStorage.setItem('overlayStudioWelcomed','1');
  if(!localStorage.getItem('overlayStudioAutosave'))localStorage.setItem('overlayStudioAutosave',JSON.stringify({overlay:doc}));
  window.__audioCalls=[];window.__audioNodes=[];
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){if(this.tagName==='AUDIO'){window.__audioCalls.push({src:this.src,t:this.currentTime,volume:this.volume,at:performance.now()});window.__audioNodes.push(this);}return play.call(this);};
 },{doc,hash:String(hash>>>0)});
 await page.setViewport({width:1600,height:1000});await page.goto(base,{waitUntil:'networkidle0'});
 const click=async text=>page.evaluate(text=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);if(!b)throw Error('Missing button '+text);b.click();},text);
 await page.waitForSelector('.fx-item--row');
 await page.click('.fx-item--row');
 await page.waitForSelector('[data-control="offsetX"] input');
 assert.equal(await page.$('.card-position-control'),null);
 assert(!(await page.$eval('.panel-left',e=>e.textContent)).includes('特效整体大小'));
 assert(!(await page.content()).includes('直接作用于每句字幕'));
 assert(!(await page.content()).includes('参考音轨'));
 const set=async(label,value)=>page.$eval(`[aria-label="${label}"]`,(el,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value));el.dispatchEvent(new Event('input',{bubbles:true}));},value);
 const apply=async key=>page.click(`[data-control="${key}"] .apply-all-btn`);
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay);
 const waitValue=async(key,value,index)=>page.waitForFunction(({key,value,index})=>{const cards=JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards;return index===undefined?cards.every(c=>c.params[key]===value):cards[index].params[key]===value;},{},{key,value,index});
 await set('水平微调',120);await apply('offsetX');await waitValue('offsetX',120);
 await set('垂直微调',-90);await apply('offsetY');await waitValue('offsetY',-90);
 await page.keyboard.down('Control');await page.keyboard.press('z');await page.keyboard.up('Control');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.cards[1].params.offsetY!==-90);
 await waitValue('offsetX',120);
 await apply('offsetY');await waitValue('offsetY',-90);
 await set('卡片大小',1.4);await apply('scale');await waitValue('scale',1.4);
 await set('关键词颜色','#ff2244');await apply('captionColor');await waitValue('captionColor','#ff2244',2);
 await set('动效字幕字号',68);await apply('captionSize');await waitValue('captionSize',68,2);
 await set('卡片音效音量',.05);await click('将当前音量应用到所有卡片');
 await waitValue('sfxVolume',.05,1);await waitValue('captionVolume',.05,2);
 const changed=await saved();
 assert.deepEqual(changed.cards.map(c=>c.params.captionSound??c.params.sfx),['pop','ding','auto']);
 assert.deepEqual(changed.cards.map(c=>[c.id,c.kind,c.start,c.end,c.params.title]),doc.cards.map(c=>[c.id,c.kind,c.start,c.end,c.params.title]));
 assert.equal(changed.cards[1].params.captionColor,undefined);
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(await saved(),changed);
 await page.click('.fx-item--row');
 const options=await page.$$eval('[aria-label="卡片音效选择"] option',els=>els.map(e=>e.value));
 for(const s of SFX_SOUNDS)assert(options.includes(s.value));
 await click('试听音效');await page.waitForFunction(()=>window.__audioCalls.length>0);await click('停止试听');
 assert(await page.evaluate(()=>window.__audioNodes.every(a=>a.paused)));
 await page.evaluate(()=>{window.__audioCalls=[];window.__audioNodes=[];});
 await click('归零');await click('▶ 播放');
 await page.waitForFunction(()=>window.__audioCalls.length>=3,{timeout:10000});
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='▶ 播放'),{timeout:10000});
 const calls=await page.evaluate(()=>window.__audioCalls);
 assert.deepEqual(calls.map(c=>new URL(c.src).pathname),['/sfx/pop.mp3','/sfx/ding.mp3','/sfx/glitch.mp3']);
 assert(calls.every(c=>c.volume===.05));
 assert(await page.evaluate(()=>window.__audioNodes.every(a=>a.paused)));
 await click('效果库');await page.select('#library-style-pack','animated-captions');
 assert.equal(await page.$$eval('[aria-label="卡片音效"]',els=>els.length),1);
 assert.equal(await page.$('.caption-ai-help'),null);
 assert(!(await page.content()).includes('复制 AI 提示词'));
 await page.screenshot({path:path.join(out,'library.png')});
 await click('编辑台');await page.click('.fx-item--row');
 assert.equal(await page.$$eval('[aria-label="卡片音效"]',els=>els.length),1);
 await page.$eval('[data-control="scale"]',e=>e.scrollIntoView({block:'center'}));
 await page.screenshot({path:path.join(out,'controls.png')});
 for(const s of SFX_SOUNDS){
  assert((await fetch(base+s.file)).ok);
  const result=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',`public${s.file}`],{encoding:'utf8',windowsHide:true});
  assert.equal(result.status,0);assert(Number(JSON.parse(result.stdout).format.duration)>0);
 }
 const mixed=await prepareSfxMix(doc.cards,3,out,path.resolve('public/sfx'));
 assert.equal(mixed.points.length,3);assert(mixed.points.every(p=>p.duration===1));
 const decode=spawnSync('ffmpeg',['-v','error','-i',mixed.mixFile,'-f','null','-'],{windowsHide:true});assert.equal(decode.status,0);
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,sounds:15,playback:calls,checks:['apply color, position, size, typography, volume','removed left controls and subtitle description','undo','reload','audition stops','3 cards play exactly once','end stops audio','AI help removed','15 media HTTP and decode metadata','export mix decodes']},null,2));
 console.log('Passed: 15 sounds, timeline playback, audition, stop, apply color/size/position/volume, undo/reload, removed sidebar controls and subtitle description, export audio mix.');
}finally{await browser.close();}
