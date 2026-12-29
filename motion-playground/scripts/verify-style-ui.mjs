import assert from 'node:assert/strict';
import { launchBrowser } from './measure-stage.mjs';
const b=await launchBrowser(); const p=await b.newPage();
await p.setViewport({width:1600,height:1050});
try {
 await p.goto('http://localhost:5177/',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.includes("效果库")));
 const options=await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>({text:b.textContent.trim(),title:b.title})).filter(b=>/效果库|编辑台/.test(b.text)));
 console.log('Tabs',JSON.stringify(options));
 const clickText=async(text)=>p.evaluate((text)=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(text));if(!b)throw Error('Missing '+text);b.click();},text);
 await clickText('效果库');
 await p.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>[...s.options].some(o=>o.value==='paper')));
 const setStyle=async(value)=>p.evaluate((value)=>{const s=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='paper'));s.value=value;s.dispatchEvent(new Event('change',{bubbles:true}));},value);
 await setStyle('paper');
 await p.waitForFunction(()=>document.querySelector('.canvas-wrap .stage')?.dataset.style==='paper');
 // Start a fresh project with the selected library card, preserving the chosen style.
 console.log('Actions',JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>/加|插入/.test(b.textContent)).map(b=>b.textContent.trim()).slice(-8))));
 await clickText('＋ 加到');
 await clickText('编辑台');
 await p.waitForFunction(()=>document.querySelector('.canvas-wrap .stage')?.dataset.style==='paper');
 await setStyle('blueprint');
 await clickText('效果库');
 await p.waitForFunction(()=>document.querySelector('.canvas-wrap .stage')?.dataset.style==='blueprint');
 const count=await p.evaluate(()=>[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='paper')).options.length);
 assert.ok(count>=13);
 console.log('Style survives library → timeline → library; new project retains style.');
} finally {await b.close();}
