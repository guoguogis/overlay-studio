import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {iconVetoDef} from '../src/effects/hud/IconVeto';
import {EmphScope} from '../src/effects/styles/emph';
import {StageRatioContext} from '../src/stage';
test('icon veto plate renders finite values without an injected card end',()=>{
 for(const ratio of ['h','v'] as const)for(const time of [0,.2,1.2,4]){
  const html=renderToStaticMarkup(React.createElement(StageRatioContext.Provider,{value:ratio},React.createElement(EmphScope,{param:'plate',children:React.createElement(iconVetoDef.Component,{params:{...iconVetoDef.defaults,__t:time,__start:0},playToken:0})})));
  assert(!/NaN|Infinity/.test(html),`invalid frame ratio=${ratio} t=${time}`);
 }
});

import {EFFECTS} from '../src/effects/registry';
import {parseOverlay} from '../src/overlay/types';
const plateKinds=['section-head','icon-veto','chat-volley','rule-card','char-assemble','punch-pill','stroke-title','duo-title','strike-flip','stat-proof','clip-flow','quote-cite','icon-pop','terminal-3d'];
(globalThis as any).window={__fxExportMs:0};
test('all fourteen plates remain finite in library and timeline frames in both ratios',()=>{
 for(const kind of plateKinds){const def=EFFECTS.find(e=>e.id===kind)!;assert(def);
 for(const ratio of ['h','v'] as const)for(const end of [undefined,10])for(const t of [5,5.2,6.5,9.9]){
 const html=renderToStaticMarkup(React.createElement(StageRatioContext.Provider,{value:ratio},React.createElement(EmphScope,{param:'plate',children:React.createElement(def.Component,{params:{...def.defaults,emph:"plate",...(kind==='terminal-3d'?{mode:'code-draw'}:{}),...(kind==='clip-flow'?{mode:'paired'}:{}),__t:t,__start:5,__end:end},playToken:0})})));
 assert(!/NaN|Infinity/.test(html),`${kind} ${ratio} ${t} ${end}`);
 }}
});
test('old documents do not silently enable breathing or plate mode; explicit choices persist',()=>{
 const old=parseOverlay({version:1,cards:[]}).doc!;assert.equal(old.breath,undefined);assert.equal(old.emph,undefined);
 const doc=parseOverlay({...old,breath:true,emph:'plate'}).doc!;assert.equal(doc.breath,true);assert.equal(doc.emph,'plate');
});

test('old veto and rule cards keep still while newly added cards default to half',()=>{
 for(const kind of ['icon-veto','rule-card']){
 const def=EFFECTS.find(e=>e.id===kind)!;assert.equal(def.defaults.vTier,'half');
 const doc=parseOverlay({version:1,ratio:'v',cards:[{id:kind,kind,start:0,end:5,params:{}}]}).doc!;assert.equal(doc.cards[0].params.vTier,'still');
 const fresh=parseOverlay({version:1,cards:[{id:kind,kind,start:0,end:5,params:def.defaults}]}).doc!;assert.equal(fresh.cards[0].params.vTier,'half');
 }
});
test('all fourteen plate cards expose the same per-card auto/plate/bare/off/outline control',()=>{
 for(const id of plateKinds){const c=EFFECTS.find(e=>e.id===id)!.controls.find(c=>c.key==='emph');assert(c&&c.type==='select',id);assert.deepEqual(c.options.map(o=>o.value),['auto','plate','bare','off','outline']);}
});
