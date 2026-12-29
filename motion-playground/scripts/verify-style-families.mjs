import assert from 'node:assert/strict';
import fs from 'node:fs';
import {launchBrowser} from './measure-stage.mjs';
const vertical=process.argv.includes('--vertical');const light=process.argv.includes('--light');
const out=(process.env.STYLE_OUTPUT || '../新功能/风格模板/整套风格验证')+(vertical?'/vertical':light?'/light':'');fs.mkdirSync(out,{recursive:true});
const b=await launchBrowser();const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.setViewport({width:1600,height:1180});
try {
 await p.goto('http://localhost:5177/?style-family=1',{waitUntil:'domcontentloaded'});await p.waitForSelector('.family-gallery');
 if(vertical)await p.select('select[aria-label="画幅"]','v');
 if(light)await p.select('select[aria-label="文字适配"]','light');
 const selectedStyle=process.argv.find(a=>a.startsWith('--style='))?.slice(8);
 const styles=(await p.$$eval('select[aria-label="整套风格"] option',es=>es.map(e=>e.value).filter(Boolean))).filter(s=>!selectedStyle||s===selectedStyle);
 assert.ok(styles.length,'No matching style');const results=[];
 for(const style of styles){
  await p.select('select[aria-label="整套风格"]',style);await new Promise(r=>setTimeout(r,150));
  await p.$eval('input[aria-label="定位到秒"]',e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'3');e.dispatchEvent(new Event('input',{bubbles:true}));});
  await new Promise(r=>setTimeout(r,800));
  const panels=await p.$$eval('.style-gallery-preview',els=>els.map(el=>{const root=el.querySelector('[data-fx-kind]');const panel=root.querySelector('.shd-box,.dtt,.qc-card,.tc-card,.ck,.rb,.cp-card');const cs=getComputedStyle(panel);const texts=[...panel.querySelectorAll('.rb-val')].map(x=>x.textContent);const b=panel.getBoundingClientRect(),s=el.getBoundingClientRect();return {kind:root.dataset.fxKind,bg:cs.backgroundColor,layout:cs.display,texts,bounds:[b.left-s.left,b.top-s.top,b.width,b.height].map(Math.round),canvas:[Math.round(s.width),Math.round(s.height)]};}));
  assert.equal(panels.length,8);for(const panel of panels){ if(style==='sketch' && !['section-head','duo-title'].includes(panel.kind)) assert.notEqual(panel.bg,'rgba(0, 0, 0, 0)',`sketch/${panel.kind}: missing paper surface`); else assert.equal(panel.bg,'rgba(0, 0, 0, 0)',`${style}/${panel.kind}: opaque plate`); }
  assert.deepEqual(panels.find(e=>e.kind==='rank-bars').texts,['72%','48%','26%']);
  if(['modular','type-stage','minimal','editorial','bubble','blueprint'].includes(style)) {
    const duo=await p.$eval('.dtt',el=>{const kw=el.querySelector('.dtt-kw'),chip=el.querySelector('.dtt-chip'),row=el.querySelector('.dtt-l');return {fill:getComputedStyle(kw).webkitTextFillColor,background:getComputedStyle(kw).backgroundImage,chipBorder:parseFloat(getComputedStyle(chip).borderLeftWidth),rowBorder:parseFloat(getComputedStyle(row).borderLeftWidth)}});
    assert.notEqual(duo.fill,'rgba(0, 0, 0, 0)','Duo keyword cannot retain transparent gradient fill');
    assert.equal(duo.background,'none','Duo keyword must use the selected family');
    if(style==='bubble') assert.ok(duo.chipBorder>0,'Duo bubble outline missing');
    if(style==='blueprint') assert.ok(duo.rowBorder>0,'Duo dimension border missing');
  }

  if(style==='ribbon'){
    const contrasts=await p.$$eval('.rb-val,.cp-num,.qc-author,.qc-source',els=>els.map(el=>{const s=getComputedStyle(el);const parse=c=>(c.match(/[\d.]+/g)||[]).map(Number);const lum=c=>parse(c).slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);const a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}));
    assert.ok(contrasts.every(c=>c>=4.5),'Duo badges need readable foreground/background contrast');
  }
  const overflow=panels.filter(x=>x.bounds[0]<-2||x.bounds[1]<-2||x.bounds[0]+x.bounds[2]>x.canvas[0]+2||x.bounds[1]+x.bounds[3]>x.canvas[1]+2).map(x=>x.kind);
  await p.screenshot({path:`${out}/${style}.png`,fullPage:true});results.push({style,panels,overflow});console.log(style,overflow.length?'overflow: '+overflow:'OK');
 }
 fs.writeFileSync(`${out}/family-results.json`,JSON.stringify({results,errors},null,2));assert.deepEqual(errors,[]);assert.deepEqual(results.filter(r=>r.overflow.length).map(r=>({style:r.style,overflow:r.overflow})),[]);
 await p.select('select[aria-label="整套风格"]','');await new Promise(r=>setTimeout(r,100));assert.equal(await p.$$eval('[data-fx-design]',es=>es.length),0);assert.equal(await p.$$eval('.rb-row',es=>es.some(e=>e.style.translate||e.style.clipPath||e.style.rotate||e.style.scale)),false);
}finally{await b.close()}
