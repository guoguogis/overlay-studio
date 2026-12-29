import fs from 'node:fs';
import assert from 'node:assert/strict';
import {launchBrowser} from './measure-stage.mjs';
const out='../新功能/风格模板/纸感整库贯通';
const b=await launchBrowser(),p=await b.newPage();await p.setViewport({width:1440,height:1350});
try{
 await p.goto('http://localhost:5177/?paper-scene=1',{waitUntil:'domcontentloaded'});await p.waitForSelector('.ibd-stat');
 const seek=async(t)=>{await p.$eval('input[aria-label="时间"]',(e,t)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,String(t));e.dispatchEvent(new Event('input',{bubbles:true}))},t);await new Promise(r=>setTimeout(r,750))};
 const results=[];
 const cases=await p.$$eval('select[aria-label="内容组合"] option',es=>es.map(e=>e.value));
 for(const id of cases){await p.select('select[aria-label="内容组合"]',id);await seek(0);await seek(3);await seek(9);
 const data=await p.$eval('.stage',stage=>{const panel=stage.querySelector('.ibd-panel');return {text:panel.textContent,roles:[...panel.querySelectorAll('[data-fx-role]')].map(e=>e.dataset.fxRole),oldGlass:[...panel.querySelectorAll('[data-fx-role="label"],[data-fx-role="warning"]')].filter(e=>getComputedStyle(e).backdropFilter!=='none').length}});
 assert.ok(data.roles.length>1,id);assert.equal(data.oldGlass,0,id);await p.screenshot({path:`${out}/整段-${id}.png`,fullPage:true});results.push({id,...data});
 }
 await p.select('select[aria-label="内容组合"]','original');await seek(8);
 const text=await p.$eval('.ibd-panel',e=>e.textContent);
 await p.select('header label:first-of-type select','');await seek(8);assert.equal(await p.$eval('.ibd-panel',e=>e.textContent),text);assert.equal(await p.$$eval('[data-fx-design]',es=>es.length),0);
 fs.writeFileSync(`${out}/整段检查.json`,JSON.stringify(results,null,2));console.log('Six mixed-content cases: role render, no glass, HUD content restoration passed');
}finally{await b.close()}
