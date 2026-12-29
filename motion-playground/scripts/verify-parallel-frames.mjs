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
const targets=[35,0,15,3,33,44,12,10];
const doc={version:1,cards:[
 {id:'one',kind:'caption-track',start:0.1,end:1.1,params:{lines:'0.1|0.4|FIRST|A\n0.5|1.1|SECOND|B',showEn:true,strokeOn:true}},
 {id:'two',kind:'caption-track',start:0.5,end:1.4,params:{lines:'0|2|OVERLAP|C',offsetY:-120}}
]};
const rgba=file=>{const r=spawnSync('ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:32*1024*1024});assert.equal(r.status,0,r.stderr.toString());return r.stdout;};
try{
 await server.listen();
 for(const direct of [false,true]){
  const page=await (await browser.createBrowserContext()).newPage();
  await page.setViewport({width:1920,height:1080});
  await page.evaluateOnNewDocument(({doc,direct})=>{
   window.__EXPORT_DOC=JSON.stringify(doc);window.__DIRECT_FRAME=direct;
   Object.defineProperty(window,'__fxClockRate',{get:()=>1,set:()=>{}});
  },{doc,direct});
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>window.__startExport);await page.evaluate(()=>document.fonts.ready);
  const client=await page.createCDPSession();await client.send('Emulation.setVirtualTimePolicy',{policy:'pause'});await page.evaluate(()=>window.__startExport());
  const renderer=direct?createDirectFrameRenderer({page,fps:30}):createExportFrameRenderer({page,client,fps:30});
  for(const frame of direct?targets:Array.from({length:45},(_,i)=>i)){
   const file=targets.includes(frame)?`${out}/${direct?'direct':'serial'}-${frame}.png`:undefined;
   await renderer.renderFrame(frame,file);
   if(direct){
    const a=rgba(`${out}/serial-${frame}.png`),b=rgba(file);assert.equal(a.length,b.length);
    let changed=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)changed++;max=Math.max(max,d);}
    assert.equal(changed,0,`direct frame ${frame} differs`);results.push({frame,changed,max});
   }
  }
  if(direct){
   await page.addStyleTag({content:'@keyframes unverified {from{opacity:0.1}to{opacity:0.9}} .ctrack {animation:unverified 2s infinite}'});
   await assert.rejects(renderer.renderFrame(20),/未适配的动画/);
  }
  await page.close();
 }
 console.log(JSON.stringify(results,null,2));console.log('PASS random forward/backward caption frames, overlap, boundaries and unsupported-animation guard');
}finally{await browser.close();await server.close();fs.rmSync(out,{recursive:true,force:true});}
