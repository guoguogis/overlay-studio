import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Breath, BreathContext} from '../src/effects/styles/breath';
import {cardSoundEvents} from '../src/audio/events.mjs';
import {parseOverlay} from '../src/overlay/types';
import {EFFECTS} from '../src/effects/registry';
(globalThis as any).window={__fxExportMs:0};

const breathes=(global:boolean,params:Record<string,unknown>)=>renderToStaticMarkup(React.createElement(BreathContext.Provider,{value:global},
 React.createElement(Breath,{kind:'stroke-title',params:{__t:3,__start:0,...params},playToken:0,children:React.createElement('i')}))).includes('fx-breath');

test('card breath overrides the project switch; unset follows it',()=>{
 assert.equal(breathes(true,{}),true);
 assert.equal(breathes(false,{}),false);
 assert.equal(breathes(true,{breath:false}),false);
 assert.equal(breathes(true,{breath:false,live:true}),false);
 assert.equal(breathes(false,{breath:true}),true);
});

test('card breath off also drops the info-board live sound cues',()=>{
 const card=(params:Record<string,unknown>)=>({kind:'info-board',start:0,end:10,params:{rows:'tag|一\ntag|二',times:'0|2',...params}});
 const whoosh=(cards:any[])=>cardSoundEvents(cards,{breath:true}).some(e=>e.sfx==='whoosh-soft');
 assert.equal(whoosh([card({})]),true);
 assert.equal(whoosh([card({breath:false})]),false);
});

test('card breath is saved in the project JSON and old cards stay unset',()=>{
 const kind=EFFECTS[0].id; // 各档卡数不同,不写死卡名
 const doc=parseOverlay({version:1,breath:true,cards:[{kind,start:0,end:3,params:{breath:false}},{kind,start:3,end:6,params:{}}]}).doc!;
 assert.equal(doc.cards[0].params.breath,false);
 assert.equal(doc.cards[1].params.breath,undefined);
 assert.equal(parseOverlay(JSON.parse(JSON.stringify(doc))).doc!.cards[0].params.breath,false);
});
