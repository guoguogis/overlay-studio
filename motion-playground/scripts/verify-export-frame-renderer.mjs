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
const {createExportFrameRenderer,advanceVirtualFrame}=await import(`${root}/scripts/export-frame-renderer.mjs`);
const {freePort}=await import(`${root}/scripts/verify-port.mjs`);
const server=await createServer({root,server:{host:'127.0.0.1',port:await freePort(),strictPort:true,open:false},logLevel:'error'});
const browser=await puppeteer.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined,args:['--force-color-profile=srgb','--disable-background-timer-throttling','--run-all-compositor-stages-before-draw','--disable-lcd-text']});
const results=[];
try{
 await server.listen();
 for(const mode of ['ordered-api','forward-api']){
  const page=await browser.newPage();await page.setViewport({width:1920,height:1080});
  await page.evaluateOnNewDocument(()=>Object.defineProperty(window,'__fxClockRate',{get:()=>1,set:()=>{}}));
  const doc={version:1,cards:[{id:'a',kind:'ring-metric',start:0.2,end:3,params:{value:78,label:'测试',sfx:'none'}}]};
  await page.evaluateOnNewDocument(d=>window.__EXPORT_DOC=JSON.stringify(d),doc);
  const client=await page.createCDPSession();await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});await page.waitForFunction(()=>window.__startExport);await page.evaluate(()=>document.fonts.ready);
  await client.send('Emulation.setVirtualTimePolicy',{policy:'pause'});await page.evaluate(()=>window.__startExport());
  const start=performance.now();
  const renderer=createExportFrameRenderer({page,client,fps:30});
  if(mode==='ordered-api')for(let i=0;i<=30;i++)await renderer.renderFrame(i,i===30?`${out}/${mode}.png`:undefined);
  else await renderer.renderFrame(30,`${out}/${mode}.png`);
  results.push({mode,ms:performance.now()-start,text:await page.evaluate(()=>document.body.innerText),animations:await page.evaluate(()=>document.getAnimations().map(a=>a.currentTime))});await page.close();
 }
 console.log(results);
 assert.equal(results[0].text,results[1].text,'forward API must match ordered API state');
 assert.deepEqual(results[0].animations,results[1].animations,'animation positions must match');
 const rgba=name=>{
  const r=spawnSync('ffmpeg',['-v','error','-i',`${out}/${name}.png`,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:32*1024*1024});
  assert.equal(r.status,0,r.stderr.toString());return r.stdout;
 };
 const a=rgba('ordered-api'),b=rgba('forward-api');assert.equal(a.length,b.length);
 let pixels=0,max=0,alphaSquare=0;
 for(let i=0;i<a.length;i+=4){let changed=false;for(let c=0;c<4;c++){const delta=Math.abs(a[i+c]-b[i+c]);changed ||= delta>0;max=Math.max(max,delta);if(c===3)alphaSquare+=delta*delta;}if(changed)pixels++;}
 const alphaRms=Math.sqrt(alphaSquare/(a.length/4));
 console.log(JSON.stringify({differentPixels:pixels,maxChannelDifference:max,alphaRms}));
 // Small rasterization noise is diagnostic; text/time/animation assertions above are exact.
 assert.ok(pixels/(a.length/4)<0.0005 && alphaRms<0.1,'frame image differs beyond rasterization noise');
 console.log('PASS ordered and forward-replay frame contracts');
 const page=await browser.newPage();
 await page.setViewport({width:1920,height:1080});
 const params={lines:'0|0.4|FIRST|A\n0.4|1|SECOND|B',showEn:true};
 await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?export=1&effect=caption-track&p=${encodeURIComponent(JSON.stringify(params))}`,{waitUntil:'networkidle0'});
 await page.waitForFunction(()=>window.__startExport);
 const client=await page.createCDPSession();
 await client.send('Emulation.setVirtualTimePolicy',{policy:'pause'});
 await page.evaluate(()=>window.__startExport());
 // CaptionTrack has no entrance animation: isolate the explicit export clock.
 await page.evaluate(()=>window.__setExportT(0.5));
 await advanceVirtualFrame(client,1000/30);
 await page.screenshot({type:'png',omitBackground:true});
 const singleText=await page.evaluate(()=>document.body.innerText);
 assert.match(singleText,/SECOND/);assert.doesNotMatch(singleText,/FIRST/);
 console.log('PASS caption timeline clock at frame 15');
 await page.close();

}finally{await browser.close();await server.close();fs.rmSync(out,{recursive:true,force:true});}
