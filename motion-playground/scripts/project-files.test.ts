import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseSaveFolder, saveProjectFile} from '../src/overlay/projectFiles';
import {effectLabels} from '../src/effects/labels';
import {EFFECTS} from '../src/effects/registry';

test('all timeline cards use an available Chinese name',()=>{
 for(const effect of EFFECTS){const name=effectLabels(effect,effect.id).zh;assert(/[\u3400-\u9fff]/.test(name),effect.id);assert.notEqual(name,'未知卡片',effect.id);}
});
test('cancelling folder selection returns null without a save request',async()=>{
 const original=globalThis.fetch;const calls:string[]=[];
 globalThis.fetch=async(input)=>{calls.push(String(input));return new Response(JSON.stringify({ok:false,cancelled:true}),{headers:{'Content-Type':'application/json'}});};
 try {assert.equal(await chooseSaveFolder('C:/工程'),null);assert.deepEqual(calls,['/api/export-folder']);}finally{globalThis.fetch=original;}
});
test('a chosen folder is validated by the local service',async()=>{
 const originalFetch=globalThis.fetch;
 const calls:any[]=[];
 globalThis.fetch=async(_input,options)=>{
  const body=JSON.parse(String(options?.body));calls.push(body);
  return new Response(JSON.stringify({ok:true,dir:body.dir}),
    {headers:{'Content-Type':'application/json'}});
 };
 try {
  assert.equal(await chooseSaveFolder('C:/用户选择'),'C:/用户选择');
  assert.deepEqual(calls,[{dir:'C:/用户选择'}]);
 } finally {
  globalThis.fetch=originalFetch;
 }
});
test('saving reports server errors and preserves the explicitly chosen folder',async()=>{
 const original=globalThis.fetch;let body:any;
 globalThis.fetch=async(_input,options)=>{body=JSON.parse(String(options?.body));return new Response(JSON.stringify({ok:false,error:'目录不可写'}),{status:400,headers:{'Content-Type':'application/json'}});};
 try {await assert.rejects(saveProjectFile('json','C:/用户选择',{cards:[]}),/目录不可写/);assert.equal(body.dir,'C:/用户选择');}finally{globalThis.fetch=original;}
});
