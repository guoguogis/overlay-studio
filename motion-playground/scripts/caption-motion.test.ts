import assert from 'node:assert/strict';
import test, {type TestContext} from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RefinedCaption } from '../src/captions/refined/RefinedCaption';
import { REFINED } from '../src/captions/refined';
import { captionSoundEvents, parseCaptionCues, CAPTION_STYLES, CAPTION_SOUNDS } from '../src/captions/timing.mjs';
import { collectSfxPoints } from './export-sfx.mjs';
import path from 'node:path';

// collectSfxPoints only resolves existing paths; no licensed media or decoder is needed here.
function soundFixture(t: TestContext) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'caption-sfx-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const file of new Set(CAPTION_SOUNDS.map(s=>s.file)))fs.writeFileSync(path.join(dir,path.basename(file)), 'path-resolution fixture');
  return dir;
}


test('absolute subtitle times reject invalid rows and preserve gaps and bilingual content', () => {
  assert.deepEqual(parseCaptionCues('5|6|结尾|End\n0|1|开场|Start\n-1|3|bad\n1|1|bad\n|3|bad\n1|x|bad'), [
    { start:0, end:1, zh:'开场', en:'Start' }, { start:5, end:6, zh:'结尾', en:'End' },
  ]);
});
test('per-cue audio clips to the track, uses explicit volume, and respects silence', (t) => {
  const sfxDir=soundFixture(t);
  const card = {kind:'caption-track', start:2, end:5, params:{lines:'0|1|跳过\n1|3|交叠\n4|6|尾句\n7|8|跳过', captionStyle:'bounce', captionSound:'auto', captionVolume:.25}};
  assert.deepEqual(captionSoundEvents([card]).map(e => [e.t,e.duration,e.sfx,e.volume]), [[2,1,'caption-pop',.25],[4,1,'caption-pop',.25]]);
  assert.equal(captionSoundEvents([{...card,params:{...card.params,captionSound:'none'}}]).length,0);
  assert.equal(captionSoundEvents([{...card,params:{lines:card.params.lines}}]).length,0);
  for (const [style,sound] of [['bounce','caption-pop'],['reveal','caption-type'],['editorial','caption-swish']]) {
    const points = collectSfxPoints([{...card,params:{...card.params,captionStyle:style}}], sfxDir);
    assert.equal(points.length,2);
    assert.equal(points[0].sfx,sound);
  }
});
const REFINED_BASE={speed:1,size:44,lineHeight:1.35,align:'center' as const,detailA:1,detailB:1,direction:'left',strokeOn:true,strokeW:2,strokeColor:'#000'};
test('all 23 styles have deterministic frames after backwards seeking', () => {
  for (const style of CAPTION_STYLES) {
    const frame = (age:number) => renderToStaticMarkup(createElement(RefinedCaption, {...REFINED_BASE,def:REFINED[style]!,text:'把*重点*/讲清楚😀',age,duration:3,color:'#ffe680',emphasis:1.2}));
    const early=frame(.08), late=frame(1);
    assert.notEqual(early,late);
    assert.equal(frame(.08),early);
    assert(!late.includes('NaN'));
    assert((late.match(/rcap-line/g)??[]).length>=2);
    assert(late.includes('😀'));
    const larger=renderToStaticMarkup(createElement(RefinedCaption, {...REFINED_BASE,def:REFINED[style]!,text:'把*重点*/讲清楚😀',age:1,duration:3,color:'#ffe680',emphasis:1.5}));
    assert.notEqual(larger,late,'The emphasis slider must affect every style');
  }
});

