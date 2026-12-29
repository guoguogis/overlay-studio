import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
const base=process.argv[2]||'http://127.0.0.1:5177';
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
 const a=await browser.newPage();await a.evaluateOnNewDocument(()=>{
  localStorage.setItem('overlayStudioWelcomed','1');
  if(!sessionStorage.getItem('ownership-seeded')){localStorage.setItem('overlayStudioAutosave',JSON.stringify({overlay:{version:1,projectId:'ownership-fixture',projectName:'before',layerOrder:'manual',cards:[]}}));sessionStorage.setItem('ownership-seeded','1');}
 });
 await a.goto(base,{waitUntil:'networkidle0'});await a.waitForFunction(()=>JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.layerOrder==='manual');
 const b=await browser.newPage();await b.goto(base,{waitUntil:'networkidle0'});await b.waitForSelector('.save-warning');
 const ratioSel='.tb-prefs-ctl[title^="画幅"]',saved=r=>(JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay.ratio??'h')===r;
 const openPrefs=async page=>{await page.bringToFront();if(!await page.$(ratioSel))await page.click('.tb-gear');await page.waitForSelector(ratioSel);};
 const setRatio=async(page,r)=>{await openPrefs(page);await page.select(ratioSel,r);};
 await setRatio(a,'v');await a.waitForFunction(saved,{},'v');
 await setRatio(b,'4:3');await a.close();
 await b.evaluate(()=>new Promise(r=>setTimeout(r,1000)));
 assert(await b.evaluate(saved,'v'));
 await b.reload({waitUntil:'networkidle0'});
 await openPrefs(b);assert.equal(await b.$eval(ratioSel,e=>e.value),'v');
 await setRatio(b,'h');await b.waitForFunction(saved,{},'h');
 console.log('PASS: secondary tab cannot overwrite; closing owner does not transfer stale state; reload restores latest and acquires ownership.');
}finally{await browser.close();}
