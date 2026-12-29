// 所有精修卡在「没有结束时间」(编辑台卡库预览)和「有开始没结束」时,画面里不能出现 NaN / Infinity。
// 出现了,整串 transform/opacity 失效,部件会堆到左上角或消失(2026-10-10 步骤指示就是这样)。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {EmphScope} from '../src/effects/styles/emph';
import {StageRatioContext} from '../src/stage';
(globalThis as any).window={__fxExportMs:0,location:{search:'',hash:'',pathname:'/'},addEventListener(){},removeEventListener(){}};
test('精修卡没有结束时间时画面数值都有限',async()=>{
 const {EFFECTS}=await import('../src/effects/registry');
 const {REFINED_IDS}=await import('../src/effects/refinedIds');
 const bad:string[]=[];
 for(const kind of REFINED_IDS){const def=EFFECTS.find(e=>e.id===kind);if(!def){bad.push(`${kind} 不在 registry`);continue;}
  for(const emph of ['plate','bare'])for(const ratio of ['h','v'] as const)for(const p of [{},...[0,0.5,1,2,4,6,9,15].map(t=>({__t:t,__start:0}))]){
   const html=renderToStaticMarkup(React.createElement(StageRatioContext.Provider,{value:ratio},React.createElement(EmphScope,{param:emph,children:React.createElement(def.Component,{params:{...def.defaults,emph,...p},playToken:0})})));
   if(/NaN|Infinity/.test(html)){bad.push(`${kind} ${emph} ${ratio} ${JSON.stringify(p)}`);break;}
  }}
 assert.deepEqual(bad,[]);
});
