import assert from 'node:assert/strict';
import { launchBrowser } from './measure-stage.mjs';
const browser = await launchBrowser();
const page = await browser.newPage();
await page.setViewport({width:1920,height:1080});
const styles=['sketch','modular','paper','soft3d','organic','type-stage','minimal','clinical','editorial','ribbon','bubble','blueprint'];
const params={theme:'dark',position:'left',title:'真实数据',rows:'甲,42|乙,21|丙,10',suffix:'%',accent:'blue'};
const read=()=>{
  const stage=document.querySelector('.stage'), root=document.querySelector('.rb'),s=getComputedStyle(root);
  return {style:stage.dataset.style,bg:s.backgroundColor,texture:s.backgroundImage,radius:s.borderRadius,shadow:s.boxShadow,ink:getComputedStyle(root.querySelector('.rb-name')).color,parts:[...root.querySelectorAll(stage.dataset.style==='paper'?'[data-fx-role="reading"]':'.rb-row')].map(e=>[e.style.translate,e.style.clipPath,e.style.rotate,e.style.scale]),rows:[...root.querySelectorAll('.rb-name')].map(e=>e.textContent),width:root.getBoundingClientRect().width,stageBg:getComputedStyle(stage).backgroundColor};
};
try {
  for(const style of styles){
    const got=[];
    for(const mode of ['single','timeline']){
      const q=new URLSearchParams({export:'1',effect:'rank-bars',p:JSON.stringify({...params,__style:style})});
      if(mode==='timeline'){q.set('mode','timeline');q.set('doc',JSON.stringify({version:1,style,cards:[{id:'test',kind:'rank-bars',start:0,end:12,params}]}));}
      await page.goto('http://localhost:5177/?'+q,{waitUntil:'networkidle0'});
      await page.waitForFunction('typeof window.__startExport === "function"');
      await page.evaluate(()=>window.__startExport());
      await page.waitForSelector('.rb');
      await page.evaluate(()=>window.__setExportT(3));
      const settled=await page.evaluate(read);
      await page.evaluate(()=>window.__setExportT(.2));
      const early=await page.evaluate(read);
      if(style!=='sketch') assert.notDeepEqual(early.parts,settled.parts,`${style}: content animation is missing`);
      await page.evaluate(()=>window.__setExportT(3));
      assert.deepEqual(await page.evaluate(read),settled,`${style}: backward seek must restore the same frame`);
      got.push(settled);
    }
    assert.deepEqual(got[0],got[1],`${style}: single and timeline diverge`);
    assert.equal(got[0].style,style);
    assert.equal(got[0].stageBg,'rgba(0, 0, 0, 0)',`${style}: export background must be transparent`);
    assert.deepEqual(got[0].rows,['甲','乙','丙']);
    console.log(`${style}: single/timeline match; transparent export`);
  }
}finally{await browser.close();}
