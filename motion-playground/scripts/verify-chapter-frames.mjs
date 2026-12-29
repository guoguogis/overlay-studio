import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require=createRequire(`${root}/package.json`);
const {createServer}=await import(require.resolve('vite'));
const {default:puppeteer}=await import(require.resolve('puppeteer'));
const out=fs.mkdtempSync(path.join(os.tmpdir(),'export-frame-check-'));
const {createExportFrameRenderer}=await import(`${root}/scripts/export-frame-renderer.mjs`);
const {freePort}=await import(`${root}/scripts/verify-port.mjs`);
const server=await createServer({root,server:{host:'127.0.0.1',port:await freePort(),strictPort:true,open:false},logLevel:'error'});
const browser=await puppeteer.launch({headless:true,args:['--force-color-profile=srgb','--disable-background-timer-throttling','--run-all-compositor-stages-before-draw','--disable-lcd-text']});
const results=[];
const {createDirectFrameRenderer}=await import(`${root}/scripts/parallel-frames.mjs`);
const cases=[
 {name:"fill30",fps:30,start:0,progMode:"fill",ratio:"h",speed:1},
 {name:"line60late",fps:60,start:0.2,progMode:"line",ratio:"h",speed:1},
 {name:"fillNTSCvertical",fps:29.97,start:0.05,progMode:"fill",ratio:"v",speed:2},
 {name:"line50",fps:50,start:0.1,progMode:"line",ratio:"h",speed:0.5},
 {name:"empty",fps:30,start:0,progMode:"fill",ratio:"h",speed:1,chapters:""},
 {name:"no-progress",fps:30,start:0,progMode:"fill",ratio:"h",speed:1,showProgress:false},
];
const rgba=file=>{const r=spawnSync('ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:32*1024*1024});assert.equal(r.status,0,r.stderr.toString());return r.stdout;};
try{
 await server.listen();
 for(const sample of cases){
 const rate=Math.abs(sample.fps-29.97)<0.01?30000/1001:sample.fps;
 const first=Math.max(0,Math.ceil((sample.start-0.05)*rate-1e-9));
 const targets=[Math.round(rate*1.3),first,first+1,first+3,Math.round(rate*0.7),Math.round(rate*0.7)-1,Math.round(rate*1.45),Math.round(rate*0.45)];
 const doc={version:1,ratio:sample.ratio,cards:[
  {id:'chapter',kind:'chapter-bar',start:sample.start,end:1.5,params:{chapters:sample.chapters ?? 'A 0 | B 0.7',showProgress:sample.showProgress ?? true,progMode:sample.progMode}},
  {id:'caption',kind:'caption-track',start:0,end:1.5,params:{lines:'0|0.7|FIRST|A\n0.7|1.5|SECOND|B',showEn:true,strokeOn:true}}
 ]};
 for(const direct of [false,true]){
  const page=await (await browser.createBrowserContext()).newPage();
  await page.setViewport({width:sample.ratio==="v"?1080:1920,height:sample.ratio==="v"?1920:1080});
  await page.evaluateOnNewDocument(({doc,direct,rate})=>{
   window.__EXPORT_DOC=JSON.stringify(doc);window.__DIRECT_FRAME=direct;window.__DIRECT_FRAME_FPS=rate;
   Object.defineProperty(window,'__fxClockRate',{get:()=>1,set:()=>{}});
  },{doc,direct,rate});
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?export=1&mode=timeline&spd=${sample.speed}`,{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>window.__startExport);await page.evaluate(()=>document.fonts.ready);
  const client=await page.createCDPSession();await client.send('Emulation.setVirtualTimePolicy',{policy:'pause'});await page.evaluate(()=>window.__startExport());
  const renderer=direct?createDirectFrameRenderer({page,fps:sample.fps}):createExportFrameRenderer({page,client,fps:sample.fps});
  for(const frame of direct?targets:Array.from({length:Math.ceil(1.5*rate)},(_,i)=>i)){
   const file=targets.includes(frame)?`${out}/${direct?'direct':'serial'}-${frame}.png`:undefined;
   await renderer.renderFrame(frame,file);
   if(direct){
    const a=rgba(`${out}/serial-${frame}.png`),b=rgba(file);assert.equal(a.length,b.length);
    let changed=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)changed++;max=Math.max(max,d);}
    assert.equal(changed,0,`${sample.name} direct frame ${frame} differs`);results.push({sample:sample.name,frame,changed,max});
   }
  }
  if(direct){
   await page.addStyleTag({content:'@keyframes unverified {from{opacity:0.1}to{opacity:0.9}} .ctrack {animation:unverified 2s infinite}'});
   await assert.rejects(renderer.renderFrame(20),/未适配的动画/);
  }
  await page.close();
 }
 }
 console.log(JSON.stringify(results,null,2));console.log('PASS chapter fill/line, delayed entrance, NTSC/50/60fps, portrait, speed and random seeks');
}finally{await browser.close();await server.close();fs.rmSync(out,{recursive:true,force:true});}
