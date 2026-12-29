import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

const doc={version:1,projectId:'review-ui-check',cards:[
  {id:'chapter',kind:'chapter-bar',start:0,end:5,params:{chapters:'开场 0 | 正文 8 | 结尾 18',durationMode:'project'}},
  {id:'board',kind:'pin-board',start:1,end:4,params:{title:'要点',items:'甲|乙|丙',durationMode:'chapter',itemTimes:'0|2|5'}},
  {id:'caption',kind:'caption-bounce',start:2,end:5,params:{title:'重要 重要 重要',keyword:'重要',keywordMode:'all'}},
  {id:'section',kind:'section-head',start:8,end:11,params:{zh:'正文'}},
  {id:'end',kind:'section-head',start:18,end:24,params:{zh:'结尾'}},
  {id:'chat',kind:'chat-volley',start:4,end:7,params:{msgs:'L|你好\nR|收到'}},
  {id:'info',kind:'info-board',start:10,end:14,params:{rows:'head|信息板标题\nimg||图片说明'}},
  {id:'chart',kind:'cyber-data',start:11,end:15,params:{items:'甲:200|乙:50%'}},
  {id:'flow',kind:'flow-chart',start:12,end:16,params:{nodes:'起点|判断|结果',branches:'起点|条件 A|结果'}},
  {id:'ghost',kind:'ghost-video',start:13,end:17,params:{clipStart:1.25,clipEnd:2.75}},
  {id:'hands',kind:'hand-lift',start:14,end:18,params:{leftIcon:'aperture',rightIcon:'code'}},
]};
let hash=5381;for(const ch of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : ''))hash=((hash<<5)+hash+ch.charCodeAt(0))|0;
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})});
try{
  const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.evaluateOnNewDocument(({doc,hash})=>{
    localStorage.setItem('overlayStudioEulaAccepted',hash);
    localStorage.setItem('overlayStudioWelcomed','1');
    localStorage.setItem('overlayStudioAutosave',JSON.stringify({overlay:doc}));
  },{doc,hash:String(hash>>>0)});
  await page.setViewport({width:1600,height:1000});
  await page.goto('http://127.0.0.1:5177/',{waitUntil:'networkidle0'});
  await page.waitForSelector('.fx-item--row');
  const state=await page.evaluate(()=>({
    cards:[...document.querySelectorAll('.fx-item--row')].slice(0,8).map(element=>element.textContent?.trim().slice(0,60)),
    right:document.querySelector('.panel-right')?.textContent?.slice(0,1000),
    saved:JSON.parse(localStorage.getItem('overlayStudioAutosave')||'{}').overlay?.cards?.map(card=>[card.id,card.end]),
  }));
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(state.saved.find(([id])=>id==='chapter')[1],24);
  assert.equal(state.saved.find(([id])=>id==='board')[1],8);
  const select=async index=>{const entries=await page.$$('.fx-item--row');await entries[index].click();};
  await select(1);
  await page.waitForFunction(()=>document.querySelector('.panel-right')?.textContent?.includes('各要点出现时间'));
  assert(await page.$$eval('.panel-right select',selects=>selects.some(select=>select.value==='chapter')));
  await page.click('.sound-picker .pp-sec-head');
  assert(await page.$('input[aria-label="卡片音效音量"]'));
  assert((await page.$eval('.sound-picker',element=>element.textContent)).includes('触发时机'));
  await select(2);
  await page.waitForFunction(()=>document.querySelector('.panel-right')?.textContent?.includes('原文匹配 3 处'));
  const captionPanel=await page.$eval('.panel-right',element=>element.textContent);
  assert(captionPanel.includes('重复词强调范围'));
  await select(5);
  await page.waitForSelector('[data-control="structured-rows"] .ctrl-structured-row');
  assert(await page.$$eval('[data-control="structured-rows"]',groups=>groups.some(group=>group.querySelectorAll('.ctrl-structured-row').length===2)));
  await select(6);
  await page.waitForSelector('[data-control="structured-rows"] input[placeholder="行类型（可加 @ 倍数）"]');
  assert(await page.$('[data-control="structured-rows"] .ctrl-structured-row'));
  await select(7);
  await page.waitForSelector('[data-control="data-pairs"] .ctrl-structured-row');
  assert.equal(await page.$$eval('[data-control="data-pairs"] .ctrl-structured-row',rows=>rows.length),2);
  await select(8);
  await page.waitForSelector('[data-control="structured-rows"] input[placeholder="来源节点"]');
  assert(await page.$$eval('[data-control="structured-rows"] input',inputs=>inputs.some(input=>input.value==='条件 A')));
  await select(9);
  await page.waitForFunction(()=>document.querySelector('.panel-right')?.textContent?.includes('GhostVideo'));
  await select(10);
  await page.waitForSelector('input[aria-label="左·图标(矢量名或 /logos/x.svg)图标名或表情"]');
  assert.equal(errors.length,0,errors.join('\n'));
  if(process.env.REVIEW_UI_SCREENSHOT)await page.screenshot({path:process.env.REVIEW_UI_SCREENSHOT,fullPage:false});
  console.log(JSON.stringify(state,null,2));
}finally{await browser.close();}