import { EFFECTS } from '../src/effects/registry';
import { parseOverlay, outroFade } from '../src/overlay/types';
import { swapOverlayCard } from '../src/overlay/cardKind';
import { lintOverlay } from '../src/overlay/lint';
const captionDefs = EFFECTS.filter(d => d.stylePack?.id === 'animated-captions');
test('23 standalone cards render at nonzero absolute times and retain ordinary subtitle defaults', () => {
  assert.equal(captionDefs.length,23);
  for(const def of captionDefs) {
    assert.equal(def.defaults.captionSize,44);assert.equal(def.defaults.captionY,78);
    assert.equal(def.defaults.captionEmphasis,1);assert.equal(def.vTier,'still');
    for(const c of def.controls) assert(c.key in def.defaults, `${def.id}: ${c.key}`);
    // registry 给每张卡套了一层风格标识外壳(styles/identify.tsx),比较时剥掉它
    const unwrap=(html:string)=>html.replace(/^<div data-fx-kind="[^"]+" style="display:contents">([\s\S]*)<\/div>$/,'$1');
    const frame=(t:number)=>unwrap(renderToStaticMarkup(createElement(def.Component,{playToken:1,params:{...def.defaults,title:'原文 | 必须保留 * / 标点😀',keyword:'原文',__t:t,__start:42.125,__end:44.8}})));
    assert.equal(frame(42),'');assert.equal(frame(44.8),'');
    assert(frame(43).includes('😀'));assert(frame(43).includes('|'));assert(frame(43).includes('>*<'));assert(frame(43).includes('>/<'));assert(!frame(43).includes('<br'));
    assert.equal(frame(42.2),frame(42.2));
    assert.equal(outroFade(44.799,{kind:def.id,start:42.125,end:44.8}),1);
  }
});
test('minimal AI JSON imports with original text, millisecond times and no short-cue/quiet-gap warnings',()=>{
  const cards=captionDefs.map((d,i)=>({id:`c${i}`,kind:d.id,start:12.125+i*14,end:13.001+i*14,params:{title:`第${i+1}条原文，增长16.2%。`,keyword:'增长'}}));
  const parsed=parseOverlay({version:1,style:'animated-captions',cards});
  assert(!parsed.error);assert(!parsed.dropped);assert(parsed.doc);
  assert.deepEqual(parsed.doc.cards.map(c=>[c.start,c.end,c.params.title]),cards.map(c=>[c.start,c.end,c.params.title]));
  assert.deepEqual(lintOverlay(parsed.doc),[]);
  assert.deepEqual(parseOverlay(JSON.stringify(parsed.doc)).doc,parsed.doc);
});
test('switching subtitle effect preserves words, layout, sound, and does not center it',()=>{
  const original={id:'x',kind:'caption-reveal',start:12.125,end:13.001,params:{title:'A | B，原文',keyword:'原文',subtitle:'Translation',captionSize:46,captionY:79,captionSound:'none',captionVolume:.2}};
  for(const def of captionDefs.filter(d=>d.id!==original.kind)) {
    const card=swapOverlayCard(original,def.id,true);
    assert.equal(card.kind,def.id);assert.equal(card.params.title,original.params.title);
    for(const [k,v] of Object.entries(original.params)) assert.equal(card.params[k],v,k);
    assert.equal(card.params.centerOnStage,false);
    assert.equal(card.params.captionStyle,def.defaults.captionStyle);
  }
});
test('standalone captions emit exactly one matching trimmed sound and silence emits none',(t)=>{
  const sfxDir=soundFixture(t);
  for(const def of captionDefs) {
    const card={kind:def.id,start:12.125,end:12.4,params:{...def.defaults,captionVolume:.3}};
    const points=collectSfxPoints([card],sfxDir);
    assert.equal(points.length,1);assert.equal(points[0].t,12.125);
    assert.equal(points[0].duration,12.4-12.125);assert.equal(points[0].volume,.3);
    assert.equal(collectSfxPoints([{...card,params:{...card.params,captionSound:'none'}}],sfxDir).length,0);
  }
});

test('missing optional sound files produce no baked events', (t)=>{
  const sfxDir=fs.mkdtempSync(path.join(os.tmpdir(),'caption-no-sfx-'));
  t.after(()=>fs.rmSync(sfxDir,{recursive:true,force:true}));
  const card={kind:'caption-bounce',start:0,end:2,params:{captionSound:'auto'}};
  assert.equal(captionSoundEvents([card]).length,1);
  assert.deepEqual(collectSfxPoints([card],sfxDir),[]);
});

test('叙事字幕开关与 SRT 的避让共用字幕层判断', async () => {
  const { visibleCards, withSrtCaptionTrack } = await import('../src/overlay/project');
  const card = { id: 'stream', kind: 'caption-stream', start: 2, end: 5, params: {} };
  const doc = { version: 1 as const, cards: [card] };
  const srt = [{ start: 1, end: 6, text: '来自 SRT' }];
  const on = withSrtCaptionTrack(doc, srt);
  assert.deepEqual(on.cards.at(-1)?.params.__excludeIntervals, [[2, 5]]);
  assert.deepEqual(visibleCards(withSrtCaptionTrack({ ...doc, captionsVisible: false }, srt)), []);
});
