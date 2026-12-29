import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer';
import { prepareSfxMix } from './export-sfx.mjs';

const out=path.resolve('../docs/captions');
const doc=JSON.parse(fs.readFileSync(process.argv[3] || path.join(out,'three-styles-demo.json'),'utf8'));
const duration=Math.max(...doc.cards.map(c=>c.end));
const name=process.argv[4]||'three-styles-preview.mp4';
const mix=await prepareSfxMix(doc.cards,duration,out,path.resolve('public/sfx'));
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})});
try {
  const page=await browser.newPage();
  await page.setViewport({width:1920,height:1080,deviceScaleFactor:2/3});
  await page.evaluateOnNewDocument(doc=>{window.__EXPORT_DOC=JSON.stringify(doc)},doc);
  await page.goto(`${process.argv[2]||'http://127.0.0.1:5177'}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
  const encoder=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate','24','-i','pipe:0','-i',mix.mixFile,'-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-t',String(duration),'-movflags','+faststart',path.join(out,name)],{windowsHide:true});
  let error='';encoder.stderr.on('data',b=>error+=b);const done=once(encoder,'close');
  for(let i=0;i<Math.ceil(duration*24);i++){
    await page.evaluate(t=>window.__setExportT(t),i/24);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const png=await page.screenshot({omitBackground:false});
    if(!encoder.stdin.write(png)) await once(encoder.stdin,'drain');
  }
  encoder.stdin.end();const [code]=await done;if(code!==0)throw new Error(error);
  console.log(path.join(out,name));
}finally{await browser.close();}
