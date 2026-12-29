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
let browser;
const results=[];
const {blankFrameCandidate,createBlankFrameCapture}=await import(`${root}/scripts/blank-frame-cache.mjs`);
const {createDirectFrameRenderer}=await import(`${root}/scripts/parallel-frames.mjs`);
const doc={version:1,cards:[
 {id:'one',kind:'caption-track',start:.25,end:.65,params:{lines:'0|3|FIRST|A',sfx:'none'}},
 {id:'two',kind:'chapter-bar',start:.95,end:1.25,params:{title:'SECTION',sfx:'none'}}
]};
try{
 browser=await puppeteer.launch({headless:true,args:['--force-color-profile=srgb','--disable-background-timer-throttling','--run-all-compositor-stages-before-draw','--disable-lcd-text']});
 await server.listen();
 for(const config of [{fps:30,direct:false,fast:false},{fps:30,direct:true,fast:true},{fps:29.97,direct:false,fast:true,vertical:true},{fps:60,direct:true,fast:false}]){
 const total=Math.ceil(config.fps*1.5), captures=[];
 for(const cached of [false,true]){
  const context=await browser.createBrowserContext();const page=await context.newPage();
  await page.setViewport(config.vertical?{width:1080,height:1920}:{width:1920,height:1080});
  await page.evaluateOnNewDocument(({doc,config})=>{
   window.__EXPORT_DOC=JSON.stringify({...doc,ratio:config.vertical?'v':'h'});window.__DIRECT_FRAME=config.direct;
   window.__DIRECT_FRAME_FPS=config.fps===29.97?30000/1001:config.fps;
   Object.defineProperty(window,'__fxClockRate',{get:()=>1,set:()=>{}});
  },{doc,config});
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>window.__startExport);await page.evaluate(()=>document.fonts.ready);
  const client=await page.createCDPSession();await client.send('Emulation.setVirtualTimePolicy',{policy:'pause'});await page.evaluate(()=>window.__startExport());
  const stats={captured:0,reused:0};
  const captureFrame=cached?createBlankFrameCapture({page,fastPng:config.fast,candidate:blankFrameCandidate({mode:'timeline',doc}),stats}):undefined;
  const opts={page,client,fps:config.fps,fastPng:config.fast,captureFrame};
  const renderer=config.direct?createDirectFrameRenderer(opts):createExportFrameRenderer(opts);
  const dir=`${out}/${captures.length}`;fs.mkdirSync(dir,{recursive:true});
  for(let frame=0;frame<total;frame++)await renderer.renderFrame(frame,`${dir}/${String(frame).padStart(4,'0')}.png`);
  const r=spawnSync('ffmpeg',['-v','error','-i',`${dir}/%04d.png`,'-pix_fmt','rgba','-f','framemd5','-'],{maxBuffer:16*1024*1024});assert.equal(r.status,0,r.stderr.toString());
  captures.push(r.stdout.toString());fs.rmSync(dir,{recursive:true,force:true});
  if(cached){assert.equal(captures[0],captures[1],JSON.stringify(config));assert(stats.reused>0);results.push({config,total,stats,rgbaEqual:true});console.log(JSON.stringify(results.at(-1)));}
  await context.close();
 }
 }
 console.log(JSON.stringify(results,null,2));console.log('PASS blank frame full RGBA comparisons');
}finally{await browser?.close();await server.close();fs.rmSync(out,{recursive:true,force:true});}
