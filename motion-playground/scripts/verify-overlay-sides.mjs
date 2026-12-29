import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const file=process.argv[2];
if(!file) throw Error('Provide the overlay JSON path.');
const doc=JSON.parse(fs.readFileSync(file,'utf8'));
const base=process.argv[3]||'http://127.0.0.1:5177';
const dir=path.dirname(file), stem=path.basename(file).replace('-overlay.json','');
const catalog=JSON.parse(fs.readFileSync('public/style-packs/catalog.json','utf8'));
const defs=catalog.packs.flatMap(p=>p.components);
assert.equal(doc.ratio,'h');
for(const c of doc.cards){
  const def=defs.find(d=>d.id===c.kind);assert(def,c.kind);
  assert(def.stylePack.variants.some(v=>v.value===c.params.variant),c.id);
  assert(c.end>c.start);
  for(const control of def.controls){
    const val=c.params[control.key]??def.defaults[control.key];
    if(control.type==='select')assert(control.options.some(o=>o.value===val),`${c.id}/${control.key}`);
    if(control.type==='range')assert(val>=control.min&&val<=control.max,`${c.id}/${control.key}=${val}`);
  }
}
const browser=await puppeteer.launch({headless:true,...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})});
try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1920,height:1080});
  await page.evaluateOnNewDocument(d=>{window.__EXPORT_DOC=JSON.stringify(d);window.__DIRECT_FRAME=true;},doc);
  await page.goto(`${base}/?export=1&mode=timeline`,{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>typeof window.__setExportT==='function');
  const duration=Math.max(...doc.cards.map(c=>c.end));
  // Ten samples per second, plus the exact entry/outro edges of every card.
  const times=[...new Set([...Array.from({length:Math.ceil(duration*10)},(_,i)=>i/10),...doc.cards.flatMap(c=>[c.start,c.start+.03,c.start+.12,c.end-.03,c.end])])].sort((a,b)=>a-b);
  const findings=await page.evaluate(async times=>{
    const findings=[], seen=new Set(), ids=new Set(), maxBounds={left:1920,right:0,top:1080,bottom:0};
    let maximumCards=0;
    const record=(issue)=>{const key=issue.id+'/'+issue.type;if(!ids.has(key)){ids.add(key);findings.push(issue);}};
    for(const t of times){
      window.__setExportT(t);
      // flushSync mounts all timeline-driven geometry before inspection.
      if(t===times[0])await new Promise(r=>requestAnimationFrame(r));
      const roots=[...document.querySelectorAll('.sp-root')].filter(e=>Number(e.querySelector('.sp-motion').style.opacity)>.025);
      maximumCards=Math.max(maximumCards,roots.length);
      const occupied=[];
      for(const root of roots){
        const component=root.dataset.component;
        const r=root.querySelector('.cyp-card').getBoundingClientRect(), side=r.left+r.width/2<960?'left':'right';
        const id=component+'/'+root.dataset.variant;
        seen.add(id);occupied.push({id,side,r});
        maxBounds.left=Math.min(maxBounds.left,r.left);maxBounds.right=Math.max(maxBounds.right,r.right);
        maxBounds.top=Math.min(maxBounds.top,r.top);maxBounds.bottom=Math.max(maxBounds.bottom,r.bottom);
        // 20px outside the card allows its actual glow, corners and highlight.
        if(r.left<20||r.top<20||r.right>1900||r.bottom>1060)record({t,id,type:'surface outside safe frame',bounds:r.toJSON()});
        if(side==='left'?r.right>700:r.left<1220)record({t,id,type:'surface in central person lane',bounds:r.toJSON()});
        for(const el of root.querySelectorAll('*')){
          if((el instanceof SVGElement && !(el instanceof SVGSVGElement))||el.classList.contains('sp-motion'))continue;
          const cs=getComputedStyle(el);if(cs.display==='none'||Number(cs.opacity)<.03)continue;
          let b=el.getBoundingClientRect(),parent=el.parentElement;
          // Overflow hidden is intentional for scanning frames and reveal windows.
          let left=b.left,right=b.right,top=b.top,bottom=b.bottom;
          while(parent&&parent!==root){
            const pc=getComputedStyle(parent),pr=parent.getBoundingClientRect();
            if(['hidden','clip'].includes(pc.overflowX)){left=Math.max(left,pr.left);right=Math.min(right,pr.right);}
            if(['hidden','clip'].includes(pc.overflowY)){top=Math.max(top,pr.top);bottom=Math.min(bottom,pr.bottom);}
            parent=parent.parentElement;
          }
          if(right<=left||bottom<=top)continue;
          if(left<4||top<4||right>1916||bottom>1076)record({t,id,type:'element outside frame',className:el.className,bounds:{left,right,top,bottom}});
          if(side==='left'?right>710:left<1210)record({t,id,type:'element in central lane',className:el.className,bounds:{left,right,top,bottom}});
        }
      }
      if(occupied.filter(x=>x.side==='left').length>1||occupied.filter(x=>x.side==='right').length>1)record({t,id:'overlap',type:'two cards on the same side'});
      if(maximumCards>2)record({t,id:'density',type:'more than two visible cards'});
    }
    return {findings,maximumCards,seen:[...seen],maxBounds,samples:times.length};
  },times);
  fs.writeFileSync(path.join(dir,`${stem}-边界检查.json`),JSON.stringify({...findings,runtimeErrors:errors},null,2));
  console.log(JSON.stringify(findings,null,2));
  assert.deepEqual(errors,[]);assert.deepEqual(findings.findings,[]);
  // Verify reverse seeking for a complex two-sided scene.
  await page.evaluate(()=>window.__setExportT(80));
  const before=await page.$$eval('.sp-root',es=>es.map(e=>e.innerHTML));
  await page.evaluate(()=>window.__setExportT(84));await page.evaluate(()=>window.__setExportT(80));
  assert.deepEqual(await page.$$eval('.sp-root',es=>es.map(e=>e.innerHTML)),before);
  for(const t of [6.8,80,159]){
    await page.evaluate(t=>window.__setExportT(t),t);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await page.screenshot({path:path.join(dir,`${stem}-透明层-${t}s.png`),omitBackground:true});
  }
  console.log('Passed parameters, full timeline bounds, central person lane, side density and reverse seeks.');
}finally{await browser.close();}
